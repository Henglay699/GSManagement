using System.Net;
using System.Security.Cryptography;
using GSManagement.Api.Features.CustomsFeature;
using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Features.NotificationFeature;
using GSManagement.Api.Features.ShipmentFeature.DTOs;
using GSManagement.Api.Shared.Email;
using GSManagement.Api.Shared.Models;
using GSManagement.Api.Shared.Storage;
using GSManagement.Api.Shared.Utils;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.ShipmentFeature;

/// <summary>
/// Import and export shipments (the Shipping Plans).
///
/// Rules:
///  - Operators see the shipments of the clients they are assigned to (primary or backup);
///    anyone with ViewAllClients sees every shipment.
///  - A shipment is saved whole: its details, cargo invoices, containers and customs
///    declarations. Its stages and status are then worked out from that data (see Stages).
///  - A shipment's owner is its operator; when none is set, the client's primary operator.
///    While the owner is on approved leave, the client's other operators get the owner's
///    shipments on My Work, marked as covering.
/// </summary>
public class ShipmentService(
    GSDbContext context,
    CargoService cargo,
    IFileStorage fileStorage,
    NotificationService notifications,
    IBackgroundEmailQueue emailQueue,
    ILogger<ShipmentService> logger)
{
    public const long MaxFileBytes = 25 * 1024 * 1024;
    public const int MaxFilesPerUpload = 10;

    public static readonly string[] Incoterms = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];

    private static readonly Dictionary<string, string> AllowedFiles = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".xls"] = "application/vnd.ms-excel",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        [".csv"] = "text/csv",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
    };

    /* =================================== Shipping Plans =================================== */

    public async Task<PlansPageDto> ListAsync(ShipmentViewer viewer, ShipmentQuery query, CancellationToken ct)
    {
        var pageSize = Math.Clamp(query.PageSize, 1, 200);
        var pageNumber = Math.Max(1, query.PageNumber);
        var uid = viewer.UserId;

        // The base set (direction, client, month, search) gives the status cards; the status
        // and "not invoiced" filters then narrow the table.
        var q = Visible(viewer).Where(s => s.Status != ShipmentStatus.Cancelled || query.Status == ShipmentStatus.Cancelled);
        if (query.Direction is ShipmentDirection dir) q = q.Where(s => s.Direction == dir);
        if (query.ClientId is int clientId) q = q.Where(s => s.ClientId == clientId);
        if (string.Equals(query.Scope, "mine", StringComparison.OrdinalIgnoreCase))
            q = q.Where(s => s.OwnerId == uid ||
                             (s.OwnerId == null && s.Client.Operators.Any(o => o.IsPrimary && o.UserId == uid)));
        if (AccountingRules.ParseMonth(query.Month) is (DateOnly from, DateOnly to))
        {
            var fromAt = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var toAt = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            q = q.Where(s => s.Direction == ShipmentDirection.Import
                ? (s.Eta != null ? s.Eta >= from && s.Eta <= to : s.CreatedAt >= fromAt && s.CreatedAt < toAt)
                : (s.Export!.Etd != null ? s.Export!.Etd >= from && s.Export!.Etd <= to : s.CreatedAt >= fromAt && s.CreatedAt < toAt));
        }
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(s =>
                EF.Functions.ILike(s.JobNo, term) ||
                EF.Functions.ILike(s.Client.CompanyName, term) ||
                (s.Client.Code != null && EF.Functions.ILike(s.Client.Code, term)) ||
                (s.HblNo != null && EF.Functions.ILike(s.HblNo, term)) ||
                (s.BookingNo != null && EF.Functions.ILike(s.BookingNo, term)) ||
                (s.Containers != null && EF.Functions.ILike(s.Containers, term)) ||
                (s.DeclarationNo != null && EF.Functions.ILike(s.DeclarationNo, term)) ||
                (s.ShipperName != null && EF.Functions.ILike(s.ShipperName, term)) ||
                (s.ConsigneeName != null && EF.Functions.ILike(s.ConsigneeName, term)) ||
                s.CargoInvoices.Any(i => EF.Functions.ILike(i.InvoiceNo, term)));
        }

        var counts = await q.GroupBy(s => s.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        int Count(ShipmentStatus st) => counts.FirstOrDefault(c => c.Key == st)?.Count ?? 0;
        var notInvoicedIds = await NotInvoicedAsync(q.Where(s => s.Status == ShipmentStatus.Completed), ct);
        var summary = new PlansSummaryDto(counts.Where(c => c.Key != ShipmentStatus.Cancelled).Sum(c => c.Count),
            Count(ShipmentStatus.Completed), Count(ShipmentStatus.InProgress), Count(ShipmentStatus.Pending), Count(ShipmentStatus.Exception),
            notInvoicedIds.Count);

        if (query.Status is ShipmentStatus st) q = q.Where(s => s.Status == st);
        if (query.NotInvoiced) q = q.Where(s => notInvoicedIds.Contains(s.Id));

        var total = await q.CountAsync(ct);
        var ids = await q
            .OrderByDescending(s => s.Direction == ShipmentDirection.Import ? s.Eta : s.Export!.Etd ?? s.Eta)
            .ThenByDescending(s => s.Id)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(s => s.Id)
            .ToListAsync(ct);
        var rows = await RowsAsync(viewer, ids, ct);
        return new PlansPageDto(rows, total, pageNumber, pageSize, summary);
    }

    /// <summary>Full rows for these shipments, in the order given.</summary>
    private async Task<List<PlanRowDto>> RowsAsync(ShipmentViewer viewer, List<int> ids, CancellationToken ct)
    {
        if (ids.Count == 0) return [];
        var list = await Full(context.Shipments.AsNoTracking().Where(s => ids.Contains(s.Id))).ToListAsync(ct);
        var docs = await CustomsQueries.DocumentsForAsync(context, list.SelectMany(s => s.Declarations).Select(d => d.Id), ct);
        var onLeave = await OnLeaveAsync(AppClock.Today, ct);
        var lines = await LineSummariesAsync(ids, ct);
        var byId = list.ToDictionary(s => s.Id);
        return ids.Where(byId.ContainsKey).Select(id => ToRow(byId[id], docs, viewer, onLeave, lines.GetValueOrDefault(id))).ToList();
    }

    /// <summary>What a row shows of a shipment's invoice lines: their totals and the first line.</summary>
    private sealed record LineSummary(decimal NetWeightKg, decimal Quantity, decimal Ctns, decimal Amount,
        string? PoNo, string? StyleNo, string? HsCode, decimal? UnitPrice, string? Description);

    /// <summary>
    /// The lines' totals and first line for each shipment, worked out by the database: a row needs
    /// these few figures, not every line (an invoice can have hundreds).
    /// </summary>
    private async Task<Dictionary<int, LineSummary>> LineSummariesAsync(ICollection<int> shipmentIds, CancellationToken ct)
    {
        if (shipmentIds.Count == 0) return [];
        var ids = shipmentIds.Distinct().ToList();
        var totals = await context.CargoInvoiceLines.AsNoTracking()
            .Where(l => ids.Contains(l.CargoInvoice.ShipmentId))
            .GroupBy(l => l.CargoInvoice.ShipmentId)
            .Select(g => new { Id = g.Key, Net = g.Sum(l => l.NetWeightKg), Qty = g.Sum(l => l.Quantity), Ctns = g.Sum(l => l.Ctns), Amount = g.Sum(l => l.Amount) })
            .ToListAsync(ct);
        // Line 1 of each invoice (lines are numbered from 1); the first invoice's one is the row's.
        var firsts = (await context.CargoInvoiceLines.AsNoTracking()
                .Where(l => ids.Contains(l.CargoInvoice.ShipmentId) && l.LineNo == 1)
                .Select(l => new { l.CargoInvoice.ShipmentId, l.CargoInvoice.SortOrder, l.CargoInvoiceId, l.PoNo, l.StyleNo, l.HsCode, l.UnitPrice, l.Description })
                .ToListAsync(ct))
            .GroupBy(l => l.ShipmentId)
            .ToDictionary(g => g.Key, g => g.OrderBy(l => l.SortOrder).ThenBy(l => l.CargoInvoiceId).First());
        return totals.ToDictionary(t => t.Id, t =>
        {
            var f = firsts.GetValueOrDefault(t.Id);
            return new LineSummary(t.Net, t.Qty, t.Ctns, t.Amount, f?.PoNo, f?.StyleNo, f?.HsCode, f?.UnitPrice, f?.Description);
        });
    }

    /// <summary>
    /// Completed shipments of the set with a declaration that isn't fully invoiced: it has no billable
    /// charge yet, or a billable kind of charge (service → tax invoice, reimbursement → disbursement,
    /// debit note → debit note) without its issued document. The same test as CustomsQueries.Totals'
    /// "Invoiced", asked of the database instead of loading every declaration and its charges.
    /// A completed shipment with no declaration has nothing to bill yet: it isn't counted.
    /// </summary>
    private async Task<HashSet<int>> NotInvoicedAsync(IQueryable<Shipment> completed, CancellationToken ct)
    {
        var docs = context.BillingDocuments.Where(b => b.Status == BillingDocStatus.Issued);
        var ids = await completed
            .Where(s => s.Declarations.Any(d =>
                !d.Charges.Any(c => (c.Category == ChargeCategory.Service || c.Category == ChargeCategory.Reimbursement
                                     || c.Category == ChargeCategory.DebitNote) && c.Amount > 0)
                || (d.Charges.Any(c => c.Category == ChargeCategory.Service && c.Amount > 0)
                    && !docs.Any(b => b.DeclarationId == d.Id && b.Type == BillingDocType.TaxInvoice))
                || (d.Charges.Any(c => c.Category == ChargeCategory.Reimbursement && c.Amount > 0)
                    && !docs.Any(b => b.DeclarationId == d.Id && b.Type == BillingDocType.Disbursement))
                || (d.Charges.Any(c => c.Category == ChargeCategory.DebitNote && c.Amount > 0)
                    && !docs.Any(b => b.DeclarationId == d.Id && b.Type == BillingDocType.DebitNote))))
            .Select(s => s.Id)
            .ToListAsync(ct);
        return ids.ToHashSet();
    }

    public async Task<Result<ShipmentDetailDto>> GetAsync(ShipmentViewer viewer, int id, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: false, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentDetailDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);

        var history = await context.ShipmentEvents.AsNoTracking()
            .Where(e => e.ShipmentId == id)
            .Include(e => e.User)
            .OrderByDescending(e => e.At)
            .Take(200)
            .ToListAsync(ct);
        var docs = await CustomsQueries.DocumentsForAsync(context, s.Declarations.Select(d => d.Id), ct);
        var imported = await CustomsQueries.ImportedAsync(context,
            s.CargoInvoices.SelectMany(i => i.Lines).Where(l => l.CdcItemId != null).Select(l => l.CdcItemId!.Value), null, ct);
        var overriders = await cargo.NamesAsync(s.CargoInvoices.SelectMany(i => i.Lines).Select(l => l.OverrideById), ct);
        var hasCdc = await context.CdcItems.AnyAsync(i => i.MasterList.ClientId == s.ClientId && i.MasterList.IsOpen && i.IsActive, ct);
        return Result<ShipmentDetailDto>.Success(ToDetail(s, viewer, history, docs, imported, overriders, hasCdc));
    }

    public async Task<ShipmentSuggestionsDto> SuggestionsAsync(ShipmentViewer viewer, CancellationToken ct)
    {
        var q = Visible(viewer);
        async Task<List<string>> Distinct(IQueryable<string?> values) =>
            // Ordered before the limit, so the same 300 come back every time.
            (await values.Where(v => v != null && v != "").Distinct().OrderBy(v => v).Take(300).ToListAsync(ct))
            .Select(v => v!.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(v => v).ToList();
        return new ShipmentSuggestionsDto(
            await Distinct(q.Select(s => s.ConsigneeName)), await Distinct(q.Select(s => s.ForwarderName)),
            await Distinct(q.Select(s => s.ShipperName)), await Distinct(q.Select(s => s.BrokerName)),
            await Distinct(q.Select(s => s.Material)), await Distinct(q.Select(s => s.Export!.EtdPort)));
    }

    /* =================================== Create / save =================================== */

    public async Task<Result<ShipmentDetailDto>> CreateAsync(ShipmentViewer viewer, SaveShipmentDto dto, CancellationToken ct)
    {
        if (!viewer.CanCreate) return Result<ShipmentDetailDto>.Fail("You can't create shipments.", ErrorType.Unauthorized);

        var client = await context.Clients.Include(c => c.Operators).FirstOrDefaultAsync(c => c.Id == dto.ClientId, ct);
        if (client is null || (!viewer.SeeAll && client.Operators.All(o => o.UserId != viewer.UserId)))
            return Result<ShipmentDetailDto>.Fail("Choose one of your clients.", ErrorType.Validation);
        if (!client.IsActive)
            return Result<ShipmentDetailDto>.Fail($"{client.CompanyName} is inactive.", ErrorType.Validation);

        // The chosen operator if they handle the client; else me if I do; else the primary.
        var operatorIds = client.Operators.Select(o => o.UserId).ToHashSet();
        int? ownerId = dto.OwnerId is int o && operatorIds.Contains(o) ? o
            : operatorIds.Contains(viewer.UserId) ? viewer.UserId
            : client.Operators.FirstOrDefault(x => x.IsPrimary)?.UserId;

        var shipment = new Shipment
        {
            JobNo = "",
            Direction = dto.Direction,
            Stage = "",
            ClientId = client.Id,
            Client = client,
            OwnerId = ownerId,
            CreatedById = viewer.UserId,
        };
        var problem = await ApplyAsync(viewer, shipment, dto, ct);
        if (problem is not null) return Result<ShipmentDetailDto>.Fail(problem.Value.Message, problem.Value.Type);

        Stages.Refresh(shipment);
        shipment.Events.Add(new ShipmentEvent { Type = ShipmentEventType.Created, ToStage = shipment.Stage, UserId = viewer.UserId });
        context.Shipments.Add(shipment);

        // Shipment numbers run per direction and month (IMP-2611-001). Two people saving at the
        // same moment can pick the same number; the unique index catches it and we take the next.
        for (var attempt = 0; ; attempt++)
        {
            shipment.JobNo = await NextJobNoAsync(dto.Direction, ct);
            try
            {
                await context.SaveChangesAsync(ct);
                break;
            }
            catch (DbUpdateException ex) when (attempt < 4 && AccountingRules.IsUniqueViolation(ex) && ex.InnerException!.Message.Contains("JobNo"))
            {
                logger.LogInformation("Shipment number {JobNo} was taken, trying the next one", shipment.JobNo);
            }
            catch (DbUpdateException ex) when (AccountingRules.IsUniqueViolation(ex))
            {
                return Result<ShipmentDetailDto>.Fail("An invoice or declaration number was just taken by another shipment. Check and save again.", ErrorType.Conflict);
            }
        }

        if (ownerId is int owner && owner != viewer.UserId)
            await notifications.NotifyAsync([owner], $"New shipment {shipment.JobNo} for {client.CompanyName}",
                $"Now at {Stages.Label(shipment.Direction, shipment.Stage)}.", Link(shipment.Id), ct: ct);

        return await GetAsync(viewer, shipment.Id, ct);
    }

    public async Task<Result<ShipmentDetailDto>> UpdateAsync(ShipmentViewer viewer, int id, SaveShipmentDto dto, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: true, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentDetailDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);
        if (!CanEdit(viewer, s))
            return Result<ShipmentDetailDto>.Fail("You can't edit this shipment.", ErrorType.Unauthorized);
        if (dto.Direction != s.Direction)
            return Result<ShipmentDetailDto>.Fail("A saved shipment stays an import or an export; open a new one instead.", ErrorType.Validation);

        // The client can change until a declaration has been invoiced.
        if (dto.ClientId != s.ClientId)
        {
            if (await context.BillingDocuments.AnyAsync(d => d.ShipmentId == s.Id, ct))
                return Result<ShipmentDetailDto>.Fail("Documents are issued for this shipment, so its client can't change.", ErrorType.Validation);
            var client = await context.Clients.Include(c => c.Operators).ThenInclude(o => o.User).FirstOrDefaultAsync(c => c.Id == dto.ClientId, ct);
            if (client is null || !client.IsActive || (!viewer.SeeAll && client.Operators.All(o => o.UserId != viewer.UserId)))
                return Result<ShipmentDetailDto>.Fail("Choose one of your active clients.", ErrorType.Validation);
            s.ClientId = client.Id;
            s.Client = client;
            s.OwnerId = client.Operators.FirstOrDefault(o => o.IsPrimary)?.UserId;
        }

        var before = Snapshot(s);
        var stageBefore = s.Stage;
        var problem = await ApplyAsync(viewer, s, dto, ct);
        if (problem is not null) return Result<ShipmentDetailDto>.Fail(problem.Value.Message, problem.Value.Type);

        // Hand the shipment to another of the client's operators.
        var previousOwner = EffectiveOwnerId(s);
        if (dto.OwnerId is int newOwner && newOwner != s.OwnerId)
        {
            if (s.Client.Operators.All(o => o.UserId != newOwner))
                return Result<ShipmentDetailDto>.Fail("Choose one of the client's operators.", ErrorType.Validation);
            s.OwnerId = newOwner;
            var name = s.Client.Operators.First(o => o.UserId == newOwner).User?.UserName;
            s.Events.Add(new ShipmentEvent { Type = ShipmentEventType.Reassigned, Note = $"Handed to {name}", UserId = viewer.UserId });
        }

        var moved = Stages.Refresh(s);
        var changed = Changes(before, Snapshot(s));
        if (changed.Count > 0 || moved)
            s.Events.Add(new ShipmentEvent
            {
                Type = moved ? ShipmentEventType.Completed : ShipmentEventType.Edited,
                FromStage = moved ? stageBefore : null,
                ToStage = moved ? s.Stage : null,
                Note = changed.Count > 0 ? "Changed " + string.Join(", ", changed) : null,
                UserId = viewer.UserId,
            });
        s.UpdatedAt = DateTime.UtcNow;

        try
        {
            await context.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (AccountingRules.IsUniqueViolation(ex))
        {
            return Result<ShipmentDetailDto>.Fail("An invoice or declaration number was just taken by another shipment. Check and save again.", ErrorType.Conflict);
        }

        var owner = EffectiveOwnerId(s);
        if (owner is int o && o != viewer.UserId && (o != previousOwner || moved))
            await notifications.NotifyAsync([o],
                o != previousOwner ? $"{s.JobNo} was handed to you" : $"{s.JobNo} is now at {Stages.Label(s.Direction, s.Stage)}",
                $"{s.Client.CompanyName} · {Stages.Label(s.Direction, s.Stage)}", Link(s.Id), ct: ct);

        return await GetAsync(viewer, id, ct);
    }

    public async Task<Result<ShipmentDetailDto>> CancelAsync(ShipmentViewer viewer, int id, string? reason, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: true, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentDetailDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);
        if (!viewer.CanCancel)
            return Result<ShipmentDetailDto>.Fail("Only the Operations Manager can cancel a shipment.", ErrorType.Unauthorized);
        if (s.Status == ShipmentStatus.Cancelled)
            return Result<ShipmentDetailDto>.Fail("The shipment is already cancelled.", ErrorType.Validation);
        if (string.IsNullOrWhiteSpace(reason))
            return Result<ShipmentDetailDto>.Fail("Say why the shipment is cancelled.", ErrorType.Validation);
        if (await context.BillingDocuments.AnyAsync(d => d.ShipmentId == s.Id && d.Status == BillingDocStatus.Issued, ct))
            return Result<ShipmentDetailDto>.Fail("Documents are issued for this shipment. Void them in Accounting first.", ErrorType.Validation);

        s.Events.Add(new ShipmentEvent
        {
            Type = ShipmentEventType.Cancelled, FromStage = s.Stage, ToStage = Stages.Cancelled, Note = reason.Trim(), UserId = viewer.UserId,
        });
        s.Status = ShipmentStatus.Cancelled;
        s.Stage = Stages.Cancelled;
        s.StageChangedAt = DateTime.UtcNow;
        s.ClosedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(ct);
        return await GetAsync(viewer, id, ct);
    }

    /// <summary>Copies the form onto the shipment: details, cargo, containers and declarations.</summary>
    private async Task<(string Message, ErrorType Type)?> ApplyAsync(ShipmentViewer viewer, Shipment s, SaveShipmentDto dto, CancellationToken ct)
    {
        var problem = Validate(dto);
        if (problem is not null) return (problem, ErrorType.Validation);

        var load = dto.Freight == FreightMethod.Air ? LoadType.None : dto.LoadType == LoadType.None ? LoadType.Fcl : dto.LoadType;
        var invoices = dto.Invoices ?? [];
        var containers = load == LoadType.None ? [] : dto.Containers ?? [];
        var cargoProblem = CargoService.ValidateCargo(s.Direction, dto.Freight, load, invoices, containers);
        if (cargoProblem is not null) return (cargoProblem, ErrorType.Validation);
        if (await cargo.DuplicateInvoiceAsync(dto.ClientId, s.Id == 0 ? null : s.Id, invoices.Select(i => i.InvoiceNo), ct) is string dup)
            return (dup, ErrorType.Conflict);
        var (cdcProblem, over) = await cargo.CheckCdcAsync(viewer.CanApprove, s, dto.ClientId, invoices, ct);
        if (cdcProblem is not null) return (cdcProblem, ErrorType.Validation);

        var declProblem = await CheckDeclarationsAsync(s, dto.Declarations ?? [], ct);
        if (declProblem is not null) return declProblem;

        s.Freight = dto.Freight;
        s.LoadType = load;
        s.ClearedBy = dto.ClearedBy;
        s.Incoterm = Clean(dto.Incoterm)?.ToUpperInvariant();
        s.ReceivedDocumentDate = dto.ReceivedDocumentDate;
        s.IsException = dto.IsException;
        s.ShipperName = Clean(dto.ShipperName);
        s.ConsigneeName = Clean(dto.ConsigneeName);
        s.ForwarderName = Clean(dto.ForwarderName);
        s.BrokerName = Clean(dto.BrokerName);
        s.Material = Clean(dto.Material);
        s.Quantity = dto.Quantity;
        s.QuantityUnit = Clean(dto.QuantityUnit)?.ToUpperInvariant();
        s.Cbm = dto.Cbm;
        s.ClearancePortId = dto.ClearancePortId;
        s.BookingNo = Clean(dto.BookingNo)?.ToUpperInvariant();
        s.HblNo = Clean(dto.HblNo)?.ToUpperInvariant();
        s.HblDate = dto.HblDate;
        var air = dto.Freight == FreightMethod.Air;
        s.Vessel = air ? null : Clean(dto.Vessel)?.ToUpperInvariant();
        s.VoyageNo = air ? null : Clean(dto.VoyageNo)?.ToUpperInvariant();
        s.FlightNo = air ? Clean(dto.FlightNo)?.ToUpperInvariant() : null;
        s.Eta = dto.Eta;

        // Direction-only fields go to the shipment's import or export detail row (one or the other).
        if (s.Direction == ShipmentDirection.Import)
        {
            s.Export = null;
            var importDetail = s.Import ??= new ShipmentImportDetail();
            importDetail.OriginCountry = Clean(dto.OriginCountry)?.ToUpperInvariant();
            importDetail.Ata = dto.Ata;
            importDetail.ArriveFty = dto.ArriveFty;
            importDetail.DoDate = dto.DoDate;
            importDetail.PermitStatus = dto.PermitStatus;
            importDetail.AuthorizeDate = dto.AuthorizeDate;
        }
        else
        {
            s.Import = null;
            var exportDetail = s.Export ??= new ShipmentExportDetail();
            exportDetail.DestinationCountry = Clean(dto.DestinationCountry)?.ToUpperInvariant();
            exportDetail.EtdPort = Clean(dto.EtdPort);
            exportDetail.Crd = dto.Crd;
            exportDetail.Etd = dto.Etd;
            exportDetail.Atd = dto.Atd;
            exportDetail.CheckInDate = air ? dto.CheckInDate : null;
            exportDetail.CutOffDate = dto.CutOffDate;
            exportDetail.AirCutoffAt = air ? Utc(dto.AirCutoffAt) : null;
            exportDetail.CyCutoffAt = !air ? Utc(dto.CyCutoffAt) : null;
            exportDetail.SiCutoffAt = !air ? Utc(dto.SiCutoffAt) : null;
            exportDetail.VgmCutoffAt = !air ? Utc(dto.VgmCutoffAt) : null;
            exportDetail.StuffingDate = !air ? dto.StuffingDate : null;
            exportDetail.CoForm = Clean(dto.CoForm)?.ToUpperInvariant();
            exportDetail.CoNumber = Clean(dto.CoNumber)?.ToUpperInvariant();
            exportDetail.CoStatus = Clean(dto.CoStatus);
        }
        s.ThcHblNo = Clean(dto.ThcHblNo)?.ToUpperInvariant();
        s.ThcHblDate = dto.ThcHblDate;
        s.ThcHblAmount = dto.ThcHblAmount;
        s.Notes = Clean(dto.Notes);

        cargo.ApplyCargo(s, invoices, containers, over, viewer.UserId);
        await ApplyDeclarationsAsync(viewer, s, dto.Declarations ?? [], ct);
        return null;
    }

    private static string? Validate(SaveShipmentDto dto)
    {
        if (dto.Quantity is < 0 || dto.Cbm is < 0 || dto.ThcHblAmount is < 0) return "Quantities and amounts can't be negative.";
        if (dto.Etd is DateOnly etd && dto.Eta is DateOnly eta && eta < etd) return "The ETA can't be before the ETD.";
        if (dto.Atd is DateOnly atd && dto.Ata is DateOnly ata && ata < atd) return "The ATA can't be before the ATD.";
        if (dto.Ata is DateOnly a && dto.ArriveFty is DateOnly f && f < a) return "Arrive FTY can't be before the ATA.";
        if (Clean(dto.Incoterm) is string inc && !Incoterms.Contains(inc.ToUpperInvariant())) return "Choose an Incoterm from the list.";
        if (Clean(dto.OriginCountry) is { Length: not 2 } || Clean(dto.DestinationCountry) is { Length: not 2 }) return "Choose the country from the list.";
        return null;
    }

    /// <summary>Declarations as entered: both no. and date, unique, and invoiced ones left alone.</summary>
    private async Task<(string Message, ErrorType Type)?> CheckDeclarationsAsync(Shipment s, List<SaveShipmentDeclarationDto> rows, CancellationToken ct)
    {
        var seen = new HashSet<string>();
        foreach (var r in rows)
        {
            var no = Clean(r.DeclarationNo)?.ToUpperInvariant();
            if (no is null && r.DeclarationDate is null && Clean(r.Notes) is null && r.Id is null) continue;
            if (no is null || r.DeclarationDate is null) return ("Enter both the declaration no. and its date.", ErrorType.Validation);
            if (no.Length > 40) return ("The declaration number is too long.", ErrorType.Validation);
            if (!seen.Add(no)) return ($"Declaration {no} is entered twice.", ErrorType.Validation);
            if (r.Id is int id && s.Declarations.All(d => d.Id != id)) return ("That declaration is not on this shipment.", ErrorType.Validation);
        }
        var numbers = seen.ToList();
        var mine = s.Declarations.Select(d => d.Id).ToList();
        var clash = await context.CustomsDeclarations.AsNoTracking()
            .Where(d => numbers.Contains(d.DeclarationNo) && !mine.Contains(d.Id))
            .Select(d => new { d.DeclarationNo, d.Shipment.JobNo }).FirstOrDefaultAsync(ct);
        if (clash is not null) return ($"Declaration {clash.DeclarationNo} is already recorded on {clash.JobNo}.", ErrorType.Conflict);

        var keptIds = rows.Where(r => r.Id is not null).Select(r => r.Id!.Value).ToHashSet();
        var withDocs = await context.BillingDocuments.AsNoTracking()
            .Where(d => d.DeclarationId != null && mine.Contains(d.DeclarationId.Value))
            .Select(d => new { DeclarationId = d.DeclarationId!.Value, d.Status, d.DocNo })
            .ToListAsync(ct);
        foreach (var d in s.Declarations)
        {
            var docs = withDocs.Where(x => x.DeclarationId == d.Id).ToList();
            if (!keptIds.Contains(d.Id))
            {
                if (docs.Count > 0) return ($"Declaration {d.DeclarationNo} has documents ({docs[0].DocNo}), so it stays on record.", ErrorType.Validation);
                continue;
            }
            var row = rows.First(r => r.Id == d.Id);
            var invoiced = docs.Any(x => x.Status == BillingDocStatus.Issued);
            if (invoiced && (Clean(row.DeclarationNo)?.ToUpperInvariant() != d.DeclarationNo || row.DeclarationDate != d.DeclarationDate))
                return ($"Declaration {d.DeclarationNo} is invoiced with this number and date. Void its documents first to change them.", ErrorType.Validation);
        }
        return null;
    }

    private async Task ApplyDeclarationsAsync(ShipmentViewer viewer, Shipment s, List<SaveShipmentDeclarationDto> rows, CancellationToken ct)
    {
        var keep = rows.Where(r => r.Id is not null).Select(r => r.Id!.Value).ToHashSet();
        foreach (var gone in s.Declarations.Where(d => !keep.Contains(d.Id)).ToList())
        {
            s.Declarations.Remove(gone);
            context.CustomsDeclarations.Remove(gone);
        }
        foreach (var r in rows)
        {
            var no = Clean(r.DeclarationNo)?.ToUpperInvariant();
            if (no is null || r.DeclarationDate is not DateOnly date) continue;
            if (r.Id is int id)
            {
                var d = s.Declarations.First(x => x.Id == id);
                if (d.DeclarationDate != date)
                {
                    d.BillingDate = await AccountingRules.NextWorkingDayAsync(date);
                    d.ExchangeRate = await AccountingRules.RateOnAsync(context, d.BillingDate, ct);
                }
                d.DeclarationNo = no;
                d.DeclarationDate = date;
                d.Notes = Clean(r.Notes);
                d.PortId = s.ClearancePortId ?? d.PortId;
            }
            else
            {
                s.Declarations.Add(await cargo.NewDeclarationAsync(s, no, date, r.Notes, viewer.UserId, ct));
            }
        }
        s.DeclarationNo = s.Declarations.Count == 0 ? null : Cut(string.Join(", ", s.Declarations.Select(d => d.DeclarationNo)), 200);
    }

    /* =================================== Documents =================================== */

    public async Task<Result<ShipmentDetailDto>> UploadAsync(
        ShipmentViewer viewer, int id, IReadOnlyList<IFormFile> files, IReadOnlyList<DocumentType> types, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: true, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentDetailDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);
        if (!CanEdit(viewer, s))
            return Result<ShipmentDetailDto>.Fail("You can't add files to this shipment.", ErrorType.Unauthorized);
        if (files.Count == 0) return Result<ShipmentDetailDto>.Fail("Choose at least one file.", ErrorType.Validation);
        if (files.Count > MaxFilesPerUpload)
            return Result<ShipmentDetailDto>.Fail($"Add up to {MaxFilesPerUpload} files at a time.", ErrorType.Validation);
        if (types.Count != files.Count)
            return Result<ShipmentDetailDto>.Fail("Choose a document type for every file.", ErrorType.Validation);

        foreach (var f in files)
        {
            if (f.Length == 0) return Result<ShipmentDetailDto>.Fail($"{f.FileName} is empty.", ErrorType.Validation);
            if (f.Length > MaxFileBytes) return Result<ShipmentDetailDto>.Fail($"{f.FileName} is larger than 25 MB.", ErrorType.Validation);
            if (!AllowedFiles.ContainsKey(Path.GetExtension(f.FileName)))
                return Result<ShipmentDetailDto>.Fail($"{f.FileName}: use PDF, Excel, Word, CSV or an image.", ErrorType.Validation);
        }

        var added = new List<string>();
        for (var i = 0; i < files.Count; i++)
        {
            var file = files[i];
            var type = types[i];
            var name = Path.GetFileName(file.FileName).Trim();
            var ext = Path.GetExtension(name).ToLowerInvariant();

            await using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer, ct);
            buffer.Position = 0;
            var sha = Convert.ToHexString(await SHA256.HashDataAsync(buffer, ct)).ToLowerInvariant();
            buffer.Position = 0;

            var url = await fileStorage.UploadAsync(buffer, $"shipments/{s.Id}/{Guid.NewGuid():N}{ext}", AllowedFiles[ext], ct);

            // The same type and file name again is a new version of that file.
            var version = s.Documents
                .Where(d => d.RemovedAt is null && d.Type == type && string.Equals(d.FileName, name, StringComparison.OrdinalIgnoreCase))
                .Select(d => d.Version)
                .DefaultIfEmpty(0)
                .Max() + 1;

            s.Documents.Add(new ShipmentDocument
            {
                Type = type, FileName = name, Url = url, ContentType = AllowedFiles[ext], SizeBytes = file.Length,
                Sha256 = sha, Version = version, UploadedById = viewer.UserId,
            });
            added.Add($"{Stages.DocLabel(type)}: {name}" + (version > 1 ? $" (v{version})" : ""));
        }

        s.Events.Add(new ShipmentEvent { Type = ShipmentEventType.DocumentAdded, Note = Cut(string.Join("; ", added), 1000), UserId = viewer.UserId });
        await context.SaveChangesAsync(ct);
        return await GetAsync(viewer, id, ct);
    }

    public async Task<Result<ShipmentDetailDto>> RemoveDocumentAsync(ShipmentViewer viewer, int id, int documentId, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: true, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentDetailDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);
        if (!CanEdit(viewer, s))
            return Result<ShipmentDetailDto>.Fail("You can't remove files from this shipment.", ErrorType.Unauthorized);

        var doc = s.Documents.FirstOrDefault(d => d.Id == documentId && d.RemovedAt is null);
        if (doc is null) return Result<ShipmentDetailDto>.Fail("That file is not on this shipment.", ErrorType.NotFound);

        // Kept in storage and in the history.
        doc.RemovedAt = DateTime.UtcNow;
        doc.RemovedById = viewer.UserId;
        s.Events.Add(new ShipmentEvent
        {
            Type = ShipmentEventType.DocumentRemoved,
            Note = $"{Stages.DocLabel(doc.Type)}: {doc.FileName}" + (doc.Version > 1 ? $" (v{doc.Version})" : ""),
            UserId = viewer.UserId,
        });
        await context.SaveChangesAsync(ct);
        return await GetAsync(viewer, id, ct);
    }

    public async Task<Result<RequestDocumentsResultDto>> RequestDocumentsAsync(
        ShipmentViewer viewer, int id, RequestDocumentsDto dto, CancellationToken ct)
    {
        var s = await LoadAsync(id, tracking: true, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<RequestDocumentsResultDto>.Fail($"Shipment {id} not found.", ErrorType.NotFound);
        if (!CanEdit(viewer, s))
            return Result<RequestDocumentsResultDto>.Fail("You can't work on this shipment.", ErrorType.Unauthorized);

        var wanted = (dto.Documents ?? []).Select(d => d.Trim()).Where(d => d.Length > 0).Distinct().ToList();
        if (wanted.Count == 0) return Result<RequestDocumentsResultDto>.Fail("Pick what you need.", ErrorType.Validation);

        var sender = await context.Users.AsNoTracking().FirstAsync(u => u.Id == viewer.UserId, ct);
        string? emailedTo = null;
        if (dto.SendEmail)
        {
            if (string.IsNullOrWhiteSpace(s.Client.Email))
                return Result<RequestDocumentsResultDto>.Fail(
                    $"{s.Client.CompanyName} has no email. Add one on the client, or untick “Send by email”.", ErrorType.Validation);

            var enc = (string? v) => WebUtility.HtmlEncode(v ?? "");
            var refs = string.Join(", ", new[] { s.HblNo is null ? null : $"B/L {s.HblNo}", s.BookingNo is null ? null : $"booking {s.BookingNo}",
                s.Eta is null ? null : $"ETA {s.Eta:d MMM}" }.Where(x => x is not null));
            var body =
                $"<p>Dear {enc(s.Client.ContactName ?? s.Client.CompanyName)},</p>" +
                $"<p>For shipment <b>{enc(s.JobNo)}</b>{(refs.Length > 0 ? $" ({enc(refs)})" : "")}, please send us:</p>" +
                $"<ul>{string.Join("", wanted.Select(w => $"<li>{enc(w)}</li>"))}</ul>" +
                (dto.NeededBy is DateOnly by ? $"<p>We need them by <b>{by:dddd d MMMM yyyy}</b>.</p>" : "") +
                (Clean(dto.Message) is string m ? $"<p>{enc(m).Replace("\n", "<br>")}</p>" : "") +
                $"<p>Thank you,<br>{enc(sender.UserName)}<br>Grateful Solutions</p>";
            emailQueue.Enqueue(s.Client.Email, $"Documents needed for {s.JobNo}", body);
            emailedTo = s.Client.Email;
        }

        s.Events.Add(new ShipmentEvent
        {
            Type = ShipmentEventType.DocumentsRequested,
            Note = Cut($"Asked {s.Client.CompanyName} for {string.Join(", ", wanted)}"
                       + (dto.NeededBy is DateOnly d ? $" by {d:d MMM}" : "")
                       + (emailedTo is null ? "" : $" · emailed {emailedTo}"), 1000),
            UserId = viewer.UserId,
        });
        await context.SaveChangesAsync(ct);
        return Result<RequestDocumentsResultDto>.Success(new RequestDocumentsResultDto(emailedTo is not null, emailedTo));
    }

    /* =================================== My Work =================================== */

    public async Task<MyWorkDto> MyWorkAsync(ShipmentViewer viewer, CancellationToken ct)
    {
        var today = AppClock.Today;
        var uid = viewer.UserId;
        var onLeave = await OnLeaveAsync(today, ct);

        // My shipments still being worked (Pending or In Progress), and the ones I cover.
        var open = await Full(Visible(viewer).Where(s => s.Status == ShipmentStatus.Pending || s.Status == ShipmentStatus.InProgress))
            .ToListAsync(ct);
        var completedIds = viewer.CanViewAccounting
            ? await NotInvoicedAsync(Visible(viewer).Where(s => s.Status == ShipmentStatus.Completed), ct)
            : [];
        var completed = completedIds.Count == 0 ? []
            : await Full(context.Shipments.AsNoTracking().Where(s => completedIds.Contains(s.Id))).ToListAsync(ct);
        var docs = await CustomsQueries.DocumentsForAsync(context,
            open.Concat(completed).SelectMany(s => s.Declarations).Select(d => d.Id), ct);
        var lines = await LineSummariesAsync(open.Concat(completed).Select(s => s.Id).ToList(), ct);

        var items = open.Select(s => (s, item: ToRow(s, docs, viewer, onLeave, lines.GetValueOrDefault(s.Id)))).ToList();
        bool Mine((Shipment s, PlanRowDto item) x) => EffectiveOwnerId(x.s) == uid || x.item.Covering;
        var responsible = items.Where(Mine).ToList();

        var waiting = responsible.Select(x => x.item)
            .OrderBy(i => i.Direction == ShipmentDirection.Import ? i.Eta ?? DateOnly.MaxValue : i.Etd ?? DateOnly.MaxValue)
            .ToList();
        var toInvoice = completed.Select(s => ToRow(s, docs, viewer, onLeave, lines.GetValueOrDefault(s.Id))).OrderBy(i => i.ArriveFty ?? i.Atd).ToList();
        var arriving = responsible.Count(x => x.s.Direction == ShipmentDirection.Import && x.s.Import?.Ata is null &&
                                              x.s.Eta >= today && x.s.Eta <= today.AddDays(3));

        // Colleagues on leave whose clients I back up.
        var myLinks = await context.ClientOperators.AsNoTracking()
            .Where(o => o.UserId == uid && o.Client.IsActive)
            .Select(o => new { o.ClientId, o.IsPrimary, o.Client.CompanyName, o.Client.Code })
            .ToListAsync(ct);
        var myClientIds = myLinks.Select(l => l.ClientId).ToList();
        var primaries = await context.ClientOperators.AsNoTracking()
            .Where(o => myClientIds.Contains(o.ClientId) && o.IsPrimary)
            .Select(o => new { o.ClientId, o.UserId, o.User.UserName, o.User.ImageUrl })
            .ToListAsync(ct);

        var covering = primaries
            .Where(p => p.UserId != uid && onLeave.ContainsKey(p.UserId) && myLinks.Any(l => l.ClientId == p.ClientId && !l.IsPrimary))
            .GroupBy(p => p.UserId)
            .Select(g => new CoveringDto(g.Key, g.First().UserName, g.First().ImageUrl, onLeave[g.Key],
                items.Count(x => x.item.Covering && EffectiveOwnerId(x.s) == g.Key)))
            .ToList();

        var openByClient = open.GroupBy(s => s.ClientId).ToDictionary(g => g.Key, g => g.Count());
        var clients = myLinks
            .OrderByDescending(l => l.IsPrimary).ThenBy(l => l.CompanyName)
            .Select(l =>
            {
                var primary = primaries.FirstOrDefault(p => p.ClientId == l.ClientId);
                var coveringFor = !l.IsPrimary && primary is not null && onLeave.ContainsKey(primary.UserId) ? primary.UserName : null;
                return new MyClientDto(l.ClientId, l.CompanyName, l.Code, l.IsPrimary, coveringFor, openByClient.GetValueOrDefault(l.ClientId));
            })
            .ToList();

        // Alerts: papers about to expire, and late ships (ETA / ETD passed with no actual date).
        var alerts = new List<WorkAlertDto>();
        var horizon = today.AddDays(60);
        var paperClients = viewer.SeeAll && !viewer.CanUpdate ? null : myClientIds;
        var papers = await context.ClientPapers.AsNoTracking()
            .Where(p => p.ValidUntil != null && p.ValidUntil <= horizon && p.Client.IsActive)
            .Where(p => paperClients == null || paperClients.Contains(p.ClientId))
            .Select(p => new { p.ClientId, p.Client.CompanyName, p.Type, p.Title, p.ValidUntil })
            .ToListAsync(ct);
        foreach (var p in papers.OrderBy(p => p.ValidUntil))
        {
            var left = p.ValidUntil!.Value.DayNumber - today.DayNumber;
            alerts.Add(new WorkAlertDto("paper",
                $"{p.Title ?? PaperLabel(p.Type)} {(left < 0 ? "expired" : $"expires {(left == 0 ? "today" : $"in {left} day{(left == 1 ? "" : "s")}")}")}",
                $"{p.CompanyName} · {p.ValidUntil:d MMM yyyy}", $"/clients/{p.ClientId}?tab=papers", left < 0 ? "danger" : left <= 30 ? "warning" : "info"));
        }
        // Open master lists only: closing a list once its balance is used up silences it.
        var cdc = await context.CdcMasterLists.AsNoTracking()
            .Where(l => l.IsOpen && l.Client.IsActive && l.ValidUntil != null && l.ValidUntil <= horizon)
            .Where(l => paperClients == null || paperClients.Contains(l.ClientId))
            .OrderBy(l => l.ValidUntil)
            .Select(l => new { l.ClientId, l.Client.CompanyName, l.CdcNo, l.ValidUntil })
            .ToListAsync(ct);
        foreach (var c in cdc)
        {
            var left = c.ValidUntil!.Value.DayNumber - today.DayNumber;
            alerts.Add(new WorkAlertDto("paper", left < 0 ? "CDC master list expired" : $"CDC master list expires in {left} days",
                $"{c.CompanyName} · {c.CdcNo}", $"/cdc?clientId={c.ClientId}", left < 0 ? "danger" : "warning"));
        }
        var expiringPapers = alerts.Count;
        foreach (var (s, _) in responsible)
        {
            if (s.Direction == ShipmentDirection.Import && s.Eta < today && s.Import?.Ata is null)
                alerts.Add(new WorkAlertDto("late", $"ETA passed, no ATA · {s.JobNo}", $"{s.Client.CompanyName} · ETA {s.Eta:d MMM}. Confirm the arrival.", Link(s.Id), "warning"));
            if (s.Direction == ShipmentDirection.Export && s.Export?.Etd < today && s.Export?.Atd is null)
                alerts.Add(new WorkAlertDto("late", $"ETD passed, no ATD · {s.JobNo}", $"{s.Client.CompanyName} · ETD {s.Export?.Etd:d MMM}. Confirm the departure.", Link(s.Id), "warning"));
        }

        return new MyWorkDto(waiting, toInvoice, arriving, expiringPapers, covering,
            alerts.OrderBy(a => a.Tone == "danger" ? 0 : a.Tone == "warning" ? 1 : 2).ToList(), clients);
    }

    /// <summary>Shipments waiting on the viewer, for the sidebar badge.</summary>
    public async Task<int> WaitingCountAsync(ShipmentViewer viewer, CancellationToken ct)
    {
        var work = await MyWorkAsync(viewer, ct);
        return work.Waiting.Count + work.ToInvoice.Count;
    }

    /* =================================== Helpers =================================== */

    private IQueryable<Shipment> Visible(ShipmentViewer viewer)
    {
        var q = context.Shipments.AsNoTracking().AsQueryable();
        if (!viewer.SeeAll) q = q.Where(s => s.Client.Operators.Any(o => o.UserId == viewer.UserId));
        return q;
    }

    /// <summary>
    /// What a row of the Shipping Plans needs loaded. Invoice lines are left out: their totals and
    /// first line come from LineSummariesAsync.
    /// </summary>
    private static IQueryable<Shipment> Full(IQueryable<Shipment> q) =>
        q.Include(s => s.Client).ThenInclude(c => c.Operators).ThenInclude(o => o.User)
         .Include(s => s.Owner)
         .Include(s => s.ClearancePort)
         .Include(s => s.CargoInvoices)
         .Include(s => s.ContainerList)
         .Include(s => s.Declarations).ThenInclude(d => d.Charges)
         .AsSplitQuery();

    private Task<Shipment?> LoadAsync(int id, bool tracking, CancellationToken ct)
    {
        var q = context.Shipments
            .Include(s => s.Client).ThenInclude(c => c.Operators).ThenInclude(o => o.User)
            .Include(s => s.Owner)
            .Include(s => s.ClearancePort)
            .Include(s => s.Documents).ThenInclude(d => d.UploadedBy)
            .Include(s => s.CargoInvoices).ThenInclude(i => i.Lines).ThenInclude(l => l.CdcItem)
            .Include(s => s.CargoInvoices).ThenInclude(i => i.CdcMasterList)
            .Include(s => s.ContainerList)
            .Include(s => s.Declarations).ThenInclude(d => d.Charges)
            .AsSplitQuery();
        if (!tracking) q = q.AsNoTracking();
        return q.FirstOrDefaultAsync(s => s.Id == id, ct);
    }

    /// <summary>Users on approved leave today, with the last day of their leave.</summary>
    private async Task<Dictionary<int, DateOnly>> OnLeaveAsync(DateOnly today, CancellationToken ct)
    {
        var rows = await context.LeaveRequests.AsNoTracking()
            .Where(l => l.Status == LeaveStatus.Approved && l.StartDate <= today && l.EndDate >= today && !l.IsHalfDay)
            .Select(l => new { l.UserId, l.EndDate })
            .ToListAsync(ct);
        return rows.GroupBy(r => r.UserId).ToDictionary(g => g.Key, g => g.Max(r => r.EndDate));
    }

    private static bool CanSee(ShipmentViewer viewer, Shipment s) =>
        viewer.SeeAll || s.Client.Operators.Any(o => o.UserId == viewer.UserId);

    private static bool IsOperator(ShipmentViewer viewer, Shipment s) => s.Client.Operators.Any(o => o.UserId == viewer.UserId);

    private static bool CanEdit(ShipmentViewer viewer, Shipment s) =>
        s.Status != ShipmentStatus.Cancelled && (viewer.CanApprove || (viewer.CanUpdate && (viewer.SeeAll || IsOperator(viewer, s))));

    private static int? EffectiveOwnerId(Shipment s) => s.OwnerId ?? s.Client.Operators.FirstOrDefault(o => o.IsPrimary)?.UserId;

    private static User? EffectiveOwner(Shipment s) => s.Owner ?? s.Client.Operators.FirstOrDefault(o => o.IsPrimary)?.User;

    private static PersonDto? Person(User? u) => u is null ? null : new PersonDto(u.Id, u.UserName, u.ImageUrl);

    private static string BillingOf(Shipment s, ILookup<int, BillingDocument> docs)
    {
        if (s.Declarations.Count == 0) return "Not yet";
        var all = s.Declarations.Select(d => CustomsQueries.Totals(d, docs[d.Id], 0)).ToList();
        if (all.All(x => x.Invoiced)) return "Invoiced";
        return all.Any(x => x.ToIssue.Count > 0) ? "To issue" : "No charges";
    }

    private static PlanRowDto ToRow(Shipment s, ILookup<int, BillingDocument> docs, ShipmentViewer viewer, Dictionary<int, DateOnly> onLeave,
        LineSummary? lines)
    {
        var stages = Stages.Of(s);
        var current = stages.FirstOrDefault(x => !x.Complete);
        var owner = EffectiveOwner(s);
        var covering = owner is not null && owner.Id != viewer.UserId && onLeave.ContainsKey(owner.Id) && IsOperator(viewer, s);
        var decls = s.Declarations.OrderBy(d => d.DeclarationDate).ToList();
        return new PlanRowDto(
            s.Id, s.JobNo, s.Direction, s.Freight, s.LoadType, s.ClientId, s.Client.CompanyName, s.Client.Code,
            s.Status, Stages.ClearanceOf(s), s.Stage, Stages.Label(s.Direction, s.Stage),
            stages.Count(x => x.Complete), stages.Count, current?.Missing.Select(m => m.Label).ToList() ?? [],
            BillingOf(s, docs),
            s.CargoInvoices.OrderBy(i => i.SortOrder).Select(i => i.InvoiceNo).ToList(),
            s.CargoInvoices.Where(i => i.InvoiceDate != null).Min(i => i.InvoiceDate),
            s.HblNo,
            s.ContainerList.OrderBy(c => c.Id).Select(c => new PlanContainerDto(c.ContainerNo, c.Size, c.LinerSeal, c.CustomsSeal)).ToList(),
            s.Eta, s.Import?.Ata, s.Export?.Etd, s.Export?.Atd, s.Import?.ArriveFty,
            decls.Select(d => d.DeclarationNo).ToList(), decls.FirstOrDefault()?.DeclarationDate,
            s.ForwarderName, s.ClearancePort?.Code, s.ClearancePort?.Name,
            s.Quantity, s.QuantityUnit, s.ShipperName, s.ConsigneeName,
            s.Direction == ShipmentDirection.Import ? s.Import?.OriginCountry : s.Export?.DestinationCountry,
            s.BookingNo, s.Export?.Crd, s.ThcHblNo, s.ThcHblDate, s.ThcHblAmount, s.Vessel, s.VoyageNo, s.Export?.CoForm, s.Export?.CoNumber, s.Export?.CoStatus,
            lines?.NetWeightKg ?? 0, s.GrossWeightKg, s.Cbm,
            lines?.PoNo, lines?.StyleNo, lines?.HsCode, lines?.Quantity ?? 0, lines?.Ctns ?? 0, lines?.UnitPrice,
            lines?.Amount ?? 0, lines?.Description, s.Export?.EtdPort, s.Notes,
            Person(owner), covering, covering ? owner!.UserName : null, s.StageChangedAt);
    }

    private static ShipmentDetailDto ToDetail(Shipment s, ShipmentViewer viewer, List<ShipmentEvent> history,
        ILookup<int, BillingDocument> docs, IReadOnlyDictionary<int, decimal> imported, IReadOnlyDictionary<int, string> overriders, bool hasCdc)
    {
        var stages = Stages.Of(s).Select(x => new StageDto(x.Key, x.Label, x.Complete, x.Missing)).ToList();

        // Documents: the latest version of each file, its older versions, and duplicates.
        var all = s.Documents.Where(d => d.RemovedAt is null).ToList();
        var groups = all.GroupBy(d => (d.Type, d.FileName.ToLowerInvariant()))
            .Select(g => g.OrderByDescending(d => d.Version).ToList())
            .ToList();
        var firstBySha = groups.Select(g => g[0]).GroupBy(d => d.Sha256).ToDictionary(g => g.Key, g => g.Min(d => d.Id));
        var documents = groups
            .Select(g =>
            {
                var d = g[0];
                var dupOf = firstBySha[d.Sha256] != d.Id ? firstBySha[d.Sha256] : (int?)null;
                return new ShipmentDocumentDto(d.Id, d.Type, Stages.DocLabel(d.Type), d.FileName, d.Url, d.ContentType, d.SizeBytes,
                    d.Version, Person(d.UploadedBy), d.UploadedAt, dupOf,
                    g.Skip(1).Select(o => new ShipmentDocumentVersionDto(o.Id, o.Version, o.Url, o.SizeBytes, Person(o.UploadedBy), o.UploadedAt)).ToList());
            })
            .OrderBy(d => d.Type).ThenByDescending(d => d.UploadedAt)
            .ToList();

        var owner = EffectiveOwner(s);
        var backup = s.Client.Operators.Where(o => !o.IsPrimary && o.UserId != owner?.Id).Select(o => o.User).FirstOrDefault()
                     ?? s.Client.Operators.Where(o => o.UserId != owner?.Id).Select(o => o.User).FirstOrDefault();
        var operators = s.Client.Operators
            .OrderByDescending(o => o.IsPrimary).ThenBy(o => o.User?.UserName)
            .Where(o => o.User is not null && o.User.IsActive)
            .Select(o => Person(o.User)!)
            .ToList();
        var declarations = s.Declarations.OrderBy(d => d.DeclarationDate).ThenBy(d => d.Id).Select(d =>
        {
            var mine = docs[d.Id].ToList();
            var (_, toIssue, invoiced) = CustomsQueries.Totals(d, mine, 0);
            return new ShipmentDeclarationDto(d.Id, d.DeclarationNo, d.DeclarationDate, d.Notes, mine.Count > 0, invoiced, toIssue.Count);
        }).ToList();

        return new ShipmentDetailDto(
            s.Id, s.JobNo, s.Direction, s.Freight, s.LoadType, s.ClearedBy, s.Incoterm, s.ReceivedDocumentDate,
            s.ClientId, s.Client.CompanyName, s.Client.Code, hasCdc, s.Client.Email, s.Client.ContactName,
            s.Status, s.IsException, Stages.ClearanceOf(s), s.Stage, Stages.Label(s.Direction, s.Stage), s.StageChangedAt, stages,
            Person(owner), Person(backup), operators,
            s.ShipperName, s.ConsigneeName, s.ForwarderName, s.BrokerName, s.Import?.OriginCountry, s.Export?.DestinationCountry, s.Material,
            s.Quantity, s.QuantityUnit, s.GrossWeightKg, s.Cbm, s.InvoiceValue, s.Currency,
            s.ClearancePortId, s.ClearancePort?.Code, s.ClearancePort?.Name, s.Export?.EtdPort, s.BookingNo, s.HblNo, s.HblDate,
            s.Vessel, s.VoyageNo, s.FlightNo, s.Export?.Crd, s.Export?.Etd, s.Export?.Atd, s.Eta, s.Import?.Ata, s.Import?.ArriveFty, s.Export?.CheckInDate, s.Import?.DoDate,
            s.Import?.PermitStatus, s.Import?.AuthorizeDate, s.Export?.CutOffDate, s.Export?.AirCutoffAt, s.Export?.CyCutoffAt, s.Export?.SiCutoffAt, s.Export?.VgmCutoffAt, s.Export?.StuffingDate,
            s.ThcHblNo, s.ThcHblDate, s.ThcHblAmount, s.Export?.CoForm, s.Export?.CoNumber, s.Export?.CoStatus, s.Notes,
            s.CargoInvoices.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i => CargoService.ToDto(i, imported, overriders)).ToList(),
            s.ContainerList.OrderBy(c => c.Id).Select(CargoService.ToDto).ToList(),
            declarations,
            s.CreatedAt, s.UpdatedAt,
            CanEdit(viewer, s),
            viewer.CanCancel && s.Status != ShipmentStatus.Cancelled,
            documents,
            history.Select(e => new ShipmentEventDto(e.Id, e.Type, e.FromStage, e.ToStage, e.Note, Person(e.User), e.At)).ToList());
    }

    private async Task<string> NextJobNoAsync(ShipmentDirection direction, CancellationToken ct)
    {
        var prefix = $"{(direction == ShipmentDirection.Import ? "IMP" : "EXP")}-{AppClock.Today:yyMM}-";
        var used = await context.Shipments.AsNoTracking()
            .Where(s => s.JobNo.StartsWith(prefix))
            .Select(s => s.JobNo)
            .ToListAsync(ct);
        var next = used.Select(j => int.TryParse(j[prefix.Length..], out var n) ? n : 0).DefaultIfEmpty(0).Max() + 1;
        return $"{prefix}{next:000}";
    }

    private static string Link(int id) => $"/plans/{id}";

    private static string PaperLabel(ClientPaperType t) => t switch
    {
        ClientPaperType.AuthorizationLetter => "Authorization letter",
        ClientPaperType.CdcMasterList => "CDC master list",
        ClientPaperType.PatentTax => "Patent tax certificate",
        ClientPaperType.VatCertificate => "VAT certificate",
        ClientPaperType.BusinessRegistration => "Business registration",
        ClientPaperType.BrokerCard => "Customs broker card",
        _ => "Paper",
    };

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();

    private static string Cut(string text, int max) => text.Length <= max ? text : text[..(max - 1)] + "…";

    /// <summary>Times from the form are Phnom Penh time; stored as UTC.</summary>
    private static DateTime? Utc(DateTime? local) => local is DateTime t
        ? TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(t, DateTimeKind.Unspecified), AppClock.Zone)
        : null;

    /// <summary>The values whose change goes in the history, by label.</summary>
    private static Dictionary<string, string?> Snapshot(Shipment s) => new()
    {
        ["client"] = s.ClientId.ToString(),
        ["freight"] = $"{s.Freight}/{s.LoadType}",
        ["parties"] = $"{s.ShipperName}|{s.ConsigneeName}|{s.ForwarderName}|{s.BrokerName}",
        ["cargo invoices"] = string.Join(",", s.CargoInvoices.Select(i => $"{i.InvoiceNo}:{i.Amount}:{i.Lines.Count}:{i.CdcMasterListId}")),
        ["containers"] = s.Containers,
        ["HBL"] = $"{s.HblNo}|{s.HblDate}",
        ["booking"] = s.BookingNo,
        ["vessel"] = $"{s.Vessel}|{s.VoyageNo}|{s.FlightNo}",
        ["schedule"] = $"{s.Export?.Etd}|{s.Export?.Atd}|{s.Eta}|{s.Import?.Ata}|{s.Import?.ArriveFty}|{s.Export?.Crd}",
        ["permit / DO / authorize"] = $"{s.Import?.PermitStatus}|{s.Import?.DoDate}|{s.Import?.AuthorizeDate}",
        ["declarations"] = string.Join(",", s.Declarations.Select(d => $"{d.DeclarationNo}:{d.DeclarationDate}")),
        ["invoice / THC"] = $"{s.ThcHblNo}|{s.ThcHblDate}|{s.ThcHblAmount}",
        ["CO"] = $"{s.Export?.CoForm}|{s.Export?.CoNumber}|{s.Export?.CoStatus}",
        ["exception"] = s.IsException.ToString(),
        ["remark"] = s.Notes,
    };

    private static List<string> Changes(Dictionary<string, string?> before, Dictionary<string, string?> after) =>
        before.Where(kv => after[kv.Key] != kv.Value).Select(kv => kv.Key).ToList();
}

using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Features.ShipmentFeature;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// A shipment's cargo invoices, containers and customs declarations (saved with the shipment,
/// see ShipmentService), and each declaration's charge sheet.
///
/// Rules:
///  - Invoice numbers are unique per client: the same invoice can't be cleared on two jobs.
///  - An import invoice line naming a CDC item reduces its balance. A save that would take an
///    item below zero is refused, unless the Operations Manager gives a written reason.
///  - A declaration's billing date is the next working day; its rate (NBC official) and CM are
///    fixed when it is recorded (accounting can change them until something is invoiced).
///  - Charge lines that are on an issued document can't change; void the document first.
/// </summary>
public class CargoService(GSDbContext context)
{
    public static readonly string[] ContainerSizes = ["20GP", "40GP", "40HQ", "45HQ", "20RF", "40RF"];

    /* =================================== Read (declarations & charges) =================================== */

    public async Task<Result<ShipmentCustomsDto>> GetAsync(CustomsViewer viewer, int shipmentId, CancellationToken ct)
    {
        var s = await LoadAsync(shipmentId, tracking: false, ct);
        if (s is null || !CanSee(viewer, s))
            return Result<ShipmentCustomsDto>.Fail($"Shipment {shipmentId} not found.", ErrorType.NotFound);

        var itemIds = s.CargoInvoices.SelectMany(i => i.Lines).Where(l => l.CdcItemId != null).Select(l => l.CdcItemId!.Value).ToList();
        var imported = await CustomsQueries.ImportedAsync(context, itemIds, null, ct);
        var overriders = await NamesAsync(s.CargoInvoices.SelectMany(i => i.Lines).Select(l => l.OverrideById), ct);

        var invoices = s.CargoInvoices.OrderBy(i => i.SortOrder).ThenBy(i => i.Id).Select(i => ToDto(i, imported, overriders)).ToList();
        var containers = s.ContainerList.OrderBy(c => c.Id).Select(ToDto).ToList();
        var declarations = await DeclarationsAsync(viewer, s, ct);
        var hasCdc = await context.CdcItems.AnyAsync(i => i.MasterList.ClientId == s.ClientId && i.MasterList.IsOpen && i.IsActive, ct);
        return Result<ShipmentCustomsDto>.Success(new ShipmentCustomsDto(
            s.Id, s.JobNo, s.Direction, s.ClientId, hasCdc, invoices, containers, declarations,
            CanEditCargo(viewer, s), CanEditCharges(viewer, s), viewer.CanManageAccounting, viewer.CanApprove));
    }

    public static CargoInvoiceDto ToDto(CargoInvoice i, IReadOnlyDictionary<int, decimal> imported, IReadOnlyDictionary<int, string> overriders) => new(
        i.Id, i.InvoiceNo, i.InvoiceDate, i.Description, i.Currency, i.Packages, i.GrossWeightKg, i.NetWeightKg, i.Cbm, i.Amount,
        i.Lines.OrderBy(l => l.LineNo).Select(l => new CargoLineDto(
            l.Id, l.LineNo, l.Description, l.PoNo, l.StyleNo, l.HsCode, l.Material, l.Quantity, l.Unit, l.Ctns, l.Cbm,
            l.NetWeightKg, l.GrossWeightKg, l.UnitPrice, l.Amount,
            l.CdcItemId, l.CdcItem?.DeclareRef, l.CdcItem?.Name,
            l.CdcItem is null ? null : CustomsQueries.Balance(l.CdcItem, imported.GetValueOrDefault(l.CdcItem.Id)).Balance,
            l.OverrideReason, l.OverrideById is int o ? overriders.GetValueOrDefault(o) : null,
            l.HsDescription, l.PackageType, l.CustomsProcedure, l.Remarks)).ToList(),
        // Invoices saved before lists were picked per invoice: the list of their items.
        i.CdcMasterListId ?? i.Lines.Select(l => l.CdcItem?.MasterListId).FirstOrDefault(id => id != null),
        i.CdcMasterList?.CdcNo);

    public static ContainerDto ToDto(ShipmentContainer c) => new(c.Id, c.ContainerNo, c.Size, c.LinerSeal, c.CustomsSeal, c.TruckNo);

    private async Task<List<DeclarationDto>> DeclarationsAsync(CustomsViewer viewer, Shipment s, CancellationToken ct)
    {
        var company = await AccountingRules.CompanyAsync(context, ct);
        var docs = await CustomsQueries.DocumentsForAsync(context, s.Declarations.Select(d => d.Id), ct);
        return s.Declarations.OrderBy(d => d.DeclarationDate).ThenBy(d => d.Id).Select(d =>
        {
            var mine = docs[d.Id].ToList();
            var (totals, toIssue, _) = CustomsQueries.Totals(d, mine, company.VatPercent);
            var locked = mine.Where(x => x.Status == BillingDocStatus.Issued).Select(x => x.Type).ToHashSet();
            var charges = d.Charges.OrderBy(c => c.SortOrder).ThenBy(c => c.Id).Select(c => new ChargeDto(
                c.Id, c.Category, c.Description, c.Quantity, c.Unit, c.UnitPrice, c.Amount, c.Mark,
                AccountingRules.DocumentFor(c.Category) is BillingDocType t && locked.Contains(t))).ToList();
            return new DeclarationDto(
                d.Id, d.DeclarationNo, d.DeclarationDate, d.PortId, d.Port?.Code, d.Port?.Name,
                d.BillingDate, d.ExchangeRate, d.Commission, d.BrokerPaidOn, d.Notes,
                charges, totals, mine.Select(CustomsQueries.Ref).ToList(), toIssue,
                CanEditCharges(viewer, s), mine.Count == 0 && CanEditCargo(viewer, s), null);
        }).ToList();
    }

    /* =================================== Cargo (used by the shipment save) =================================== */

    /// <summary>Checks the invoices and containers as entered; null when they are fine.</summary>
    public static string? ValidateCargo(ShipmentDirection direction, FreightMethod freight, LoadType load,
        List<SaveCargoInvoiceDto> invoices, List<SaveContainerDto> containers)
    {
        if (invoices.Count > 50) return "Up to 50 invoices per shipment.";
        // An import has one commercial invoice, drawing on one CDC master list.
        if (direction == ShipmentDirection.Import && invoices.Count > 1)
            return "An import shipment has one invoice. Put all its items on that invoice.";
        var seen = new HashSet<string>();
        foreach (var inv in invoices)
        {
            var no = inv.InvoiceNo?.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(no)) return "Every invoice needs its number.";
            if (no.Length > 60) return $"Invoice number {no[..20]}… is too long.";
            if (!seen.Add(no)) return $"Invoice {no} is entered twice.";
            if (inv.Packages is < 0 || inv.GrossWeightKg is < 0) return $"Invoice {no}: packages and weight can't be negative.";
            if (inv.Currency is { Length: > 3 }) return $"Invoice {no}: use a 3-letter currency code, e.g. USD.";
            if (inv.Lines.Count > 500) return $"Invoice {no}: up to 500 lines.";
            foreach (var l in inv.Lines)
            {
                if (string.IsNullOrWhiteSpace(l.Description) && l.CdcItemId is null)
                    return $"Invoice {no}: every line needs a description or a CDC item.";
                if (l.Quantity < 0 || l.UnitPrice < 0 || l.Ctns < 0 || l.Cbm < 0 || l.NetWeightKg < 0 || l.GrossWeightKg < 0)
                    return $"Invoice {no}: quantities, weights and prices can't be negative.";
                if (l.CdcItemId is not null && direction == ShipmentDirection.Export)
                    return "CDC master-list items only apply to imports.";
                if (direction == ShipmentDirection.Import && ImportLineMissing(l) is { Count: > 0 } missing)
                    return $"Invoice {no}, item {inv.Lines.IndexOf(l) + 1}: enter its {string.Join(", ", missing)}.";
                if (l.HsDescription is { Length: > 300 } || l.Remarks is { Length: > 500 }
                    || l.PackageType?.Trim() is { Length: > 10 } || l.CustomsProcedure?.Trim() is { Length: > 20 })
                    return $"Invoice {no}: a line's HS description, package type, customs procedure or remarks is too long.";
            }
            if (inv.CdcMasterListId is not null && direction == ShipmentDirection.Export)
                return "CDC master lists only apply to imports.";
            if (inv.CdcMasterListId is null && inv.Lines.Any(l => l.CdcItemId is not null))
                return $"Invoice {no}: choose its CDC master list before picking CDC items.";
        }
        var boxes = new HashSet<string>();
        foreach (var c in containers)
        {
            var no = c.ContainerNo?.Trim().ToUpperInvariant().Replace(" ", "");
            if (string.IsNullOrWhiteSpace(no)) return "Every container needs its number.";
            if (no.Length > 20) return $"Container number {no} is too long.";
            if (!boxes.Add(no)) return $"Container {no} is entered twice.";
            var size = c.Size?.Trim().ToUpperInvariant().Replace("'", "");
            if (!string.IsNullOrEmpty(size) && !ContainerSizes.Contains(size))
                return $"Container {no}: size must be one of {string.Join(", ", ContainerSizes)}.";
        }
        if (containers.Count > 0 && (freight == FreightMethod.Air || load == LoadType.None))
            return "Air freight has no containers.";
        return null;
    }

    /// <summary>The job (other than this one) that already has one of these invoice numbers.</summary>
    public async Task<string?> DuplicateInvoiceAsync(int clientId, int? shipmentId, IEnumerable<string> invoiceNos, CancellationToken ct)
    {
        var numbers = invoiceNos.Select(n => n.Trim().ToUpperInvariant()).ToList();
        var e = await context.CargoInvoices.AsNoTracking()
            .Where(i => i.ClientId == clientId && i.ShipmentId != shipmentId && numbers.Contains(i.InvoiceNo))
            .Select(i => new { i.InvoiceNo, i.Shipment.JobNo, i.Shipment.Status })
            .FirstOrDefaultAsync(ct);
        return e is null ? null
            : $"Invoice {e.InvoiceNo} is already on {e.JobNo}{(e.Status == ShipmentStatus.Cancelled ? " (cancelled)" : "")}. " +
              "Check it isn't the same invoice sent twice; if it really is a new one, give it its own number.";
    }

    /// <summary>Refusal, if any, and the CDC items this save takes over their balance.</summary>
    public async Task<(string? Problem, HashSet<int> Over)> CheckCdcAsync(
        bool canApprove, Shipment s, int clientId, List<SaveCargoInvoiceDto> invoices, CancellationToken ct)
    {
        var over = new HashSet<int>();
        var wanted = invoices.SelectMany(i => i.Lines).Where(l => l.CdcItemId is not null)
            .GroupBy(l => l.CdcItemId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());
        if (wanted.Count == 0) return (null, over);

        var items = await context.CdcItems.AsNoTracking().Include(i => i.MasterList)
            .Where(i => wanted.Keys.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        var current = s.CargoInvoices.SelectMany(i => i.Lines).Where(l => l.CdcItemId != null)
            .GroupBy(l => l.CdcItemId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());

        // Each invoice's master list: the client's, open (a job keeps a list it already uses), and
        // holding every CDC item the invoice's lines take.
        var listIds = invoices.Where(i => i.CdcMasterListId is not null).Select(i => i.CdcMasterListId!.Value).Distinct().ToList();
        var lists = await context.CdcMasterLists.AsNoTracking().Where(l => listIds.Contains(l.Id)).ToDictionaryAsync(l => l.Id, ct);
        var usedLists = s.CargoInvoices.Select(i => i.CdcMasterListId)
            .Concat(s.CargoInvoices.SelectMany(i => i.Lines).Select(l => (int?)l.CdcItem?.MasterListId))
            .Where(id => id != null).Select(id => id!.Value).ToHashSet();
        foreach (var inv in invoices.Where(i => i.CdcMasterListId is not null))
        {
            var no = inv.InvoiceNo.Trim().ToUpperInvariant();
            if (!lists.TryGetValue(inv.CdcMasterListId!.Value, out var list) || list.ClientId != clientId)
                return ($"Invoice {no}: pick one of this client's CDC master lists.", over);
            if (!list.IsOpen && !usedLists.Contains(list.Id))
                return ($"Invoice {no}: CDC master list {list.CdcNo} is closed; pick an open one.", over);
        }
        var others = await CustomsQueries.ImportedAsync(context, wanted.Keys, s.Id == 0 ? null : s.Id, ct);

        foreach (var (id, lines) in wanted)
        {
            if (!items.TryGetValue(id, out var item) || item.MasterList.ClientId != clientId)
                return ("Pick CDC items from this client's master lists.", over);
            var wrong = invoices.FirstOrDefault(i => i.CdcMasterListId != item.MasterListId && i.Lines.Any(l => l.CdcItemId == id));
            if (wrong is not null)
                return ($"Invoice {wrong.InvoiceNo.Trim().ToUpperInvariant()}: {item.DeclareRef} {item.Name} is on CDC master list " +
                        $"{item.MasterList.CdcNo}, not the list chosen for the invoice.", over);
            // A job keeps items it already has, even once the item or its list is closed.
            if (!item.IsActive && !current.ContainsKey(id))
                return ($"CDC item {item.DeclareRef} ({item.MasterList.CdcNo}) is no longer active.", over);
            if (!item.MasterList.IsOpen && !current.ContainsKey(id))
                return ($"CDC master list {item.MasterList.CdcNo} is closed; pick {item.DeclareRef} from an open list.", over);

            var qty = lines.Sum(l => l.Quantity);
            var (_, balance, _, _) = CustomsQueries.Balance(item, others.GetValueOrDefault(id) + qty);
            if (balance >= 0) continue;
            over.Add(id);

            // Over the master list: allowed only with a reason from the Operations Manager. A job
            // already let over keeps its approval as long as it doesn't take more.
            var had = current.GetValueOrDefault(id);
            var keptApproval = had is not null && had.Any(l => l.OverrideReason != null) && qty <= had.Sum(l => l.Quantity);
            var reason = lines.Select(l => Clean(l.OverrideReason)).FirstOrDefault(r => r is not null);
            if (keptApproval && reason is not null) continue;
            var detail = $"{item.MasterList.CdcNo} {item.DeclareRef} {item.Name}: {balance + qty:N3} {item.Unit} left, this shipment takes {qty:N3}.";
            if (!canApprove) return ($"Over the CDC master list — {detail} Ask the Operations Manager to approve it.", over);
            if (reason is null) return ($"Over the CDC master list — {detail} Give a reason to import it anyway.", over);
        }

        // A line's unit is its CDC item's, never typed; one reason covers every line of an item.
        foreach (var inv in invoices)
            for (var i = 0; i < inv.Lines.Count; i++)
            {
                var l = inv.Lines[i];
                if (l.CdcItemId is not int id) continue;
                var reason = Clean(l.OverrideReason) ?? wanted[id].Select(x => Clean(x.OverrideReason)).FirstOrDefault(r => r is not null);
                inv.Lines[i] = l with { Unit = items[id].Unit, OverrideReason = reason };
            }
        return (null, over);
    }

    /// <summary>What an import line must have: CDC item (its unit comes with it), description,
    /// quantity, net and gross weight, unit price and number of packages (numbers above zero).</summary>
    private static List<string> ImportLineMissing(SaveCargoLineDto l)
    {
        var missing = new List<string>();
        if (l.CdcItemId is null) missing.Add("CDC item");
        if (string.IsNullOrWhiteSpace(l.Description)) missing.Add("description");
        if (l.Quantity <= 0) missing.Add("quantity");
        if (l.NetWeightKg <= 0) missing.Add("net weight");
        if (l.GrossWeightKg <= 0) missing.Add("gross weight");
        if (l.UnitPrice <= 0) missing.Add("unit price");
        if (l.Ctns <= 0) missing.Add("number of packages");
        return missing;
    }

    /// <summary>
    /// Replaces the shipment's invoices and containers, and fills its quantity, weight, CBM and
    /// FOB value from them (as the Shipping Plans do).
    /// </summary>
    public void ApplyCargo(Shipment s, List<SaveCargoInvoiceDto> invoices, List<SaveContainerDto> containers, HashSet<int> overItems, int userId)
    {
        var oldOverrides = s.CargoInvoices.SelectMany(i => i.Lines)
            .Where(l => l.CdcItemId != null && l.OverrideReason != null)
            .GroupBy(l => l.CdcItemId!.Value)
            .ToDictionary(g => g.Key, g => (Reason: g.First().OverrideReason!, By: g.First().OverrideById));
        // An unchanged cargo keeps its rows (and ids).
        context.CargoInvoices.RemoveRange(s.CargoInvoices);
        context.ShipmentContainers.RemoveRange(s.ContainerList);
        s.CargoInvoices.Clear();
        s.ContainerList.Clear();

        var order = 0;
        foreach (var inv in invoices)
        {
            var invoice = new CargoInvoice
            {
                ClientId = s.ClientId,
                InvoiceNo = inv.InvoiceNo.Trim().ToUpperInvariant(),
                InvoiceDate = inv.InvoiceDate,
                Description = Clean(inv.Description),
                Currency = Clean(inv.Currency)?.ToUpperInvariant() ?? "USD",
                SortOrder = order++,
                CdcMasterListId = s.Direction == ShipmentDirection.Import ? inv.CdcMasterListId : null,
            };
            var n = 1;
            foreach (var l in inv.Lines)
            {
                var reason = Clean(l.OverrideReason);
                int? by = null;
                if (l.CdcItemId is int item && reason is not null && overItems.Contains(item))
                    by = oldOverrides.TryGetValue(item, out var old) && old.Reason == reason ? old.By ?? userId : userId;
                invoice.Lines.Add(new CargoInvoiceLine
                {
                    LineNo = n++,
                    Description = Clean(l.Description) ?? "",
                    PoNo = Clean(l.PoNo),
                    StyleNo = Clean(l.StyleNo),
                    HsCode = Clean(l.HsCode),
                    Material = Clean(l.Material),
                    Quantity = l.Quantity,
                    Unit = Clean(l.Unit)?.ToUpperInvariant(),
                    Ctns = l.Ctns,
                    Cbm = l.Cbm,
                    NetWeightKg = l.NetWeightKg,
                    GrossWeightKg = l.GrossWeightKg,
                    UnitPrice = l.UnitPrice,
                    Amount = AccountingRules.LineAmount(l.Quantity, l.UnitPrice),
                    CdcItemId = s.Direction == ShipmentDirection.Import ? l.CdcItemId : null,
                    OverrideReason = by is null ? null : reason,
                    OverrideById = by,
                    HsDescription = Clean(l.HsDescription),
                    PackageType = Clean(l.PackageType)?.ToUpperInvariant(),
                    CustomsProcedure = Clean(l.CustomsProcedure),
                    Remarks = Clean(l.Remarks),
                });
            }
            invoice.Amount = invoice.Lines.Sum(x => x.Amount);
            // The invoice's own packages / weight when typed, else its lines'.
            invoice.Packages = inv.Packages ?? (invoice.Lines.Any(x => x.Ctns > 0) ? (int)Math.Round(invoice.Lines.Sum(x => x.Ctns)) : null);
            invoice.GrossWeightKg = inv.GrossWeightKg ?? (invoice.Lines.Any(x => x.GrossWeightKg > 0) ? invoice.Lines.Sum(x => x.GrossWeightKg) : null);
            invoice.NetWeightKg = invoice.Lines.Any(x => x.NetWeightKg > 0) ? invoice.Lines.Sum(x => x.NetWeightKg) : null;
            invoice.Cbm = invoice.Lines.Any(x => x.Cbm > 0) ? invoice.Lines.Sum(x => x.Cbm) : null;
            s.CargoInvoices.Add(invoice);
        }
        foreach (var c in containers)
            s.ContainerList.Add(new ShipmentContainer
            {
                ContainerNo = c.ContainerNo.Trim().ToUpperInvariant().Replace(" ", ""),
                Size = Clean(c.Size)?.ToUpperInvariant().Replace("'", ""),
                LinerSeal = Clean(c.LinerSeal)?.ToUpperInvariant(),
                CustomsSeal = Clean(c.CustomsSeal)?.ToUpperInvariant(),
                TruckNo = s.Freight == FreightMethod.Road ? Clean(c.TruckNo)?.ToUpperInvariant() : null,
            });

        // Quantity (Pkgs / CTNS) and the FOB total follow the invoices; CBM and weight too when
        // the lines carry them.
        var invs = s.CargoInvoices.ToList();
        var lines = invs.SelectMany(i => i.Lines).ToList();
        if (invs.Count > 0)
        {
            var pkgs = invs.Sum(i => (decimal)(i.Packages ?? 0));
            s.Quantity = pkgs > 0 ? pkgs : s.Quantity;
            if (lines.Any(l => l.Cbm > 0)) s.Cbm = lines.Sum(l => l.Cbm);
            var gw = invs.Sum(i => i.GrossWeightKg ?? 0);
            if (gw > 0) s.GrossWeightKg = gw;
            var currencies = invs.Select(i => i.Currency).Distinct().ToList();
            s.InvoiceValue = invs.Sum(i => i.Amount);
            s.Currency = currencies.Count == 1 ? currencies[0] : null;
            s.CargoDescription = Cut(string.Join(", ", lines.Select(l => l.Description).Where(d => d.Length > 0).Distinct().Take(4)), 400);
        }
        s.Containers = CustomsQueries.ContainerSummary(s.ContainerList);
    }

    /// <summary>
    /// A new declaration: invoice date the next working day, the NBC rate of that day, the
    /// client's CM, and a charge sheet started from the client's last declaration.
    /// </summary>
    public async Task<CustomsDeclaration> NewDeclarationAsync(Shipment s, string no, DateOnly date, string? notes, int userId, CancellationToken ct)
    {
        var company = await AccountingRules.CompanyAsync(context, ct);
        var billing = await AccountingRules.NextWorkingDayAsync(date);
        var client = s.Client ?? await context.Clients.FirstAsync(c => c.Id == s.ClientId, ct);
        var d = new CustomsDeclaration
        {
            DeclarationNo = no,
            DeclarationDate = date,
            PortId = s.ClearancePortId,
            Notes = Clean(notes),
            BillingDate = billing,
            ExchangeRate = await AccountingRules.RateOnAsync(context, billing, ct),
            Commission = client.CommissionUsd ?? company.DefaultCommissionUsd,
            CreatedById = userId,
        };
        var last = await context.CustomsDeclarations.AsNoTracking()
            .Where(x => x.Shipment.ClientId == s.ClientId && x.Shipment.Direction == s.Direction && x.ShipmentId != s.Id)
            .OrderByDescending(x => x.DeclarationDate).ThenByDescending(x => x.Id)
            .Select(x => x.Charges.OrderBy(c => c.SortOrder).ToList())
            .FirstOrDefaultAsync(ct);
        if (last is { Count: > 0 })
            foreach (var c in last)
                d.Charges.Add(new DeclarationCharge
                {
                    Category = c.Category, Description = c.Description, Quantity = c.Quantity, Unit = c.Unit,
                    UnitPrice = c.UnitPrice, Amount = c.Amount, Mark = c.Mark, SortOrder = c.SortOrder,
                });
        else
            foreach (var (cat, desc, mark, i) in DefaultCharges(s.Direction, company.VatPercent))
                d.Charges.Add(new DeclarationCharge { Category = cat, Description = desc, Mark = mark, SortOrder = i });
        return d;
    }

    /* =================================== Declaration accounting & charges =================================== */

    /// <summary>Accounting's fields of a declaration: invoice date, rate, CM.</summary>
    public async Task<Result<ShipmentCustomsDto>> UpdateDeclarationAsync(CustomsViewer viewer, int declarationId, SaveDeclarationDto dto, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<ShipmentCustomsDto>.Fail("Only accounting changes these.", ErrorType.Unauthorized);
        var d = await context.CustomsDeclarations.FirstOrDefaultAsync(x => x.Id == declarationId, ct);
        if (d is null) return Result<ShipmentCustomsDto>.Fail("Declaration not found.", ErrorType.NotFound);
        var invoiced = await context.BillingDocuments.AnyAsync(x => x.DeclarationId == d.Id && x.Status == BillingDocStatus.Issued, ct);
        if (dto.Commission is decimal cm)
        {
            if (cm < 0) return Result<ShipmentCustomsDto>.Fail("CM can't be negative.", ErrorType.Validation);
            d.Commission = cm;
        }
        if (!invoiced)
        {
            if (dto.BillingDate is DateOnly bd && bd != d.BillingDate)
            {
                if (bd < d.DeclarationDate) return Result<ShipmentCustomsDto>.Fail("The invoice date can't be before the declaration.", ErrorType.Validation);
                d.BillingDate = bd;
                d.ExchangeRate = await AccountingRules.RateOnAsync(context, bd, ct);
            }
            if (dto.ExchangeRate is decimal r && r != d.ExchangeRate)
            {
                if (r <= 0) return Result<ShipmentCustomsDto>.Fail("Enter the exchange rate.", ErrorType.Validation);
                d.ExchangeRate = r;
            }
        }
        else if (dto.BillingDate is DateOnly b2 && b2 != d.BillingDate || dto.ExchangeRate is decimal r2 && r2 != d.ExchangeRate)
            return Result<ShipmentCustomsDto>.Fail("Its documents are issued with this date and rate. Void them first to change them.", ErrorType.Validation);
        await context.SaveChangesAsync(ct);
        return await GetAsync(viewer, d.ShipmentId, ct);
    }

    public async Task<Result<ShipmentCustomsDto>> SaveChargesAsync(CustomsViewer viewer, int declarationId, SaveChargesDto dto, CancellationToken ct)
    {
        var shipmentId = await context.CustomsDeclarations.Where(x => x.Id == declarationId).Select(x => (int?)x.ShipmentId).FirstOrDefaultAsync(ct);
        if (shipmentId is null) return Result<ShipmentCustomsDto>.Fail("Declaration not found.", ErrorType.NotFound);
        var s = await LoadAsync(shipmentId.Value, tracking: true, ct);
        if (s is null || !CanSee(viewer, s)) return Result<ShipmentCustomsDto>.Fail("Declaration not found.", ErrorType.NotFound);
        if (!CanEditCharges(viewer, s))
            return Result<ShipmentCustomsDto>.Fail("You can't edit these charges.", ErrorType.Unauthorized);
        if (dto.Charges.Count > 100) return Result<ShipmentCustomsDto>.Fail("Up to 100 lines.", ErrorType.Validation);
        foreach (var c in dto.Charges)
        {
            if (string.IsNullOrWhiteSpace(c.Description)) return Result<ShipmentCustomsDto>.Fail("Every line needs a description.", ErrorType.Validation);
            if (c.Quantity < 0 || c.UnitPrice < 0) return Result<ShipmentCustomsDto>.Fail("Quantities and prices can't be negative.", ErrorType.Validation);
        }

        var d = s.Declarations.First(x => x.Id == declarationId);
        var docs = await context.BillingDocuments.AsNoTracking()
            .Where(x => x.DeclarationId == d.Id && x.Status == BillingDocStatus.Issued).ToListAsync(ct);

        // Lines already invoiced must stay exactly as they are.
        foreach (var doc in docs)
        {
            string Key(ChargeCategory cat, string desc, decimal qty, decimal price, string? unit, string? mark) =>
                $"{cat}|{desc.Trim()}|{qty:0.###}|{price:0.####}|{Clean(unit)?.ToUpperInvariant()}|{Clean(mark)}";
            var before = d.Charges.Where(c => AccountingRules.DocumentFor(c.Category) == doc.Type).OrderBy(c => c.SortOrder)
                .Select(c => Key(c.Category, c.Description, c.Quantity, c.UnitPrice, c.Unit, c.Mark));
            var after = dto.Charges.Where(c => AccountingRules.DocumentFor(c.Category) == doc.Type)
                .Select(c => Key(c.Category, c.Description, c.Quantity, c.UnitPrice, c.Unit, c.Mark));
            if (!before.SequenceEqual(after))
                return Result<ShipmentCustomsDto>.Fail(
                    $"{AccountingRules.DocLabel(doc.Type)} {doc.DocNo} is issued with these lines. Void it first to change them.",
                    ErrorType.Validation);
        }

        context.DeclarationCharges.RemoveRange(d.Charges);
        d.Charges.Clear();
        var i = 0;
        foreach (var c in dto.Charges)
            d.Charges.Add(new DeclarationCharge
            {
                Category = c.Category,
                Description = c.Description.Trim(),
                Quantity = c.Quantity,
                Unit = Clean(c.Unit)?.ToUpperInvariant(),
                UnitPrice = c.UnitPrice,
                Amount = AccountingRules.LineAmount(c.Quantity, c.UnitPrice),
                Mark = Clean(c.Mark),
                SortOrder = i++,
            });
        await context.SaveChangesAsync(ct);
        return await GetAsync(viewer, s.Id, ct);
    }

    /* =================================== Helpers =================================== */

    private static IEnumerable<(ChargeCategory, string, string?, int)> DefaultCharges(ShipmentDirection direction, decimal vat)
    {
        var imp = direction == ShipmentDirection.Import;
        yield return (ChargeCategory.Service, imp ? "IMPORT PROCESSING FEE" : "EXPORT PROCESSING FEE", $"VAT {vat:0.##}%", 0);
        yield return (ChargeCategory.Reimbursement, imp ? "THC FEE" : "HBL FEE", "Receipt", 1);
        yield return (ChargeCategory.Reimbursement, "CUSTOMS PROCESSING FEE", "Receipt", 2);
        yield return (ChargeCategory.DebitNote, "TRUCKING FEE", null, 3);
        yield return (ChargeCategory.BrokerFee, "CLEAR FEE", null, 4);
        yield return (ChargeCategory.Thc, imp ? "THC" : "HBL FEE", null, 5);
    }

    private Task<Shipment?> LoadAsync(int id, bool tracking, CancellationToken ct)
    {
        var q = context.Shipments
            .Include(s => s.Client).ThenInclude(c => c.Operators)
            .Include(s => s.CargoInvoices).ThenInclude(i => i.Lines).ThenInclude(l => l.CdcItem)
            .Include(s => s.CargoInvoices).ThenInclude(i => i.CdcMasterList)
            .Include(s => s.ContainerList)
            .Include(s => s.Declarations).ThenInclude(d => d.Charges)
            .Include(s => s.Declarations).ThenInclude(d => d.Port)
            .AsSplitQuery();
        if (!tracking) q = q.AsNoTracking();
        return q.FirstOrDefaultAsync(s => s.Id == id, ct);
    }

    public async Task<Dictionary<int, string>> NamesAsync(IEnumerable<int?> ids, CancellationToken ct)
    {
        var list = ids.Where(i => i is not null).Select(i => i!.Value).Distinct().ToList();
        if (list.Count == 0) return [];
        return await context.Users.AsNoTracking().Where(u => list.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.UserName, ct);
    }

    public static bool CanSee(CustomsViewer viewer, Shipment s) =>
        viewer.SeeAllClients || s.Client.Operators.Any(o => o.UserId == viewer.UserId);

    private static bool IsOperator(CustomsViewer viewer, Shipment s) => s.Client.Operators.Any(o => o.UserId == viewer.UserId);

    private static bool Open(Shipment s) => s.Status != ShipmentStatus.Cancelled;

    private static bool CanEditCargo(CustomsViewer viewer, Shipment s) =>
        Open(s) && (viewer.CanApprove || (viewer.CanUpdateShipment && (viewer.SeeAllClients || IsOperator(viewer, s))));

    /// <summary>Operations, and accounting (late costs come in after the shipment is completed).</summary>
    private static bool CanEditCharges(CustomsViewer viewer, Shipment s) =>
        CanEditCargo(viewer, s) || (viewer.CanManageAccounting && Open(s));

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();
    private static string Cut(string text, int max) => text.Length <= max ? text : text[..(max - 1)] + "…";
}

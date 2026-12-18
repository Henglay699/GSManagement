using ClosedXML.Excel;
using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Features.ShipmentFeature;
using GSManagement.Api.Shared.Models;
using GSManagement.Api.Shared.Utils;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// The monthly ledger, broker (clear fee) payments, client billing, issued documents and
/// official receipts. A declaration belongs to the month of its billing (invoice) date.
///
/// Rules:
///  - Issuing a declaration's documents copies its charge lines: service lines → tax invoice
///    (with VAT), reimbursements → disbursement, debit-note lines → debit note. One live
///    document of each type per declaration.
///  - Issued documents never change. Void (with a reason) keeps the number; it is never reused.
///  - A client's month has two statements: ST-INV (tax invoices incl. VAT + disbursements) and
///    STA-DN (debit notes). A receipt pays one statement, never more than its balance.
/// </summary>
public class AccountingService(GSDbContext context, ILogger<AccountingService> logger)
{
    /* =================================== Ledger =================================== */

    public async Task<Result<LedgerDto>> LedgerAsync(string? month, int? clientId, string? search, CancellationToken ct)
    {
        if (AccountingRules.ParseMonth(month) is not (DateOnly from, DateOnly to)) return Result<LedgerDto>.Fail("Pick a month (YYYY-MM).", ErrorType.Validation);
        var rows = await RowsAsync(from, to, clientId, search, ct);
        return Result<LedgerDto>.Success(new LedgerDto(month!, rows, Totals(rows)));
    }

    public async Task<Result<(byte[] Bytes, string FileName)>> LedgerExcelAsync(string? month, int? clientId, CancellationToken ct)
    {
        var ledger = await LedgerAsync(month, clientId, null, ct);
        if (!ledger.IsSuccess) return Result<(byte[], string)>.Fail(ledger.ErrorMessage!, ledger.ErrorType);
        var data = ledger.Value!;

        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("Monthly");
        string[] head =
        [
            "Broker", "Port No", "Port Code", "Port Name", "Declare No", "Declare Date", "Client", "Job",
            "INV No", "DIS No", "DN No", "Invoice Date", "Rate", "Clear Fee", "THC/HBL", "Other Pay", "CM",
            "INV (Revenue)", "VAT", "DIS", "DN Total", "Net Profit",
        ];
        for (var c = 0; c < head.Length; c++) ws.Cell(1, c + 1).Value = head[c];
        var header = ws.Range(1, 1, 1, head.Length);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E293B");
        header.Style.Font.FontColor = XLColor.White;

        var r = 2;
        foreach (var x in data.Rows)
        {
            object?[] values =
            [
                x.ClearFee == 0 ? "N/A" : x.BrokerPaidOn is null ? "Not yet paid" : "Paid", x.PortNumber, x.PortCode, x.PortName,
                x.DeclarationNo, x.DeclarationDate.ToDateTime(TimeOnly.MinValue), x.ClientName, x.JobNo,
                x.InvNo, x.DisNo, x.DnNo, x.BillingDate.ToDateTime(TimeOnly.MinValue), x.ExchangeRate,
                x.ClearFee, x.Thc, x.OtherPay, x.Commission, x.InvRevenue, x.Vat, x.DisTotal, x.DnTotal, x.NetProfit,
            ];
            for (var c = 0; c < values.Length; c++) ws.Cell(r, c + 1).Value = XLCellValue.FromObject(values[c]);
            if (!x.Invoiced) ws.Range(r, 18, r, 21).Style.Font.Italic = true;
            r++;
        }
        ws.Cell(r, 1).Value = "TOTAL";
        for (var c = 14; c <= 22; c++) ws.Cell(r, c).FormulaA1 = $"SUM({ws.Cell(2, c).Address}:{ws.Cell(Math.Max(2, r - 1), c).Address})";
        ws.Range(r, 1, r, head.Length).Style.Font.Bold = true;
        ws.Range(r, 1, r, head.Length).Style.Border.TopBorder = XLBorderStyleValues.Medium;
        ws.Columns(6, 6).Style.DateFormat.Format = "dd-mmm-yy";
        ws.Columns(12, 12).Style.DateFormat.Format = "dd-mmm-yy";
        ws.Columns(13, 13).Style.NumberFormat.Format = "#,##0";
        ws.Columns(14, 22).Style.NumberFormat.Format = "#,##0.00";
        ws.Columns().AdjustToContents(1, r);
        ws.SheetView.FreezeRows(1);
        if (data.Rows.Any(x => !x.Invoiced))
            ws.Cell(r + 2, 1).Value = "Italic revenue = not invoiced yet (from the charge sheet).";

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return Result<(byte[], string)>.Success((ms.ToArray(), $"Monthly ledger {month}.xlsx"));
    }

    /* =================================== Broker =================================== */

    public async Task<Result<BrokerMonthDto>> BrokerAsync(string? month, CancellationToken ct)
    {
        if (AccountingRules.ParseMonth(month) is not (DateOnly from, DateOnly to)) return Result<BrokerMonthDto>.Fail("Pick a month (YYYY-MM).", ErrorType.Validation);
        var rows = (await RowsAsync(from, to, null, null, ct)).Where(r => r.ClearFee > 0).ToList();
        var owed = rows.Sum(r => r.ClearFee);
        var paid = rows.Where(r => r.BrokerPaidOn is not null).Sum(r => r.ClearFee);
        return Result<BrokerMonthDto>.Success(new BrokerMonthDto(month!, rows, owed, paid, owed - paid));
    }

    /// <summary>Marks the declarations' clear fees paid to the broker (or unpaid, with no date).</summary>
    public async Task<Result<int>> BrokerPayAsync(BrokerPayDto dto, CancellationToken ct)
    {
        if (dto.DeclarationIds.Count == 0) return Result<int>.Fail("Pick the declarations.", ErrorType.Validation);
        if (dto.PaidOn is DateOnly d && d > AppClock.Today) return Result<int>.Fail("The payment date can't be in the future.", ErrorType.Validation);
        var list = await context.CustomsDeclarations.Where(x => dto.DeclarationIds.Contains(x.Id)).ToListAsync(ct);
        foreach (var x in list) x.BrokerPaidOn = dto.PaidOn;
        await context.SaveChangesAsync(ct);
        return Result<int>.Success(list.Count);
    }

    /* =================================== Billing =================================== */

    public async Task<Result<BillingMonthDto>> BillingMonthAsync(string? month, CancellationToken ct)
    {
        if (AccountingRules.ParseMonth(month) is not (DateOnly from, DateOnly to)) return Result<BillingMonthDto>.Fail("Pick a month (YYYY-MM).", ErrorType.Validation);
        var rows = await RowsAsync(from, to, null, null, ct);
        var docs = await context.BillingDocuments.AsNoTracking()
            .Where(d => d.Status == BillingDocStatus.Issued && d.DocDate >= from && d.DocDate <= to)
            .Select(d => new { d.ClientId, d.Type, d.Total })
            .ToListAsync(ct);
        var receipts = await context.OfficialReceipts.AsNoTracking()
            .Where(r => r.Status == BillingDocStatus.Issued && r.PeriodMonth == from)
            .Select(r => new { r.ClientId, r.Amount })
            .ToListAsync(ct);
        var clientIds = rows.Select(r => r.ClientId).Concat(docs.Select(d => d.ClientId)).Concat(receipts.Select(r => r.ClientId)).Distinct().ToList();
        var clients = await context.Clients.AsNoTracking().Where(c => clientIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => new { c.CompanyName, c.Code }, ct);

        var summaries = clientIds.Select(id =>
        {
            var mine = rows.Where(r => r.ClientId == id).ToList();
            var inv = docs.Where(d => d.ClientId == id && d.Type != BillingDocType.DebitNote).Sum(d => d.Total);
            var dn = docs.Where(d => d.ClientId == id && d.Type == BillingDocType.DebitNote).Sum(d => d.Total);
            var paid = receipts.Where(r => r.ClientId == id).Sum(r => r.Amount);
            var toIssue = mine.Count(r => !r.Invoiced);
            var billed = inv + dn;
            var stage = billed == 0 ? "Not invoiced"
                : toIssue > 0 ? "To issue"
                : paid == 0 ? "Awaiting payment"
                : paid < billed ? "Partly paid"
                : "Paid";
            return new ClientBillingSummaryDto(id, clients[id].CompanyName, clients[id].Code, mine.Count, toIssue, inv, dn, paid, billed - paid, stage);
        }).OrderBy(c => c.ClientName).ToList();

        var totalBilled = summaries.Sum(s => s.InvoiceStatement + s.DebitNoteStatement);
        var totalPaid = summaries.Sum(s => s.Paid);
        return Result<BillingMonthDto>.Success(new BillingMonthDto(month!, summaries, totalBilled, totalPaid, totalBilled - totalPaid));
    }

    public async Task<Result<ClientBillingDto>> ClientBillingAsync(CustomsViewer viewer, int clientId, string? month, CancellationToken ct)
    {
        if (AccountingRules.ParseMonth(month) is not (DateOnly from, DateOnly to)) return Result<ClientBillingDto>.Fail("Pick a month (YYYY-MM).", ErrorType.Validation);
        var client = await context.Clients.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clientId, ct);
        if (client is null) return Result<ClientBillingDto>.Fail("Client not found.", ErrorType.NotFound);

        var company = await AccountingRules.CompanyAsync(context, ct);
        var declarations = await context.CustomsDeclarations.AsNoTracking()
            .Where(d => d.Shipment.ClientId == clientId && d.BillingDate >= from && d.BillingDate <= to && d.Shipment.Status != ShipmentStatus.Cancelled)
            .Include(d => d.Charges)
            .Include(d => d.Shipment)
            .OrderBy(d => d.BillingDate).ThenBy(d => d.Id)
            .ToListAsync(ct);
        var docsByDecl = await CustomsQueries.DocumentsForAsync(context, declarations.Select(d => d.Id), ct);
        var decls = declarations.Select(d =>
        {
            var mine = docsByDecl[d.Id].ToList();
            var (totals, toIssue, _) = CustomsQueries.Totals(d, mine, company.VatPercent);
            return new BillingDeclarationDto(d.Id, d.ShipmentId, d.Shipment.JobNo, d.DeclarationNo, d.BillingDate,
                totals.Service, totals.Reimbursement, totals.DebitNote, mine.Select(CustomsQueries.Ref).ToList(), toIssue);
        }).ToList();

        var documents = await Project(Docs.Where(d => d.ClientId == clientId && d.DocDate >= from && d.DocDate <= to)
            .OrderBy(d => d.DocDate).ThenBy(d => d.Id)).ToListAsync(ct);
        var receipts = await Project(Receipts.Where(r => r.ClientId == clientId && r.PeriodMonth == from)).ToListAsync(ct);

        return Result<ClientBillingDto>.Success(new ClientBillingDto(month!, client.Id, client.CompanyName, client.Code, decls,
            documents.Select(ToListItem).ToList(), Statements(documents, receipts), receipts.Select(ToReceiptDto).ToList(),
            viewer.CanManageAccounting));
    }

    public async Task<Result<MonthPackDto>> MonthPackAsync(CustomsViewer viewer, int clientId, string? month, CancellationToken ct)
    {
        var billing = await ClientBillingAsync(viewer, clientId, month, ct);
        if (!billing.IsSuccess) return Result<MonthPackDto>.Fail(billing.ErrorMessage!, billing.ErrorType);
        var ids = billing.Value!.Documents.Where(d => d.Status == BillingDocStatus.Issued).Select(d => d.Id).ToList();
        var docs = new List<DocumentDto>();
        foreach (var id in ids)
            if ((await DocumentAsync(id, ct)).Value is DocumentDto d) docs.Add(d);
        // Shipment by shipment: each one's tax invoice, disbursement and debit note together.
        docs = docs.OrderBy(d => d.DeclarationId is null ? 1 : 0).ThenBy(d => d.JobNo).ThenBy(d => d.DeclarationNo).ThenBy(d => d.Type).ToList();
        var company = await AccountingRules.CompanyAsync(context, ct);
        return Result<MonthPackDto>.Success(new MonthPackDto(month!, SettingsService.ToDto(company), billing.Value, docs));
    }

    /* =================================== Issue / void =================================== */

    /// <summary>Issues the missing documents of one declaration (all billable types, or the ones asked for).</summary>
    public async Task<Result<IssueResultDto>> IssueForDeclarationAsync(CustomsViewer viewer, int declarationId, List<BillingDocType>? types, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<IssueResultDto>.Fail("Only accounting issues documents.", ErrorType.Unauthorized);
        var result = await IssueAsync(viewer, [declarationId], types, ct);
        if (result.IsSuccess && result.Value!.Issued == 0 && result.Value.Skipped.Count > 0)
            return Result<IssueResultDto>.Fail(result.Value.Skipped[0], ErrorType.Validation);
        return result;
    }

    /// <summary>Issues every missing document of a client's month.</summary>
    public async Task<Result<IssueResultDto>> IssueForMonthAsync(CustomsViewer viewer, int clientId, string? month, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<IssueResultDto>.Fail("Only accounting issues documents.", ErrorType.Unauthorized);
        if (AccountingRules.ParseMonth(month) is not (DateOnly from, DateOnly to)) return Result<IssueResultDto>.Fail("Pick a month (YYYY-MM).", ErrorType.Validation);
        var ids = await context.CustomsDeclarations.AsNoTracking()
            .Where(d => d.Shipment.ClientId == clientId && d.BillingDate >= from && d.BillingDate <= to && d.Shipment.Status != ShipmentStatus.Cancelled)
            .Select(d => d.Id).ToListAsync(ct);
        return await IssueAsync(viewer, ids, null, ct);
    }

    private async Task<Result<IssueResultDto>> IssueAsync(CustomsViewer viewer, List<int> declarationIds, List<BillingDocType>? types, CancellationToken ct)
    {
        var company = await AccountingRules.CompanyAsync(context, ct);
        var declarations = await context.CustomsDeclarations
            .Where(d => declarationIds.Contains(d.Id))
            .Include(d => d.Charges)
            .Include(d => d.Shipment).ThenInclude(s => s.Client)
            .Include(d => d.Shipment).ThenInclude(s => s.ContainerList)
            .AsSplitQuery()
            .OrderBy(d => d.BillingDate).ThenBy(d => d.Id)
            .ToListAsync(ct);
        var existing = await CustomsQueries.DocumentsForAsync(context, declarationIds, ct);

        var issued = new List<string>();
        var skipped = new List<string>();
        foreach (var d in declarations)
        {
            if (d.Shipment.Status == ShipmentStatus.Cancelled) { skipped.Add($"{d.DeclarationNo}: the job is cancelled."); continue; }
            var live = existing[d.Id].Where(x => x.Status == BillingDocStatus.Issued).Select(x => x.Type).ToHashSet();
            foreach (var type in new[] { BillingDocType.TaxInvoice, BillingDocType.Disbursement, BillingDocType.DebitNote })
            {
                if (types is { Count: > 0 } && !types.Contains(type)) continue;
                var lines = d.Charges.Where(c => AccountingRules.DocumentFor(c.Category) == type && c.Amount > 0).OrderBy(c => c.SortOrder).ToList();
                if (live.Contains(type)) continue;
                if (lines.Count == 0)
                {
                    if (types is { Count: > 0 }) skipped.Add($"{d.DeclarationNo}: no {AccountingRules.DocLabel(type).ToLowerInvariant()} lines with an amount.");
                    continue;
                }
                var doc = NewDocument(type, d.Shipment.Client, d.BillingDate, d.ExchangeRate,
                    type == BillingDocType.TaxInvoice ? company.VatPercent : 0, viewer.UserId);
                doc.DeclarationId = d.Id;
                doc.ShipmentId = d.ShipmentId;
                doc.Reference = Cut(string.Join(" · ", new[]
                {
                    d.Shipment.JobNo,
                    d.Shipment.HblNo is null ? null : $"HBL {d.Shipment.HblNo}",
                    $"Decl. {d.DeclarationNo}",
                }.Where(x => x is not null)), 300);
                AddLines(doc, lines.Select(c => (c.Description, c.Quantity, c.Unit, c.UnitPrice, c.Mark)));
                doc.DocNo = await AccountingRules.NextDocNoAsync(context, type, doc.DocDate, d.Shipment.Client.Code, ct);
                context.BillingDocuments.Add(doc);
                issued.Add(doc.DocNo);
            }
        }
        if (issued.Count == 0)
            return Result<IssueResultDto>.Success(new IssueResultDto(0, [], skipped.Count > 0 ? skipped : ["Everything is already invoiced."]));

        var saved = await SaveNumberedAsync(ct);
        if (saved is not null) return Result<IssueResultDto>.Fail(saved, ErrorType.Conflict);
        logger.LogInformation("Issued {Docs} by user {User}", string.Join(", ", issued), viewer.UserId);
        return Result<IssueResultDto>.Success(new IssueResultDto(issued.Count, issued, skipped));
    }

    /// <summary>A debit note of no shipment, e.g. a monthly service fee.</summary>
    public async Task<Result<DocumentDto>> OtherDebitNoteAsync(CustomsViewer viewer, SaveOtherDebitNoteDto dto, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<DocumentDto>.Fail("Only accounting issues documents.", ErrorType.Unauthorized);
        var client = await context.Clients.FirstOrDefaultAsync(c => c.Id == dto.ClientId, ct);
        if (client is null) return Result<DocumentDto>.Fail("Client not found.", ErrorType.NotFound);
        if (dto.Lines.Count == 0 || dto.Lines.All(l => AccountingRules.LineAmount(l.Quantity, l.UnitPrice) == 0))
            return Result<DocumentDto>.Fail("Add at least one line with an amount.", ErrorType.Validation);
        if (dto.Lines.Any(l => string.IsNullOrWhiteSpace(l.Description) || l.Quantity < 0 || l.UnitPrice < 0))
            return Result<DocumentDto>.Fail("Every line needs a description, and amounts can't be negative.", ErrorType.Validation);

        var doc = NewDocument(BillingDocType.DebitNote, client, dto.DocDate, await AccountingRules.RateOnAsync(context, dto.DocDate, ct), 0, viewer.UserId);
        doc.Reference = Clean(dto.Reference);
        doc.Notes = Clean(dto.Notes);
        AddLines(doc, dto.Lines.Select(l => (l.Description.Trim(), l.Quantity, Clean(l.Unit), l.UnitPrice, Clean(l.Mark))));
        doc.DocNo = await AccountingRules.NextDocNoAsync(context, doc.Type, doc.DocDate, client.Code, ct);
        context.BillingDocuments.Add(doc);
        var saved = await SaveNumberedAsync(ct);
        if (saved is not null) return Result<DocumentDto>.Fail(saved, ErrorType.Conflict);
        return await DocumentAsync(doc.Id, ct);
    }

    public async Task<Result<DocumentDto>> VoidDocumentAsync(CustomsViewer viewer, int id, string? reason, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<DocumentDto>.Fail("Only accounting voids documents.", ErrorType.Unauthorized);
        if (string.IsNullOrWhiteSpace(reason)) return Result<DocumentDto>.Fail("Say why it is voided.", ErrorType.Validation);
        var doc = await context.BillingDocuments.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (doc is null) return Result<DocumentDto>.Fail("Document not found.", ErrorType.NotFound);
        if (doc.Status == BillingDocStatus.Void) return Result<DocumentDto>.Fail($"{doc.DocNo} is already void.", ErrorType.Validation);

        // A paid statement can't lose a document underneath its receipt.
        var month = AccountingRules.MonthOf(doc.DocDate);
        var kind = AccountingRules.StatementOf(doc.Type);
        var paid = await context.OfficialReceipts.Where(r => r.ClientId == doc.ClientId && r.PeriodMonth == month && r.Kind == kind
                                                            && r.Status == BillingDocStatus.Issued).SumAsync(r => r.Amount, ct);
        var billed = await context.BillingDocuments.Where(d => d.ClientId == doc.ClientId && d.Status == BillingDocStatus.Issued
                                                               && d.DocDate >= month && d.DocDate < month.AddMonths(1)
                                                               && (kind == StatementKind.DebitNote ? d.Type == BillingDocType.DebitNote : d.Type != BillingDocType.DebitNote))
            .SumAsync(d => d.Total, ct);
        if (paid > billed - doc.Total)
            return Result<DocumentDto>.Fail($"The {month:MMMM} statement has receipts of {paid:N2}; voiding {doc.DocNo} would leave it overpaid. Void the receipt first.", ErrorType.Validation);

        doc.Status = BillingDocStatus.Void;
        doc.VoidReason = reason.Trim();
        doc.VoidedAt = DateTime.UtcNow;
        doc.VoidedById = viewer.UserId;
        await context.SaveChangesAsync(ct);
        return await DocumentAsync(id, ct);
    }

    /* =================================== Documents =================================== */

    public async Task<PagedResult<DocumentListItemDto>> DocumentsAsync(DocumentQuery query, CancellationToken ct)
    {
        var pageSize = Math.Clamp(query.PageSize, 1, 200);
        var page = Math.Max(1, query.PageNumber);
        var q = Docs;
        if (query.Type is BillingDocType t) q = q.Where(d => d.Type == t);
        if (query.Status is BillingDocStatus st) q = q.Where(d => d.Status == st);
        if (query.ClientId is int c) q = q.Where(d => d.ClientId == c);
        if (AccountingRules.ParseMonth(query.Month) is (DateOnly from, DateOnly to)) q = q.Where(d => d.DocDate >= from && d.DocDate <= to);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(d => EF.Functions.ILike(d.DocNo, term) || EF.Functions.ILike(d.BillToName, term)
                             || (d.Reference != null && EF.Functions.ILike(d.Reference, term)));
        }
        var total = await q.CountAsync(ct);
        var rows = await Project(q.OrderByDescending(d => d.DocDate).ThenByDescending(d => d.Id).Skip((page - 1) * pageSize).Take(pageSize)).ToListAsync(ct);
        return new PagedResult<DocumentListItemDto>(rows.Select(ToListItem).ToList(), total, page, pageSize);
    }

    public async Task<Result<DocumentDto>> DocumentAsync(int id, CancellationToken ct)
    {
        var d = await context.BillingDocuments.AsNoTracking()
            .Include(x => x.Lines)
            .Include(x => x.Client)
            .Include(x => x.Declaration)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (d is null) return Result<DocumentDto>.Fail("Document not found.", ErrorType.NotFound);
        var s = d.ShipmentId is int sid
            ? await context.Shipments.AsNoTracking().Include(x => x.ClearancePort).FirstOrDefaultAsync(x => x.Id == sid, ct)
            : null;
        var by = d.CreatedById is int u ? await context.Users.Where(x => x.Id == u).Select(x => x.UserName).FirstOrDefaultAsync(ct) : null;
        return Result<DocumentDto>.Success(new DocumentDto(
            d.Id, d.Type, d.DocNo, d.DocDate, d.Status, d.ClientId, d.Client.Code, d.ShipmentId, s?.JobNo, d.DeclarationId,
            d.Declaration?.DeclarationNo, d.BillToName, d.BillToNameKm, d.BillToAddress, d.BillToVatTin, d.Reference, d.Notes,
            d.ExchangeRate, d.VatPercent, d.Subtotal, d.Vat, d.Total, d.VoidReason, d.VoidedAt, by, d.CreatedAt,
            d.Lines.OrderBy(l => l.LineNo).Select(l => new DocumentLineDto(l.LineNo, l.Description, l.Quantity, l.Unit, l.UnitPrice, l.Amount, l.Vatable, l.Mark)).ToList(),
            s is null ? null : new ShipmentPrintFactsDto(s.ShipperName, s.ConsigneeName, s.HblNo, s.BookingNo,
                Join(s.Vessel, s.VoyageNo), s.Containers,
                s.Direction == ShipmentDirection.Import ? s.Import?.OriginCountry : s.Export?.EtdPort ?? "Cambodia",
                s.Direction == ShipmentDirection.Import ? s.ClearancePort?.Name ?? "Cambodia" : s.Export?.DestinationCountry,
                s.Quantity, s.QuantityUnit, s.GrossWeightKg, s.Cbm, s.Export?.Etd, s.Eta)));
    }

    /* =================================== Receipts =================================== */

    public async Task<List<ReceiptDto>> ReceiptsAsync(string? month, int? clientId, CancellationToken ct)
    {
        var q = Receipts;
        if (AccountingRules.ParseMonth(month) is (DateOnly from, _)) q = q.Where(r => r.PeriodMonth == from);
        if (clientId is int c) q = q.Where(r => r.ClientId == c);
        return (await Project(q.OrderByDescending(r => r.ReceiptDate).ThenByDescending(r => r.Id).Take(500)).ToListAsync(ct)).Select(ToReceiptDto).ToList();
    }

    public async Task<Result<ReceiptDto>> ReceiptAsync(int id, CancellationToken ct)
    {
        var r = await Project(Receipts.Where(x => x.Id == id)).FirstOrDefaultAsync(ct);
        return r is null ? Result<ReceiptDto>.Fail("Receipt not found.", ErrorType.NotFound) : Result<ReceiptDto>.Success(ToReceiptDto(r));
    }

    public async Task<Result<ReceiptDto>> RecordReceiptAsync(CustomsViewer viewer, SaveReceiptDto dto, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<ReceiptDto>.Fail("Only accounting records payments.", ErrorType.Unauthorized);
        if (AccountingRules.ParseMonth(dto.Month) is not (DateOnly from, DateOnly to)) return Result<ReceiptDto>.Fail("Pick the statement month.", ErrorType.Validation);
        if (dto.Amount <= 0) return Result<ReceiptDto>.Fail("Enter the amount received.", ErrorType.Validation);
        if (dto.ReceiptDate > AppClock.Today) return Result<ReceiptDto>.Fail("The receipt date can't be in the future.", ErrorType.Validation);
        if (!await context.Clients.AnyAsync(c => c.Id == dto.ClientId, ct)) return Result<ReceiptDto>.Fail("Client not found.", ErrorType.NotFound);

        var docs = await Project(Docs.Where(d => d.ClientId == dto.ClientId && d.DocDate >= from && d.DocDate <= to)).ToListAsync(ct);
        var receipts = await Project(Receipts.Where(r => r.ClientId == dto.ClientId && r.PeriodMonth == from)).ToListAsync(ct);
        var statement = Statements(docs, receipts).First(s => s.Kind == dto.Kind);
        var amount = AccountingRules.Round2(dto.Amount);
        if (statement.Total == 0) return Result<ReceiptDto>.Fail($"Nothing is billed on the {statement.Label} statement this month.", ErrorType.Validation);
        if (amount > statement.Balance)
            return Result<ReceiptDto>.Fail($"Only {statement.Balance:N2} is still due on the {statement.Label} statement.", ErrorType.Validation);

        var receipt = new OfficialReceipt
        {
            ReceiptNo = await AccountingRules.NextReceiptNoAsync(context, dto.ReceiptDate, ct),
            ClientId = dto.ClientId, PeriodMonth = from, Kind = dto.Kind, ReceiptDate = dto.ReceiptDate, Amount = amount,
            Method = dto.Method, PaymentRef = Clean(dto.PaymentRef), Note = Clean(dto.Note), CreatedById = viewer.UserId,
        };
        context.OfficialReceipts.Add(receipt);
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                await context.SaveChangesAsync(ct);
                break;
            }
            catch (DbUpdateException ex) when (attempt < 4 && AccountingRules.IsUniqueViolation(ex))
            {
                receipt.ReceiptNo = await AccountingRules.NextReceiptNoAsync(context, dto.ReceiptDate, ct);
            }
        }
        return await ReceiptAsync(receipt.Id, ct);
    }

    public async Task<Result<ReceiptDto>> VoidReceiptAsync(CustomsViewer viewer, int id, string? reason, CancellationToken ct)
    {
        if (!viewer.CanManageAccounting) return Result<ReceiptDto>.Fail("Only accounting voids receipts.", ErrorType.Unauthorized);
        if (string.IsNullOrWhiteSpace(reason)) return Result<ReceiptDto>.Fail("Say why it is voided.", ErrorType.Validation);
        var r = await context.OfficialReceipts.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null) return Result<ReceiptDto>.Fail("Receipt not found.", ErrorType.NotFound);
        if (r.Status == BillingDocStatus.Void) return Result<ReceiptDto>.Fail($"{r.ReceiptNo} is already void.", ErrorType.Validation);
        r.Status = BillingDocStatus.Void;
        r.VoidReason = reason.Trim();
        r.VoidedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(ct);
        return await ReceiptAsync(id, ct);
    }

    /* =================================== Helpers =================================== */

    /// <summary>Ledger rows: every declaration billed in the period, on jobs that aren't cancelled.</summary>
    private async Task<List<LedgerRowDto>> RowsAsync(DateOnly from, DateOnly to, int? clientId, string? search, CancellationToken ct)
    {
        var q = context.CustomsDeclarations.AsNoTracking()
            .Where(d => d.BillingDate >= from && d.BillingDate <= to && d.Shipment.Status != ShipmentStatus.Cancelled);
        if (clientId is int c) q = q.Where(d => d.Shipment.ClientId == c);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            q = q.Where(d => EF.Functions.ILike(d.DeclarationNo, term) || EF.Functions.ILike(d.Shipment.JobNo, term)
                             || EF.Functions.ILike(d.Shipment.Client.CompanyName, term)
                             || (d.Shipment.HblNo != null && EF.Functions.ILike(d.Shipment.HblNo, term)));
        }
        var list = await q.Include(d => d.Charges).Include(d => d.Port).Include(d => d.Shipment).ThenInclude(s => s.Client)
            .AsSplitQuery()
            .OrderBy(d => d.BillingDate).ThenBy(d => d.DeclarationNo)
            .ToListAsync(ct);
        var docs = await CustomsQueries.DocumentsForAsync(context, list.Select(d => d.Id), ct);
        var company = await AccountingRules.CompanyAsync(context, ct);
        return list.Select(d =>
        {
            var mine = docs[d.Id].Where(x => x.Status == BillingDocStatus.Issued).ToList();
            var (t, _, invoiced) = CustomsQueries.Totals(d, mine, company.VatPercent);
            string? No(BillingDocType type) => mine.FirstOrDefault(x => x.Type == type)?.DocNo;
            return new LedgerRowDto(d.Id, d.ShipmentId, d.Shipment.JobNo, d.Shipment.Direction, d.DeclarationNo, d.DeclarationDate, d.BillingDate,
                d.Shipment.ClientId, d.Shipment.Client.CompanyName, d.Shipment.Client.Code, d.Port?.Code, d.Port?.Number, d.Port?.Name,
                d.Shipment.HblNo, d.Shipment.Containers,
                No(BillingDocType.TaxInvoice), No(BillingDocType.Disbursement), No(BillingDocType.DebitNote), d.ExchangeRate,
                t.ClearFee, t.Thc, t.OtherCost, t.Commission, t.Service, t.Vat, t.Reimbursement, t.DebitNote, t.NetProfit,
                invoiced, d.BrokerPaidOn);
        }).ToList();
    }

    private static LedgerTotalsDto Totals(List<LedgerRowDto> rows) => new(
        rows.Count, rows.Sum(r => r.ClearFee), rows.Sum(r => r.Thc), rows.Sum(r => r.OtherPay), rows.Sum(r => r.Commission),
        rows.Sum(r => r.InvRevenue), rows.Sum(r => r.Vat), rows.Sum(r => r.DisTotal), rows.Sum(r => r.DnTotal), rows.Sum(r => r.NetProfit),
        rows.Count(r => !r.Invoiced), rows.Where(r => r.BrokerPaidOn is null).Sum(r => r.ClearFee));

    private static List<StatementDto> Statements(List<DocRow> docs, List<ReceiptRow> receipts)
    {
        var live = docs.Where(d => d.Status == BillingDocStatus.Issued).ToList();
        var paid = receipts.Where(r => r.Status == BillingDocStatus.Issued).ToList();
        StatementDto Make(StatementKind kind, string label)
        {
            var total = live.Where(d => AccountingRules.StatementOf(d.Type) == kind).Sum(d => d.Total);
            var got = paid.Where(r => r.Kind == kind).Sum(r => r.Amount);
            return new StatementDto(kind, label, total, got, total - got);
        }
        return [Make(StatementKind.Invoice, "ST-INV · Invoices & disbursements"), Make(StatementKind.DebitNote, "STA-DN · Debit notes")];
    }

    private BillingDocument NewDocument(BillingDocType type, Client client, DateOnly date, decimal rate, decimal vatPercent, int userId) => new()
    {
        Type = type,
        DocNo = "",
        Year = date.Year,
        DocDate = date,
        ClientId = client.Id,
        ExchangeRate = rate,
        VatPercent = vatPercent,
        BillToName = client.CompanyName,
        BillToNameKm = client.CompanyNameKm,
        BillToAddress = client.Address,
        BillToVatTin = string.IsNullOrWhiteSpace(client.Vat) ? null : client.Vat,
        CreatedById = userId,
    };

    private static void AddLines(BillingDocument doc, IEnumerable<(string Description, decimal Qty, string? Unit, decimal Price, string? Mark)> lines)
    {
        var n = 1;
        foreach (var l in lines)
        {
            var amount = AccountingRules.LineAmount(l.Qty, l.Price);
            if (amount == 0) continue;
            doc.Lines.Add(new BillingDocumentLine
            {
                LineNo = n++, Description = l.Description, Quantity = l.Qty, Unit = l.Unit, UnitPrice = l.Price, Amount = amount,
                Vatable = doc.Type == BillingDocType.TaxInvoice, Mark = l.Mark,
            });
        }
        doc.Subtotal = doc.Lines.Sum(l => l.Amount);
        doc.Vat = doc.Type == BillingDocType.TaxInvoice ? doc.Lines.Sum(l => AccountingRules.VatOf(l.Amount, doc.VatPercent)) : 0;
        doc.Total = doc.Subtotal + doc.Vat;
    }

    /// <summary>Saves new documents; when two people number at once, renumbers and retries.</summary>
    private async Task<string?> SaveNumberedAsync(CancellationToken ct)
    {
        for (var attempt = 0; ; attempt++)
        {
            try
            {
                await context.SaveChangesAsync(ct);
                return null;
            }
            catch (DbUpdateException ex) when (attempt < 4 && AccountingRules.IsUniqueViolation(ex))
            {
                var added = context.ChangeTracker.Entries<BillingDocument>().Where(e => e.State == EntityState.Added).Select(e => e.Entity).ToList();
                if (added.Count == 0) return "Someone issued the same documents just now. Refresh to see them.";
                foreach (var d in added) d.DocNo = "";
                foreach (var d in added)
                {
                    var code = await context.Clients.Where(c => c.Id == d.ClientId).Select(c => c.Code).FirstOrDefaultAsync(ct);
                    d.DocNo = await AccountingRules.NextDocNoAsync(context, d.Type, d.DocDate, code, ct);
                }
            }
            catch (DbUpdateException ex) when (AccountingRules.IsUniqueViolation(ex))
            {
                logger.LogWarning(ex, "Could not number documents");
                return "Someone issued the same documents just now. Refresh to see them.";
            }
        }
    }

    private record DocRow(int Id, BillingDocType Type, string DocNo, DateOnly DocDate, BillingDocStatus Status, int ClientId, string ClientName,
        int? ShipmentId, string? JobNo, string? DeclarationNo, string? Reference, decimal Subtotal, decimal Vat, decimal Total, string BillToName);

    private IQueryable<BillingDocument> Docs => context.BillingDocuments.AsNoTracking();

    private IQueryable<DocRow> Project(IQueryable<BillingDocument> q) =>
        q.Select(d => new DocRow(
            d.Id, d.Type, d.DocNo, d.DocDate, d.Status, d.ClientId, d.Client.CompanyName, d.ShipmentId,
            context.Shipments.Where(s => s.Id == d.ShipmentId).Select(s => s.JobNo).FirstOrDefault(),
            d.Declaration != null ? d.Declaration.DeclarationNo : null, d.Reference, d.Subtotal, d.Vat, d.Total, d.BillToName));

    private static DocumentListItemDto ToListItem(DocRow d) => new(
        d.Id, d.Type, d.DocNo, d.DocDate, d.Status, d.ClientId, d.ClientName, d.ShipmentId, d.JobNo, d.DeclarationNo, d.Reference,
        d.Subtotal, d.Vat, d.Total);

    private record ReceiptRow(int Id, string ReceiptNo, int ClientId, string ClientName, DateOnly PeriodMonth, StatementKind Kind,
        DateOnly ReceiptDate, decimal Amount, PaymentMethod Method, string? PaymentRef, string? Note, BillingDocStatus Status, string? VoidReason);

    private IQueryable<OfficialReceipt> Receipts => context.OfficialReceipts.AsNoTracking();

    private IQueryable<ReceiptRow> Project(IQueryable<OfficialReceipt> q) =>
        q.Select(r => new ReceiptRow(
            r.Id, r.ReceiptNo, r.ClientId, r.Client.CompanyName, r.PeriodMonth, r.Kind, r.ReceiptDate, r.Amount, r.Method,
            r.PaymentRef, r.Note, r.Status, r.VoidReason));

    private static ReceiptDto ToReceiptDto(ReceiptRow r) => new(
        r.Id, r.ReceiptNo, r.ClientId, r.ClientName, r.PeriodMonth.ToString("yyyy-MM"), r.Kind, r.ReceiptDate, r.Amount,
        AccountingRules.UsdInWords(r.Amount), r.Method, r.PaymentRef, r.Note, r.Status, r.VoidReason);

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();
    private static string? Join(params string?[] parts) =>
        parts.Any(p => !string.IsNullOrWhiteSpace(p)) ? string.Join(" / ", parts.Where(p => !string.IsNullOrWhiteSpace(p))) : null;
    private static string Cut(string text, int max) => text.Length <= max ? text : text[..(max - 1)] + "…";
}

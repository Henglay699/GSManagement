using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Features.ShipmentFeature;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Queries shared by the shipment, CDC, ledger and billing pages.</summary>
public static class CustomsQueries
{
    /// <summary>
    /// Quantity of each master-list item imported through this system: the import invoice lines
    /// of every job that isn't cancelled (optionally leaving one job out).
    /// </summary>
    public static async Task<Dictionary<int, decimal>> ImportedAsync(
        GSDbContext context, IEnumerable<int>? itemIds, int? excludeShipmentId, CancellationToken ct)
    {
        var q = context.CargoInvoiceLines.AsNoTracking()
            .Where(l => l.CdcItemId != null
                        && l.CargoInvoice.Shipment.Status != ShipmentStatus.Cancelled
                        && l.CargoInvoice.Shipment.Direction == ShipmentDirection.Import);
        if (itemIds is not null)
        {
            var ids = itemIds.Distinct().ToList();
            q = q.Where(l => ids.Contains(l.CdcItemId!.Value));
        }
        if (excludeShipmentId is int ex) q = q.Where(l => l.CargoInvoice.ShipmentId != ex);
        return await q.GroupBy(l => l.CdcItemId!.Value)
            .Select(g => new { g.Key, Qty = g.Sum(l => l.Quantity) })
            .ToDictionaryAsync(x => x.Key, x => x.Qty, ct);
    }

    /// <summary>Balance and condition of an item: CHECK once less than half is left.</summary>
    public static (decimal Imported, decimal Balance, decimal Percent, string Condition) Balance(CdcItem item, decimal importedHere)
    {
        var imported = item.OpeningImportedQty + importedHere;
        var balance = item.ApprovedQty - imported;
        var pct = item.ApprovedQty == 0 ? 0 : Math.Round(balance / item.ApprovedQty * 100m, 1);
        var condition = balance < 0 ? "OVER" : item.ApprovedQty == 0 || pct < 50 ? "CHECK" : "OK";
        return (imported, balance, pct, condition);
    }

    /// <summary>Issued (live) documents of the declarations, by declaration.</summary>
    public static async Task<ILookup<int, BillingDocument>> DocumentsForAsync(GSDbContext context, IEnumerable<int> declarationIds, CancellationToken ct)
    {
        var ids = declarationIds.Distinct().ToList();
        var docs = await context.BillingDocuments.AsNoTracking()
            .Where(d => d.DeclarationId != null && ids.Contains(d.DeclarationId.Value))
            .OrderBy(d => d.Id)
            .ToListAsync(ct);
        return docs.ToLookup(d => d.DeclarationId!.Value);
    }

    /// <summary>
    /// A declaration's figures. Revenue comes from the issued documents where there are any,
    /// else from the charge sheet (an estimate until it is invoiced).
    /// </summary>
    public static (DeclarationTotalsDto Totals, List<BillingDocType> ToIssue, bool Invoiced) Totals(
        CustomsDeclaration d, IEnumerable<BillingDocument> docs, decimal vatPercent)
    {
        var issued = docs.Where(x => x.Status == BillingDocStatus.Issued).ToDictionary(x => x.Type);
        decimal Sum(ChargeCategory c) => d.Charges.Where(x => x.Category == c).Sum(x => x.Amount);

        var serviceSheet = Sum(ChargeCategory.Service);
        var service = issued.TryGetValue(BillingDocType.TaxInvoice, out var inv) ? inv.Subtotal : serviceSheet;
        var vat = inv?.Vat ?? d.Charges.Where(x => x.Category == ChargeCategory.Service)
            .Sum(x => AccountingRules.VatOf(x.Amount, vatPercent));
        var reimb = issued.TryGetValue(BillingDocType.Disbursement, out var dis) ? dis.Total : Sum(ChargeCategory.Reimbursement);
        var dn = issued.TryGetValue(BillingDocType.DebitNote, out var dnDoc) ? dnDoc.Total : Sum(ChargeCategory.DebitNote);
        var clear = Sum(ChargeCategory.BrokerFee);
        var thc = Sum(ChargeCategory.Thc);
        var other = Sum(ChargeCategory.OtherCost);
        var profit = service + reimb + dn - (clear + thc + d.Commission + other);

        var toIssue = new List<BillingDocType>();
        foreach (var type in new[] { BillingDocType.TaxInvoice, BillingDocType.Disbursement, BillingDocType.DebitNote })
        {
            var hasLines = d.Charges.Any(x => AccountingRules.DocumentFor(x.Category) == type && x.Amount > 0);
            if (hasLines && !issued.ContainsKey(type)) toIssue.Add(type);
        }
        var anyBillable = d.Charges.Any(x => AccountingRules.IsBillable(x.Category) && x.Amount > 0);
        return (new DeclarationTotalsDto(service, vat, reimb, dn, clear, thc, other, d.Commission, profit),
            toIssue, anyBillable && toIssue.Count == 0);
    }

    public static DocRefDto Ref(BillingDocument d) => new(d.Id, d.Type, d.DocNo, d.DocDate, d.Status, d.Total);

    /// <summary>"OOCU7012318, TGHU1234567 · 2×40HQ" from a job's containers.</summary>
    public static string? ContainerSummary(IEnumerable<ShipmentContainer> containers)
    {
        var list = containers.ToList();
        if (list.Count == 0) return null;
        var sizes = list.Where(c => !string.IsNullOrWhiteSpace(c.Size))
            .GroupBy(c => c.Size!)
            .Select(g => $"{g.Count()}×{g.Key}");
        var text = string.Join(", ", list.Select(c => c.ContainerNo));
        var sizeText = string.Join(" + ", sizes);
        if (sizeText.Length > 0) text += " · " + sizeText;
        return text.Length <= 300 ? text : text[..299] + "…";
    }
}

using ClosedXML.Excel;
using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Features.ShipmentFeature;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// Each client's QIP / CDC master list: what it may import duty-free, how much is used and
/// what is left. Operators see the lists of their own clients; UpdateClient edits them.
/// </summary>
public class CdcService(GSDbContext context)
{
    public async Task<Result<CdcListDto>> ListAsync(CustomsViewer viewer, int clientId, CancellationToken ct)
    {
        var client = await ClientAsync(viewer, clientId, ct);
        if (client is null) return Result<CdcListDto>.Fail("Client not found.", ErrorType.NotFound);

        var items = await context.CdcItems.AsNoTracking()
            .Where(i => i.ClientId == clientId)
            .OrderBy(i => i.Category).ThenBy(i => i.LineNo).ThenBy(i => i.DeclareRef)
            .ToListAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, items.Select(i => i.Id), null, ct);
        var usage = await context.CargoInvoiceLines.AsNoTracking()
            .Where(l => l.CdcItem != null && l.CdcItem.ClientId == clientId)
            .GroupBy(l => l.CdcItemId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        var dtos = items.Select(i => ToDto(i, imported.GetValueOrDefault(i.Id), usage.GetValueOrDefault(i.Id))).ToList();
        return Result<CdcListDto>.Success(new CdcListDto(client.Id, client.CompanyName, client.CdcNo, client.CdcValidUntil,
            viewer.CanUpdateClient, dtos,
            dtos.Count(d => d.IsActive && d.Condition == "CHECK"), dtos.Count(d => d.Condition == "OVER")));
    }

    public async Task<Result<CdcItemDetailDto>> GetAsync(CustomsViewer viewer, int id, CancellationToken ct)
    {
        var item = await context.CdcItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == id, ct);
        if (item is null || await ClientAsync(viewer, item.ClientId, ct) is null)
            return Result<CdcItemDetailDto>.Fail("Item not found.", ErrorType.NotFound);
        var usage = await context.CargoInvoiceLines.AsNoTracking()
            .Where(l => l.CdcItemId == id)
            .OrderByDescending(l => l.CargoInvoice.InvoiceDate).ThenByDescending(l => l.Id)
            .Select(l => new CdcUsageDto(l.CargoInvoice.ShipmentId, l.CargoInvoice.Shipment.JobNo, l.CargoInvoice.InvoiceNo,
                l.CargoInvoice.InvoiceDate, l.Quantity, l.OverrideReason, l.CargoInvoice.Shipment.Status == ShipmentStatus.Cancelled))
            .ToListAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, [id], null, ct);
        return Result<CdcItemDetailDto>.Success(new CdcItemDetailDto(ToDto(item, imported.GetValueOrDefault(id), usage.Count), usage));
    }

    /// <summary>Active items of a client with their balance, for the invoice-line picker.</summary>
    public async Task<Result<List<CdcOptionDto>>> OptionsAsync(CustomsViewer viewer, int clientId, CancellationToken ct)
    {
        if (await ClientAsync(viewer, clientId, ct) is null) return Result<List<CdcOptionDto>>.Fail("Client not found.", ErrorType.NotFound);
        var items = await context.CdcItems.AsNoTracking()
            .Where(i => i.ClientId == clientId && i.IsActive)
            .OrderBy(i => i.Category).ThenBy(i => i.LineNo)
            .ToListAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, items.Select(i => i.Id), null, ct);
        return Result<List<CdcOptionDto>>.Success(items.Select(i => new CdcOptionDto(i.Id, i.DeclareRef, i.Name, i.Unit, i.Category,
            CustomsQueries.Balance(i, imported.GetValueOrDefault(i.Id)).Balance)).ToList());
    }

    public async Task<Result<CdcItemDto>> SaveAsync(CustomsViewer viewer, int clientId, int? id, SaveCdcItemDto dto, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<CdcItemDto>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        if (await ClientAsync(viewer, clientId, ct) is null) return Result<CdcItemDto>.Fail("Client not found.", ErrorType.NotFound);
        var problem = Validate(dto);
        if (problem is not null) return Result<CdcItemDto>.Fail(problem, ErrorType.Validation);

        var reference = dto.DeclareRef.Trim().ToUpperInvariant();
        if (await context.CdcItems.AnyAsync(i => i.ClientId == clientId && i.DeclareRef == reference && i.Id != id, ct))
            return Result<CdcItemDto>.Fail($"{reference} is already on this master list.", ErrorType.Conflict);

        CdcItem? item;
        if (id is int itemId)
        {
            item = await context.CdcItems.FirstOrDefaultAsync(i => i.Id == itemId && i.ClientId == clientId, ct);
            if (item is null) return Result<CdcItemDto>.Fail("Item not found.", ErrorType.NotFound);
        }
        else
        {
            item = new CdcItem { ClientId = clientId, DeclareRef = reference, Name = dto.Name.Trim(), Unit = dto.Unit.Trim() };
            context.CdcItems.Add(item);
        }
        Apply(item, dto);
        await context.SaveChangesAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, [item.Id], null, ct);
        var uses = await context.CargoInvoiceLines.CountAsync(l => l.CdcItemId == item.Id, ct);
        return Result<CdcItemDto>.Success(ToDto(item, imported.GetValueOrDefault(item.Id), uses));
    }

    /// <summary>An item already used on an invoice is kept (deactivate it instead).</summary>
    public async Task<Result<bool>> DeleteAsync(CustomsViewer viewer, int id, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<bool>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        var item = await context.CdcItems.FirstOrDefaultAsync(i => i.Id == id, ct);
        if (item is null || await ClientAsync(viewer, item.ClientId, ct) is null) return Result<bool>.Fail("Item not found.", ErrorType.NotFound);
        if (await context.CargoInvoiceLines.AnyAsync(l => l.CdcItemId == id, ct))
            return Result<bool>.Fail($"{item.DeclareRef} is used on invoices. Set it to inactive instead.", ErrorType.Validation);
        context.CdcItems.Remove(item);
        await context.SaveChangesAsync(ct);
        return Result<bool>.Success(true);
    }

    /* =================================== Excel =================================== */

    /// <summary>
    /// Reads a master list in its usual layout: category heading rows ("I. MACHINERIES &amp;
    /// EQUIPMENTS", "II. RAW MATERIALS", "III. ACCESSORIES") followed by item rows A..O =
    /// No, Name, New/Used, Unit, Qty, Unit price, Total, Remarks, Imported qty, Imported value,
    /// Imported N.W, Balance, &lt;50%, Condition, Declare. Items are matched on Declare.
    /// </summary>
    public async Task<Result<CdcImportResultDto>> ImportAsync(
        CustomsViewer viewer, int clientId, Stream file, bool dryRun, bool updateOpening, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<CdcImportResultDto>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        if (await ClientAsync(viewer, clientId, ct) is null) return Result<CdcImportResultDto>.Fail("Client not found.", ErrorType.NotFound);

        List<(int Row, SaveCdcItemDto Item)> rows;
        var problems = new List<string>();
        try
        {
            rows = ReadSheet(file, problems);
        }
        catch (Exception)
        {
            return Result<CdcImportResultDto>.Fail("That file can't be read as an Excel workbook (.xlsx).", ErrorType.Validation);
        }
        if (rows.Count == 0)
            return Result<CdcImportResultDto>.Fail("No items found. Use the master-list layout: category headings, then rows with No, Name … Declare (column O).", ErrorType.Validation);

        var existing = await context.CdcItems.Where(i => i.ClientId == clientId).ToDictionaryAsync(i => i.DeclareRef, ct);
        var result = new List<CdcImportRowDto>();
        int added = 0, updated = 0, same = 0;
        var seen = new HashSet<string>();
        foreach (var (row, dto) in rows)
        {
            var reference = dto.DeclareRef.Trim().ToUpperInvariant();
            if (!seen.Add(reference)) { problems.Add($"Row {row}: {reference} appears twice; the first one is kept."); continue; }
            var problem = Validate(dto);
            if (problem is not null) { problems.Add($"Row {row}: {problem}"); continue; }

            string action;
            if (existing.TryGetValue(reference, out var item))
            {
                var opening = updateOpening ? dto.OpeningImportedQty : item.OpeningImportedQty;
                var changed = item.Name != dto.Name.Trim() || item.Unit != dto.Unit.Trim().ToUpperInvariant() || item.ApprovedQty != dto.ApprovedQty
                              || item.UnitPrice != dto.UnitPrice || item.Category != dto.Category || item.LineNo != dto.LineNo
                              || item.OpeningImportedQty != opening || (item.Remarks ?? "") != (dto.Remarks?.Trim() ?? "");
                action = changed ? "Update" : "Unchanged";
                if (changed) { updated++; if (!dryRun) Apply(item, dto with { OpeningImportedQty = opening, IsActive = item.IsActive }); }
                else same++;
            }
            else
            {
                action = "Add";
                added++;
                if (!dryRun)
                {
                    var created = new CdcItem { ClientId = clientId, DeclareRef = reference, Name = dto.Name.Trim(), Unit = dto.Unit.Trim() };
                    Apply(created, dto);
                    context.CdcItems.Add(created);
                }
            }
            result.Add(new CdcImportRowDto(row, reference, dto.Name.Trim(), dto.Category, dto.Unit.Trim().ToUpperInvariant(),
                dto.ApprovedQty, dto.OpeningImportedQty, action));
        }
        if (!dryRun) await context.SaveChangesAsync(ct);
        return Result<CdcImportResultDto>.Success(new CdcImportResultDto(dryRun, added, updated, same, result, problems));
    }

    public async Task<Result<(byte[] Bytes, string FileName)>> ExportAsync(CustomsViewer viewer, int clientId, CancellationToken ct)
    {
        var list = await ListAsync(viewer, clientId, ct);
        if (!list.IsSuccess) return Result<(byte[], string)>.Fail(list.ErrorMessage!, list.ErrorType);
        var data = list.Value!;

        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("CDC Master List");
        string[] head = ["No", "Name", "New/Used", "Unit", "Qty", "Unit price", "Total", "Remarks", "Imported qty", "Imported value",
            "Imported N.W", "Balance", "<50%", "Condition", "Declare"];
        ws.Cell(1, 1).Value = $"{data.ClientName} — CDC master list{(data.CdcNo is null ? "" : $" {data.CdcNo}")}";
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 13;
        for (var c = 0; c < head.Length; c++) ws.Cell(3, c + 1).Value = head[c];
        var header = ws.Range(3, 1, 3, head.Length);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E293B");
        header.Style.Font.FontColor = XLColor.White;

        var r = 4;
        string[] roman = ["I", "II", "III"];
        foreach (var group in data.Items.GroupBy(i => i.Category).OrderBy(g => g.Key))
        {
            ws.Cell(r, 1).Value = $"{roman[(int)group.Key]}. {CategoryHeading(group.Key)}";
            ws.Range(r, 1, r, head.Length).Style.Font.Bold = true;
            ws.Range(r, 1, r, head.Length).Style.Fill.BackgroundColor = XLColor.FromHtml("#E2E8F0");
            r++;
            foreach (var i in group)
            {
                ws.Cell(r, 1).Value = i.LineNo;
                ws.Cell(r, 2).Value = i.Name;
                ws.Cell(r, 3).Value = i.NewOrUsed;
                ws.Cell(r, 4).Value = i.Unit;
                ws.Cell(r, 5).Value = i.ApprovedQty;
                ws.Cell(r, 6).Value = i.UnitPrice;
                ws.Cell(r, 7).FormulaA1 = $"E{r}*F{r}";
                ws.Cell(r, 8).Value = i.Remarks;
                ws.Cell(r, 9).Value = i.ImportedQty;
                ws.Cell(r, 10).FormulaA1 = $"I{r}*F{r}";
                ws.Cell(r, 12).FormulaA1 = $"E{r}-I{r}";
                ws.Cell(r, 13).Value = i.BalancePercent / 100m;
                ws.Cell(r, 13).Style.NumberFormat.Format = "0.0%";
                ws.Cell(r, 14).Value = i.Condition;
                ws.Cell(r, 15).Value = i.DeclareRef;
                if (i.Condition != "OK") ws.Cell(r, 14).Style.Font.FontColor = XLColor.FromHtml(i.Condition == "OVER" ? "#BE123C" : "#B45309");
                r++;
            }
        }
        ws.Columns(5, 12).Style.NumberFormat.Format = "#,##0.###";
        ws.Column(6).Style.NumberFormat.Format = "#,##0.0000";
        ws.Column(2).Width = 48;
        ws.Columns(3, 15).AdjustToContents(3, r);
        ws.SheetView.FreezeRows(3);

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        var safe = string.Concat((data.ClientName).Where(ch => char.IsLetterOrDigit(ch) || ch == ' ')).Trim();
        return Result<(byte[], string)>.Success((ms.ToArray(), $"{safe} CDC MASTER LIST.xlsx"));
    }

    private static List<(int Row, SaveCdcItemDto Item)> ReadSheet(Stream file, List<string> problems)
    {
        using var wb = new XLWorkbook(file);
        var ws = wb.Worksheets.First();
        var rows = new List<(int, SaveCdcItemDto)>();
        CdcCategory? category = null;
        foreach (var row in ws.RowsUsed())
        {
            string Text(int c) => row.Cell(c).GetFormattedString().Trim();
            decimal Num(int c)
            {
                var cell = row.Cell(c);
                if (cell.TryGetValue<decimal>(out var v)) return v;
                var digits = new string(cell.GetFormattedString().Where(ch => char.IsDigit(ch) || ch is '.' or '-').ToArray());
                return decimal.TryParse(digits, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var d) ? d : 0;
            }

            var a = Text(1);
            var name = Text(2);
            if (a.Length > 0 && name.Length == 0 && !int.TryParse(a, out _))
            {
                category = FromHeading(a) ?? category;
                continue;
            }
            var reference = Text(15);
            if (!int.TryParse(a, out var lineNo) || name.Length == 0 || reference.Length == 0) continue;
            if (category is null) { problems.Add($"Row {row.RowNumber()}: no category heading above it; skipped."); continue; }
            rows.Add((row.RowNumber(), new SaveCdcItemDto(
                lineNo, reference, category.Value, System.Text.RegularExpressions.Regex.Replace(name, @"\s+", " "),
                Text(3) is { Length: > 0 } nu ? nu : null, Text(4) is { Length: > 0 } u ? u : "PCS",
                Num(5), Num(6), Text(8) is { Length: > 0 } rem ? rem : null, Num(9))));
        }
        return rows;
    }

    private static CdcCategory? FromHeading(string heading)
    {
        var h = heading.ToUpperInvariant();
        if (h.Contains("MACHIN")) return CdcCategory.Machinery;
        if (h.Contains("RAW")) return CdcCategory.RawMaterial;
        if (h.Contains("ACCESS")) return CdcCategory.Accessory;
        return null;
    }

    private static string CategoryHeading(CdcCategory c) => c switch
    {
        CdcCategory.Machinery => "MACHINERIES & EQUIPMENTS",
        CdcCategory.RawMaterial => "RAW MATERIALS",
        _ => "ACCESSORIES",
    };

    /* =================================== Helpers =================================== */

    private async Task<Client?> ClientAsync(CustomsViewer viewer, int clientId, CancellationToken ct) =>
        await context.Clients.AsNoTracking()
            .Where(c => c.Id == clientId && (viewer.SeeAllClients || c.Operators.Any(o => o.UserId == viewer.UserId)))
            .FirstOrDefaultAsync(ct);

    private static string? Validate(SaveCdcItemDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.DeclareRef)) return "Enter the Declare reference (e.g. I-1).";
        if (dto.DeclareRef.Trim().Length > 30) return "The Declare reference is too long.";
        if (string.IsNullOrWhiteSpace(dto.Name)) return "Enter the item name.";
        if (string.IsNullOrWhiteSpace(dto.Unit)) return "Enter the unit (PCS, MTR, SET…).";
        if (dto.ApprovedQty < 0 || dto.OpeningImportedQty < 0 || dto.UnitPrice < 0) return "Quantities and prices can't be negative.";
        return null;
    }

    private static void Apply(CdcItem item, SaveCdcItemDto dto)
    {
        item.LineNo = dto.LineNo;
        item.DeclareRef = dto.DeclareRef.Trim().ToUpperInvariant();
        item.Category = dto.Category;
        item.Name = dto.Name.Trim();
        item.NewOrUsed = string.IsNullOrWhiteSpace(dto.NewOrUsed) ? null : dto.NewOrUsed.Trim();
        item.Unit = dto.Unit.Trim().ToUpperInvariant();
        item.ApprovedQty = dto.ApprovedQty;
        item.UnitPrice = dto.UnitPrice;
        item.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();
        item.OpeningImportedQty = dto.OpeningImportedQty;
        item.IsActive = dto.IsActive;
    }

    private static CdcItemDto ToDto(CdcItem i, decimal importedHere, int uses)
    {
        var (imported, balance, pct, condition) = CustomsQueries.Balance(i, importedHere);
        return new CdcItemDto(i.Id, i.LineNo, i.DeclareRef, i.Category, i.Name, i.NewOrUsed, i.Unit, i.ApprovedQty, i.UnitPrice,
            i.Remarks, i.OpeningImportedQty, imported, balance, pct, condition, i.IsActive, uses);
    }
}

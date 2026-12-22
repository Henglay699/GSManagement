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
/// Each client's QIP / CDC master lists: what it may import duty-free, how much is used and
/// what is left. A client can hold several lists (a renewal adds one); items of every open list
/// can go on import invoices. Operators see the lists of their own clients; UpdateClient edits them.
/// </summary>
public class CdcService(GSDbContext context)
{
    /* =================================== Lists =================================== */

    /// <summary>The client's lists and the items of one of them (by default the newest open one).</summary>
    public async Task<Result<CdcListDto>> ListAsync(CustomsViewer viewer, int clientId, int? listId, CancellationToken ct)
    {
        var client = await ClientAsync(viewer, clientId, ct);
        if (client is null) return Result<CdcListDto>.Fail("Client not found.", ErrorType.NotFound);

        var lists = await context.CdcMasterLists.AsNoTracking()
            .Where(l => l.ClientId == clientId)
            .OrderByDescending(l => l.IsOpen).ThenByDescending(l => l.ApprovedDate ?? DateOnly.MinValue).ThenByDescending(l => l.Id)
            .ToListAsync(ct);
        // Categories are stored by name: put them in numeral order (I, II, III…) here.
        var items = (await context.CdcItems.AsNoTracking().Where(i => i.MasterList.ClientId == clientId).ToListAsync(ct))
            .OrderBy(i => i.Category).ThenBy(i => i.LineNo).ThenBy(i => i.DeclareRef)
            .ToList();
        var imported = await CustomsQueries.ImportedAsync(context, items.Select(i => i.Id), null, ct);
        var usage = await context.CargoInvoiceLines.AsNoTracking()
            .Where(l => l.CdcItem != null && l.CdcItem.MasterList.ClientId == clientId)
            .GroupBy(l => l.CdcItemId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        var dtos = items.Select(i => ToDto(i, imported.GetValueOrDefault(i.Id), usage.GetValueOrDefault(i.Id))).ToList();
        var byList = items.Zip(dtos).ToLookup(x => x.First.MasterListId, x => x.Second);
        var listDtos = lists.Select(l => ToListDto(l, byList[l.Id].ToList())).ToList();

        var selected = listId is int wanted && lists.Any(l => l.Id == wanted) ? wanted : lists.FirstOrDefault()?.Id;
        var shown = selected is int sel ? byList[sel].ToList() : [];
        return Result<CdcListDto>.Success(new CdcListDto(client.Id, client.CompanyName, viewer.CanUpdateClient, listDtos, selected, shown,
            shown.Count(d => d.IsActive && d.Condition == "CHECK"), shown.Count(d => d.Condition == "OVER")));
    }

    public async Task<Result<CdcMasterListDto>> SaveListAsync(CustomsViewer viewer, int clientId, int? id, SaveCdcMasterListDto dto, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<CdcMasterListDto>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        if (await ClientAsync(viewer, clientId, ct) is null) return Result<CdcMasterListDto>.Fail("Client not found.", ErrorType.NotFound);
        var cdcNo = dto.CdcNo?.Trim().ToUpperInvariant() ?? "";
        if (cdcNo.Length == 0) return Result<CdcMasterListDto>.Fail("Enter the CDC number (e.g. QIP25021226-C01996).", ErrorType.Validation);
        if (cdcNo.Length > 60) return Result<CdcMasterListDto>.Fail("The CDC number is too long.", ErrorType.Validation);
        if (dto.ApprovedDate is DateOnly a && dto.ValidUntil is DateOnly v && v < a)
            return Result<CdcMasterListDto>.Fail("Valid until can't be before the approved date.", ErrorType.Validation);
        if (await context.CdcMasterLists.AnyAsync(l => l.ClientId == clientId && l.CdcNo == cdcNo && l.Id != id, ct))
            return Result<CdcMasterListDto>.Fail($"{cdcNo} is already one of this client's master lists.", ErrorType.Conflict);

        CdcMasterList? list;
        if (id is int listId)
        {
            list = await context.CdcMasterLists.FirstOrDefaultAsync(l => l.Id == listId && l.ClientId == clientId, ct);
            if (list is null) return Result<CdcMasterListDto>.Fail("Master list not found.", ErrorType.NotFound);
            list.CdcNo = cdcNo;
        }
        else
        {
            list = new CdcMasterList { ClientId = clientId, CdcNo = cdcNo };
            context.CdcMasterLists.Add(list);
        }
        list.ApprovedDate = dto.ApprovedDate;
        list.ValidUntil = dto.ValidUntil;
        list.IsOpen = dto.IsOpen;
        list.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        await context.SaveChangesAsync(ct);

        var items = await context.CdcItems.AsNoTracking().Where(i => i.MasterListId == list.Id).ToListAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, items.Select(i => i.Id), null, ct);
        var used = await context.CargoInvoiceLines.Where(l => l.CdcItem != null && l.CdcItem.MasterListId == list.Id)
            .Select(l => l.CdcItemId!.Value).Distinct().ToListAsync(ct);
        return Result<CdcMasterListDto>.Success(ToListDto(list,
            items.Select(i => ToDto(i, imported.GetValueOrDefault(i.Id), used.Contains(i.Id) ? 1 : 0)).ToList()));
    }

    /// <summary>A list with an item used on an invoice is kept (close it instead).</summary>
    public async Task<Result<bool>> DeleteListAsync(CustomsViewer viewer, int id, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<bool>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        var list = await context.CdcMasterLists.Include(l => l.Items).FirstOrDefaultAsync(l => l.Id == id, ct);
        if (list is null || await ClientAsync(viewer, list.ClientId, ct) is null) return Result<bool>.Fail("Master list not found.", ErrorType.NotFound);
        if (await context.CargoInvoiceLines.AnyAsync(l => l.CdcItem != null && l.CdcItem.MasterListId == id, ct))
            return Result<bool>.Fail($"{list.CdcNo} has items on invoices. Close it instead.", ErrorType.Validation);
        // An invoice can have the list chosen with no item from it yet: it goes back to no list.
        foreach (var invoice in await context.CargoInvoices.Where(i => i.CdcMasterListId == id).ToListAsync(ct))
            invoice.CdcMasterListId = null;
        context.CdcItems.RemoveRange(list.Items);
        context.CdcMasterLists.Remove(list);
        await context.SaveChangesAsync(ct);
        return Result<bool>.Success(true);
    }

    /* =================================== Items =================================== */

    public async Task<Result<CdcItemDetailDto>> GetAsync(CustomsViewer viewer, int id, CancellationToken ct)
    {
        var item = await context.CdcItems.AsNoTracking().Include(i => i.MasterList).FirstOrDefaultAsync(i => i.Id == id, ct);
        if (item is null || await ClientAsync(viewer, item.MasterList.ClientId, ct) is null)
            return Result<CdcItemDetailDto>.Fail("Item not found.", ErrorType.NotFound);
        var usage = await context.CargoInvoiceLines.AsNoTracking()
            .Where(l => l.CdcItemId == id)
            .OrderByDescending(l => l.CargoInvoice.InvoiceDate).ThenByDescending(l => l.Id)
            .Select(l => new CdcUsageDto(l.CargoInvoice.ShipmentId, l.CargoInvoice.Shipment.JobNo, l.CargoInvoice.InvoiceNo,
                l.CargoInvoice.InvoiceDate, l.Quantity, l.OverrideReason, l.CargoInvoice.Shipment.Status == ShipmentStatus.Cancelled))
            .ToListAsync(ct);
        var imported = await CustomsQueries.ImportedAsync(context, [id], null, ct);
        return Result<CdcItemDetailDto>.Success(new CdcItemDetailDto(ToDto(item, imported.GetValueOrDefault(id), usage.Count), item.MasterList.CdcNo, usage));
    }

    /// <summary>Active items of the client's open lists with their balance, for the invoice-line picker.</summary>
    public async Task<Result<List<CdcOptionDto>>> OptionsAsync(CustomsViewer viewer, int clientId, CancellationToken ct)
    {
        if (await ClientAsync(viewer, clientId, ct) is null) return Result<List<CdcOptionDto>>.Fail("Client not found.", ErrorType.NotFound);
        var items = (await context.CdcItems.AsNoTracking()
                .Include(i => i.MasterList)
                .Where(i => i.MasterList.ClientId == clientId && i.MasterList.IsOpen && i.IsActive)
                .ToListAsync(ct))
            .OrderByDescending(i => i.MasterList.ApprovedDate ?? DateOnly.MinValue).ThenByDescending(i => i.MasterListId)
            .ThenBy(i => i.Category).ThenBy(i => i.LineNo)
            .ToList();
        var imported = await CustomsQueries.ImportedAsync(context, items.Select(i => i.Id), null, ct);
        return Result<List<CdcOptionDto>>.Success(items.Select(i => new CdcOptionDto(i.Id, i.MasterListId, i.MasterList.CdcNo,
            i.DeclareRef, i.Name, i.Unit, i.Category, CustomsQueries.Balance(i, imported.GetValueOrDefault(i.Id)).Balance, i.UnitPrice, i.HsCode)).ToList());
    }

    public async Task<Result<CdcItemDto>> SaveAsync(CustomsViewer viewer, int listId, int? id, SaveCdcItemDto dto, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<CdcItemDto>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        if (await ListOfAsync(viewer, listId, ct) is null) return Result<CdcItemDto>.Fail("Master list not found.", ErrorType.NotFound);
        var problem = Validate(dto);
        if (problem is not null) return Result<CdcItemDto>.Fail(problem, ErrorType.Validation);

        CdcItem? item = null;
        if (id is int itemId)
        {
            item = await context.CdcItems.FirstOrDefaultAsync(i => i.Id == itemId && i.MasterListId == listId, ct);
            if (item is null) return Result<CdcItemDto>.Fail("Item not found.", ErrorType.NotFound);
        }

        // A blank CDC item no. takes the next number of its category; so does an item moved to
        // another category that kept its old number.
        var reference = dto.DeclareRef?.Trim().ToUpperInvariant() ?? "";
        var moved = item is not null && item.Category != dto.Category && reference == item.DeclareRef;
        if (reference.Length == 0 || moved)
        {
            var refs = await context.CdcItems.Where(i => i.MasterListId == listId && i.Category == dto.Category && i.Id != id)
                .Select(i => i.DeclareRef).ToListAsync(ct);
            reference = CdcNumbering.Ref(dto.Category, CdcNumbering.NextNumbers(refs.Select(r => (dto.Category, r)))[dto.Category]);
        }
        if (await context.CdcItems.AnyAsync(i => i.MasterListId == listId && i.DeclareRef == reference && i.Id != id, ct))
            return Result<CdcItemDto>.Fail($"{reference} is already on this master list.", ErrorType.Conflict);
        dto = dto with { DeclareRef = reference, LineNo = CdcNumbering.Number(reference) ?? dto.LineNo };

        if (item is null)
        {
            item = new CdcItem { MasterListId = listId, DeclareRef = reference, Name = dto.Name.Trim(), Unit = dto.Unit.Trim() };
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
        if (item is null || await ListOfAsync(viewer, item.MasterListId, ct) is null) return Result<bool>.Fail("Item not found.", ErrorType.NotFound);
        if (await context.CargoInvoiceLines.AnyAsync(l => l.CdcItemId == id, ct))
            return Result<bool>.Fail($"{item.DeclareRef} is used on invoices. Set it to inactive instead.", ErrorType.Validation);
        context.CdcItems.Remove(item);
        await context.SaveChangesAsync(ct);
        return Result<bool>.Success(true);
    }

    /* =================================== Excel =================================== */

    /// <summary>
    /// Reads a master list into one list. Two layouts are understood:
    /// <list type="bullet">
    /// <item>Customs' upload template ("Template for upload of items for master list"): a header row
    /// with HSCode, Commercial Description, Type, Country, Serial No, Model, Category (MACH_EQUP,
    /// RAW, ACC…), Quantity, Unit Type - UOM, Net Weight, Unit Value, Marks &amp; Description, Remarks.
    /// It has no item numbers: each item gets the next CDC item no. of its category (I-1, II-1…).
    /// Items already on the list are matched on category and description.</item>
    /// <item>The usual master-list sheet: category heading rows ("I. MACHINERIES &amp; EQUIPMENTS"…)
    /// then rows A..O = No, Name, New/Used, Unit, Qty, Unit price, Total, Remarks, Imported qty …
    /// Declare. Items are matched on Declare; a blank Declare gets the next number.</item>
    /// </list>
    /// </summary>
    public async Task<Result<CdcImportResultDto>> ImportAsync(
        CustomsViewer viewer, int listId, Stream file, bool dryRun, bool updateOpening, CancellationToken ct)
    {
        if (!viewer.CanUpdateClient) return Result<CdcImportResultDto>.Fail("You can't edit master lists.", ErrorType.Unauthorized);
        if (await ListOfAsync(viewer, listId, ct) is null) return Result<CdcImportResultDto>.Fail("Master list not found.", ErrorType.NotFound);

        List<(int Row, SaveCdcItemDto Item)> rows;
        bool template;
        var problems = new List<string>();
        try
        {
            (rows, template) = ReadWorkbook(file, problems);
        }
        catch (Exception)
        {
            return Result<CdcImportResultDto>.Fail("That file can't be read as an Excel workbook (.xlsx).", ErrorType.Validation);
        }
        if (rows.Count == 0)
            return Result<CdcImportResultDto>.Fail(
                "No items found. Use customs' master-list upload template, or the master-list sheet (category headings, then No, Name … Declare in column O).",
                ErrorType.Validation);

        var items = await context.CdcItems.Where(i => i.MasterListId == listId).ToListAsync(ct);
        var byRef = items.ToDictionary(i => i.DeclareRef);
        var byName = items.GroupBy(i => (i.Category, Key: NameKey(i.Name))).ToDictionary(g => g.Key, g => g.First());
        var next = CdcNumbering.NextNumbers(items.Select(i => (i.Category, i.DeclareRef)));

        var result = new List<CdcImportRowDto>();
        int added = 0, updated = 0, same = 0;
        var seenRefs = new HashSet<string>();
        var seenNames = new HashSet<(CdcCategory, string)>();
        foreach (var (row, raw) in rows)
        {
            var problem = Validate(raw);
            if (problem is not null) { problems.Add($"Row {row}: {problem}"); continue; }
            var nameKey = (raw.Category, NameKey(raw.Name));
            if (template && !seenNames.Add(nameKey))
            {
                problems.Add($"Row {row}: {raw.Name.Trim()} appears twice under {CdcNumbering.Code(raw.Category)}; the first one is kept.");
                continue;
            }

            CdcItem? item;
            string reference;
            if (!string.IsNullOrWhiteSpace(raw.DeclareRef))
            {
                reference = raw.DeclareRef.Trim().ToUpperInvariant();
                byRef.TryGetValue(reference, out item);
            }
            else if (byName.TryGetValue(nameKey, out item))
                reference = item.DeclareRef;
            else
                reference = CdcNumbering.Ref(raw.Category, next[raw.Category]++);
            if (!seenRefs.Add(reference)) { problems.Add($"Row {row}: {reference} appears twice; the first one is kept."); continue; }

            var dto = raw with { DeclareRef = reference, LineNo = CdcNumbering.Number(reference) ?? raw.LineNo };
            string action;
            if (item is not null)
            {
                // The template carries no imported quantity or active flag: those stay as they are.
                dto = dto with
                {
                    OpeningImportedQty = updateOpening && !template ? dto.OpeningImportedQty : item.OpeningImportedQty,
                    IsActive = item.IsActive,
                };
                var changed = !Same(item, dto);
                action = changed ? "Update" : "Unchanged";
                if (changed) { updated++; if (!dryRun) Apply(item, dto); }
                else same++;
            }
            else
            {
                action = "Add";
                added++;
                if (!dryRun)
                {
                    var created = new CdcItem { MasterListId = listId, DeclareRef = reference, Name = dto.Name.Trim(), Unit = dto.Unit.Trim() };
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

    public async Task<Result<(byte[] Bytes, string FileName)>> ExportAsync(CustomsViewer viewer, int listId, CancellationToken ct)
    {
        var master = await ListOfAsync(viewer, listId, ct);
        if (master is null) return Result<(byte[], string)>.Fail("Master list not found.", ErrorType.NotFound);
        var list = await ListAsync(viewer, master.ClientId, listId, ct);
        if (!list.IsSuccess) return Result<(byte[], string)>.Fail(list.ErrorMessage!, list.ErrorType);
        var data = list.Value!;

        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("CDC Master List");
        string[] head = ["No", "Name", "New/Used", "Unit", "Qty", "Unit price", "Total", "Remarks", "Imported qty", "Imported value",
            "Imported N.W", "Balance", "<50%", "Condition", "Declare"];
        ws.Cell(1, 1).Value = $"{data.ClientName} — CDC master list {master.CdcNo}{(master.ValidUntil is DateOnly v ? $" (valid until {v:d MMM yyyy})" : "")}";
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 13;
        for (var c = 0; c < head.Length; c++) ws.Cell(3, c + 1).Value = head[c];
        var header = ws.Range(3, 1, 3, head.Length);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#1E293B");
        header.Style.Font.FontColor = XLColor.White;

        var r = 4;
        foreach (var group in data.Items.GroupBy(i => i.Category).OrderBy(g => g.Key))
        {
            ws.Cell(r, 1).Value = $"{CdcNumbering.Roman(group.Key)}. {CdcNumbering.Heading(group.Key)}";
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
        var no = string.Concat(master.CdcNo.Where(ch => char.IsLetterOrDigit(ch) || ch == '-'));
        return Result<(byte[], string)>.Success((ms.ToArray(), $"{safe} CDC {no}.xlsx"));
    }

    /// <summary>The items of the workbook's first sheet, and whether it is customs' upload template.</summary>
    private static (List<(int Row, SaveCdcItemDto Item)> Rows, bool Template) ReadWorkbook(Stream file, List<string> problems)
    {
        using var wb = new XLWorkbook(file);
        var ws = wb.Worksheets.First();
        var header = ws.RowsUsed().Take(10).FirstOrDefault(r =>
            r.CellsUsed().Any(c => Norm(c.GetFormattedString()) == "COMMERCIAL DESCRIPTION"));
        return header is null ? (ReadSheet(ws, problems), false) : (ReadTemplate(ws, header, problems), true);
    }

    /// <summary>Customs' upload template: columns found by their header, item numbers given later.</summary>
    private static List<(int Row, SaveCdcItemDto Item)> ReadTemplate(IXLWorksheet ws, IXLRow header, List<string> problems)
    {
        var cols = header.CellsUsed().ToDictionary(c => Norm(c.GetFormattedString()), c => c.Address.ColumnNumber);
        int? Col(params string[] names) => names.Select(n => cols.TryGetValue(n, out var c) ? c : (int?)null).FirstOrDefault(c => c is not null);
        var name = Col("COMMERCIAL DESCRIPTION")!.Value;
        var category = Col("CATEGORY");
        var qty = Col("QUANTITY");
        if (category is null || qty is null)
        {
            problems.Add("The template needs its Category and Quantity columns.");
            return [];
        }
        var hs = Col("HSCODE", "HS CODE");
        var type = Col("TYPE");
        var country = Col("COUNTRY");
        var serial = Col("SERIAL NO");
        var model = Col("MODEL");
        var unit = Col("UNIT TYPE - UOM", "UNIT TYPE", "UOM");
        var netWeight = Col("NET WEIGHT");
        var value = Col("UNIT VALUE");
        var marks = Col("MARKS & DESCRIPTION");
        var remarks = Col("REMARKS");

        var rows = new List<(int, SaveCdcItemDto)>();
        foreach (var row in ws.RowsUsed().Where(r => r.RowNumber() > header.RowNumber()))
        {
            string Text(int? c) => c is int n ? row.Cell(n).GetFormattedString().Trim() : "";
            string? Opt(int? c, int max) => Text(c) is { Length: > 0 } t ? (t.Length <= max ? t : t[..max]) : null;
            var description = System.Text.RegularExpressions.Regex.Replace(Text(name), @"\s+", " ");
            if (description.Length == 0) continue;
            if (CdcNumbering.FromCode(Text(category)) is not CdcCategory cat)
            {
                problems.Add($"Row {row.RowNumber()}: category \"{Text(category)}\" isn't one of MACH_EQUP, RAW, ACC, CONS_MATR, CHEM_MATR, OTHERS; skipped.");
                continue;
            }
            var uom = Text(unit);
            var weight = netWeight is int w ? Num(row.Cell(w)) : 0;
            rows.Add((row.RowNumber(), new SaveCdcItemDto(
                0, null, cat, description, Opt(type, 20), uom.Length > 0 ? CdcNumbering.UnitCode(uom) : "PCS",
                Num(row.Cell(qty.Value)), value is int v ? Num(row.Cell(v)) : 0, Opt(remarks, 300), 0,
                HsCode: Opt(hs, 20), OriginCountry: Text(country) is { Length: > 0 } ctry ? CdcNumbering.CountryCode(ctry) : null,
                SerialNo: Opt(serial, 100), Model: Opt(model, 100), NetWeightKg: weight > 0 ? weight : null, Marks: Opt(marks, 300))));
        }
        return rows;
    }

    /// <summary>The usual master-list sheet: category headings, then rows A..O with Declare in O.</summary>
    private static List<(int Row, SaveCdcItemDto Item)> ReadSheet(IXLWorksheet ws, List<string> problems)
    {
        var rows = new List<(int, SaveCdcItemDto)>();
        CdcCategory? category = null;
        foreach (var row in ws.RowsUsed())
        {
            string Text(int c) => row.Cell(c).GetFormattedString().Trim();

            var a = Text(1);
            var name = Text(2);
            if (a.Length > 0 && name.Length == 0 && !int.TryParse(a, out _))
            {
                category = CdcNumbering.FromCode(a) ?? category;
                continue;
            }
            if (!int.TryParse(a, out var lineNo) || name.Length == 0) continue;
            if (category is null) { problems.Add($"Row {row.RowNumber()}: no category heading above it; skipped."); continue; }
            rows.Add((row.RowNumber(), new SaveCdcItemDto(
                lineNo, Text(15) is { Length: > 0 } reference ? reference : null, category.Value,
                System.Text.RegularExpressions.Regex.Replace(name, @"\s+", " "),
                Text(3) is { Length: > 0 } nu ? nu : null, Text(4) is { Length: > 0 } u ? CdcNumbering.UnitCode(u) : "PCS",
                Num(row.Cell(5)), Num(row.Cell(6)), Text(8) is { Length: > 0 } rem ? rem : null, Num(row.Cell(9)))));
        }
        return rows;
    }

    private static decimal Num(IXLCell cell)
    {
        if (cell.TryGetValue<decimal>(out var v)) return v;
        var digits = new string(cell.GetFormattedString().Where(ch => char.IsDigit(ch) || ch is '.' or '-').ToArray());
        return decimal.TryParse(digits, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var d) ? d : 0;
    }

    /// <summary>Header text without tabs, extra spaces or case: "Unit Value\t" → UNIT VALUE.</summary>
    private static string Norm(string text) => System.Text.RegularExpressions.Regex.Replace(text, @"\s+", " ").Trim().ToUpperInvariant();

    private static string NameKey(string name) => Norm(name);

    /* =================================== Helpers =================================== */

    private async Task<Client?> ClientAsync(CustomsViewer viewer, int clientId, CancellationToken ct) =>
        await context.Clients.AsNoTracking()
            .Where(c => c.Id == clientId && (viewer.SeeAllClients || c.Operators.Any(o => o.UserId == viewer.UserId)))
            .FirstOrDefaultAsync(ct);

    /// <summary>The list, when its client is one the viewer sees.</summary>
    private async Task<CdcMasterList?> ListOfAsync(CustomsViewer viewer, int listId, CancellationToken ct) =>
        await context.CdcMasterLists.AsNoTracking()
            .Where(l => l.Id == listId && (viewer.SeeAllClients || l.Client.Operators.Any(o => o.UserId == viewer.UserId)))
            .FirstOrDefaultAsync(ct);

    private static CdcMasterListDto ToListDto(CdcMasterList l, List<CdcItemDto> items) => new(
        l.Id, l.CdcNo, l.ApprovedDate, l.ValidUntil, l.IsOpen, l.Notes,
        items.Count(i => i.IsActive), items.Count(i => i.IsActive && i.Condition == "CHECK"), items.Count(i => i.Condition == "OVER"),
        items.Any(i => i.UsageCount > 0));

    private static string? Validate(SaveCdcItemDto dto)
    {
        if (dto.DeclareRef?.Trim().Length > 30) return "The CDC item no. is too long.";
        if (!Enum.IsDefined(dto.Category)) return "Choose the category.";
        if (string.IsNullOrWhiteSpace(dto.Name)) return "Enter the item name.";
        if (string.IsNullOrWhiteSpace(dto.Unit)) return "Enter the unit (PCS, MTR, SET…).";
        if (dto.ApprovedQty < 0 || dto.OpeningImportedQty < 0 || dto.UnitPrice < 0) return "Quantities and prices can't be negative.";
        return null;
    }

    private static void Apply(CdcItem item, SaveCdcItemDto dto)
    {
        item.LineNo = dto.LineNo;
        item.DeclareRef = dto.DeclareRef!.Trim().ToUpperInvariant();
        item.Category = dto.Category;
        item.Name = dto.Name.Trim();
        item.NewOrUsed = string.IsNullOrWhiteSpace(dto.NewOrUsed) ? null : dto.NewOrUsed.Trim();
        item.Unit = dto.Unit.Trim().ToUpperInvariant();
        item.ApprovedQty = dto.ApprovedQty;
        item.UnitPrice = dto.UnitPrice;
        item.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim();
        item.OpeningImportedQty = dto.OpeningImportedQty;
        item.IsActive = dto.IsActive;
        item.HsCode = Clean(dto.HsCode);
        item.OriginCountry = Clean(dto.OriginCountry)?.ToUpperInvariant();
        item.SerialNo = Clean(dto.SerialNo);
        item.Model = Clean(dto.Model);
        item.NetWeightKg = dto.NetWeightKg is > 0 ? dto.NetWeightKg : null;
        item.Marks = Clean(dto.Marks);
    }

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();

    /// <summary>The item already holds what the row says.</summary>
    private static bool Same(CdcItem i, SaveCdcItemDto d) =>
        i.Name == d.Name.Trim() && i.Unit == d.Unit.Trim().ToUpperInvariant() && i.ApprovedQty == d.ApprovedQty
        && i.UnitPrice == d.UnitPrice && i.Category == d.Category && i.LineNo == d.LineNo
        && i.OpeningImportedQty == d.OpeningImportedQty && i.Remarks == Clean(d.Remarks) && i.NewOrUsed == Clean(d.NewOrUsed)
        && i.HsCode == Clean(d.HsCode) && i.OriginCountry == Clean(d.OriginCountry)?.ToUpperInvariant()
        && i.SerialNo == Clean(d.SerialNo) && i.Model == Clean(d.Model)
        && i.NetWeightKg == (d.NetWeightKg is > 0 ? d.NetWeightKg : null) && i.Marks == Clean(d.Marks);

    private static CdcItemDto ToDto(CdcItem i, decimal importedHere, int uses)
    {
        var (imported, balance, pct, condition) = CustomsQueries.Balance(i, importedHere);
        return new CdcItemDto(i.Id, i.LineNo, i.DeclareRef, i.Category, i.Name, i.NewOrUsed, i.Unit, i.ApprovedQty, i.UnitPrice,
            i.Remarks, i.OpeningImportedQty, imported, balance, pct, condition, i.IsActive, uses,
            i.HsCode, i.OriginCountry, i.SerialNo, i.Model, i.NetWeightKg, i.Marks);
    }
}

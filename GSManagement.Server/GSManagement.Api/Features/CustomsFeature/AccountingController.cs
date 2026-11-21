using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Monthly ledger, broker payments, client billing, documents and receipts.</summary>
[ApiController]
[Route("api/accounting")]
public class AccountingController(AccountingService accounting, SettingsService settings) : CustomsControllerBase
{
    /// <summary>GS's details as printed on documents.</summary>
    [HttpGet("company")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<CompanyProfileDto>> Company(CancellationToken ct) => Ok((await settings.GetAsync(ct)).Company);

    [HttpGet("ledger")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<LedgerDto>> Ledger([FromQuery] string? month, [FromQuery] int? clientId, [FromQuery] string? search, CancellationToken ct) =>
        ToAction(await accounting.LedgerAsync(month, clientId, search, ct));

    [HttpGet("ledger/export")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<IActionResult> LedgerExport([FromQuery] string? month, [FromQuery] int? clientId, CancellationToken ct)
    {
        var result = await accounting.LedgerExcelAsync(month, clientId, ct);
        if (!result.IsSuccess) return BadRequest(new { error = result.ErrorMessage });
        return File(result.Value.Bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", result.Value.FileName);
    }

    [HttpGet("broker")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<BrokerMonthDto>> Broker([FromQuery] string? month, CancellationToken ct) =>
        ToAction(await accounting.BrokerAsync(month, ct));

    /// <summary>PaidOn null marks them unpaid again.</summary>
    [HttpPost("broker/pay")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<int>> BrokerPay([FromBody] BrokerPayDto dto, CancellationToken ct) =>
        ToAction(await accounting.BrokerPayAsync(dto, ct));

    [HttpGet("billing")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<BillingMonthDto>> Billing([FromQuery] string? month, CancellationToken ct) =>
        ToAction(await accounting.BillingMonthAsync(month, ct));

    [HttpGet("billing/{clientId:int}")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<ClientBillingDto>> ClientBilling(int clientId, [FromQuery] string? month, CancellationToken ct) =>
        ToAction(await accounting.ClientBillingAsync(Viewer, clientId, month, ct));

    [HttpGet("billing/{clientId:int}/pack")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<MonthPackDto>> Pack(int clientId, [FromQuery] string? month, CancellationToken ct) =>
        ToAction(await accounting.MonthPackAsync(Viewer, clientId, month, ct));

    [HttpPost("billing/{clientId:int}/issue")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<IssueResultDto>> IssueMonth(int clientId, [FromBody] IssueMonthDto dto, CancellationToken ct) =>
        ToAction(await accounting.IssueForMonthAsync(Viewer, clientId, dto.Month, ct));

    [HttpGet("documents")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<PagedResult<DocumentListItemDto>>> Documents([FromQuery] DocumentQuery query, CancellationToken ct) =>
        Ok(await accounting.DocumentsAsync(query, ct));

    [HttpGet("documents/{id:int}")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<DocumentDto>> Document(int id, CancellationToken ct) => ToAction(await accounting.DocumentAsync(id, ct));

    [HttpPost("documents/{id:int}/void")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<DocumentDto>> VoidDocument(int id, [FromBody] VoidDto dto, CancellationToken ct) =>
        ToAction(await accounting.VoidDocumentAsync(Viewer, id, dto.Reason, ct));

    [HttpPost("documents/debit-note")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<DocumentDto>> OtherDebitNote([FromBody] SaveOtherDebitNoteDto dto, CancellationToken ct) =>
        ToAction(await accounting.OtherDebitNoteAsync(Viewer, dto, ct));

    [HttpGet("receipts")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<List<ReceiptDto>>> Receipts([FromQuery] string? month, [FromQuery] int? clientId, CancellationToken ct) =>
        Ok(await accounting.ReceiptsAsync(month, clientId, ct));

    [HttpGet("receipts/{id:int}")]
    [HasPermission(AppPermission.ViewAccounting)]
    public async Task<ActionResult<ReceiptDto>> Receipt(int id, CancellationToken ct) => ToAction(await accounting.ReceiptAsync(id, ct));

    [HttpPost("receipts")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<ReceiptDto>> RecordReceipt([FromBody] SaveReceiptDto dto, CancellationToken ct) =>
        ToAction(await accounting.RecordReceiptAsync(Viewer, dto, ct));

    [HttpPost("receipts/{id:int}/void")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<ReceiptDto>> VoidReceipt(int id, [FromBody] VoidDto dto, CancellationToken ct) =>
        ToAction(await accounting.VoidReceiptAsync(Viewer, id, dto.Reason, ct));
}

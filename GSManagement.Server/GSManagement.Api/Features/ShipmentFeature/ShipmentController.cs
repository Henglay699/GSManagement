using System.Security.Claims;
using GSManagement.Api.Features.ShipmentFeature.DTOs;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.ShipmentFeature;

/// <summary>
/// Import and export shipments (Shipping Plans). Operators see the shipments of their own
/// clients; anyone with ViewAllClients sees all of them. See <see cref="ShipmentService"/> for the rules.
/// </summary>
[ApiController]
[Route("api/shipments")]
public class ShipmentController(ShipmentService shipments) : ControllerBase
{
    /// <summary>All files of one upload together (each file is limited to 25 MB separately).</summary>
    private const long MaxUploadBytes = 120 * 1024 * 1024;

    private ShipmentViewer Viewer => new(
        int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!),
        Has(AppPermission.ViewAllClients),
        Has(AppPermission.CreateShipment),
        Has(AppPermission.UpdateShipment),
        Has(AppPermission.DeleteShipment),
        Has(AppPermission.ApproveShipment),
        Has(AppPermission.BillShipment),
        Has(AppPermission.ViewAccounting));

    private bool Has(AppPermission p) => User.HasClaim(UserAccessCache.PermissionClaimType, p.ToString());

    [HttpGet]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<PlansPageDto>> List([FromQuery] ShipmentQuery query, CancellationToken ct) =>
        Ok(await shipments.ListAsync(Viewer, query, ct));

    /// <summary>The signed-in user's queue, alerts and the colleagues they cover for.</summary>
    [HttpGet("my-work")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<MyWorkDto>> MyWork(CancellationToken ct) =>
        Ok(await shipments.MyWorkAsync(Viewer, ct));

    [HttpGet("my-work/count")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<int>> MyWorkCount(CancellationToken ct) =>
        Ok(await shipments.WaitingCountAsync(Viewer, ct));

    /// <summary>Consignees, forwarders, shippers… typed before, offered in the form.</summary>
    [HttpGet("suggestions")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<ShipmentSuggestionsDto>> Suggestions(CancellationToken ct) =>
        Ok(await shipments.SuggestionsAsync(Viewer, ct));

    [HttpGet("{id:int}")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<ShipmentDetailDto>> Get(int id, CancellationToken ct) =>
        ToAction(await shipments.GetAsync(Viewer, id, ct));

    [HttpPost]
    [HasPermission(AppPermission.CreateShipment)]
    public async Task<ActionResult<ShipmentDetailDto>> Create([FromBody] SaveShipmentDto dto, CancellationToken ct)
    {
        var result = await shipments.CreateAsync(Viewer, dto, ct);
        if (!result.IsSuccess) return ToAction(result);
        return CreatedAtAction(nameof(Get), new { id = result.Value!.Id }, result.Value);
    }

    [HttpPut("{id:int}")]
    [HasPermission(AppPermission.UpdateShipment)]
    public async Task<ActionResult<ShipmentDetailDto>> Update(int id, [FromBody] SaveShipmentDto dto, CancellationToken ct) =>
        ToAction(await shipments.UpdateAsync(Viewer, id, dto, ct));

    public record CancelDto(string? Reason);

    [HttpPost("{id:int}/cancel")]
    [HasPermission(AppPermission.DeleteShipment)]
    public async Task<ActionResult<ShipmentDetailDto>> Cancel(int id, [FromBody] CancelDto dto, CancellationToken ct) =>
        ToAction(await shipments.CancelAsync(Viewer, id, dto.Reason, ct));



    /// <summary>multipart/form-data: "files" (one or more) and "types" (a DocumentType per file, same order).</summary>
    [HttpPost("{id:int}/documents")]
    [HasPermission(AppPermission.UpdateShipment)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadBytes)]
    public async Task<ActionResult<ShipmentDetailDto>> Upload(
        int id, [FromForm] List<IFormFile> files, [FromForm] List<DocumentType> types, CancellationToken ct) =>
        ToAction(await shipments.UploadAsync(Viewer, id, files, types, ct));

    [HttpDelete("{id:int}/documents/{documentId:int}")]
    [HasPermission(AppPermission.UpdateShipment)]
    public async Task<ActionResult<ShipmentDetailDto>> RemoveDocument(int id, int documentId, CancellationToken ct) =>
        ToAction(await shipments.RemoveDocumentAsync(Viewer, id, documentId, ct));

    /// <summary>Asks the client for missing documents (by email when it has one) and logs it on the job.</summary>
    [HttpPost("{id:int}/request-documents")]
    [HasPermission(AppPermission.UpdateShipment)]
    public async Task<ActionResult<RequestDocumentsResultDto>> RequestDocuments(int id, [FromBody] RequestDocumentsDto dto, CancellationToken ct) =>
        ToAction(await shipments.RequestDocumentsAsync(Viewer, id, dto, ct));

    private ActionResult<T> ToAction<T>(Result<T> result)
    {
        if (result.IsSuccess) return Ok(result.Value);
        return result.ErrorType switch
        {
            ErrorType.NotFound => NotFound(new { error = result.ErrorMessage }),
            ErrorType.Conflict => Conflict(new { error = result.ErrorMessage }),
            ErrorType.Unauthorized => StatusCode(StatusCodes.Status403Forbidden, new { error = result.ErrorMessage }),
            _ => BadRequest(new { error = result.ErrorMessage }),
        };
    }
}

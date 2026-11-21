using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>A shipment's declarations: their charge sheets, accounting fields and documents.</summary>
[ApiController]
[Route("api")]
public class CustomsController(CargoService cargo, AccountingService accounting) : CustomsControllerBase
{
    [HttpGet("shipments/{id:int}/customs")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<ShipmentCustomsDto>> Get(int id, CancellationToken ct) =>
        ToAction(await cargo.GetAsync(Viewer, id, ct));

    [HttpPut("declarations/{id:int}")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<ShipmentCustomsDto>> UpdateDeclaration(int id, [FromBody] SaveDeclarationDto dto, CancellationToken ct) =>
        ToAction(await cargo.UpdateDeclarationAsync(Viewer, id, dto, ct));

    [HttpPut("declarations/{id:int}/charges")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<ShipmentCustomsDto>> SaveCharges(int id, [FromBody] SaveChargesDto dto, CancellationToken ct) =>
        ToAction(await cargo.SaveChargesAsync(Viewer, id, dto, ct));

    /// <summary>Issues the declaration's missing tax invoice / disbursement / debit note.</summary>
    [HttpPost("declarations/{id:int}/issue")]
    [HasPermission(AppPermission.ManageAccounting)]
    public async Task<ActionResult<IssueResultDto>> Issue(int id, [FromBody] IssueDocumentsDto dto, CancellationToken ct) =>
        ToAction(await accounting.IssueForDeclarationAsync(Viewer, id, dto.Types, ct));
}

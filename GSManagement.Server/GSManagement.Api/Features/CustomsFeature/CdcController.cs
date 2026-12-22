using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Clients' QIP / CDC master lists and their items.</summary>
[ApiController]
[Route("api/cdc")]
public class CdcController(CdcService cdc) : CustomsControllerBase
{
    private const long MaxUploadBytes = 10 * 1024 * 1024;

    [HttpGet]
    [HasPermission(AppPermission.ViewClient)]
    public async Task<ActionResult<CdcListDto>> List([FromQuery] int clientId, [FromQuery] int? listId, CancellationToken ct) =>
        ToAction(await cdc.ListAsync(Viewer, clientId, listId, ct));

    [HttpPost("lists")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<CdcMasterListDto>> AddList([FromQuery] int clientId, [FromBody] SaveCdcMasterListDto dto, CancellationToken ct) =>
        ToAction(await cdc.SaveListAsync(Viewer, clientId, null, dto, ct));

    [HttpPut("lists/{id:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<CdcMasterListDto>> UpdateList(int id, [FromQuery] int clientId, [FromBody] SaveCdcMasterListDto dto, CancellationToken ct) =>
        ToAction(await cdc.SaveListAsync(Viewer, clientId, id, dto, ct));

    [HttpDelete("lists/{id:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<bool>> DeleteList(int id, CancellationToken ct) => ToAction(await cdc.DeleteListAsync(Viewer, id, ct));

    [HttpGet("options")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<List<CdcOptionDto>>> Options([FromQuery] int clientId, CancellationToken ct) =>
        ToAction(await cdc.OptionsAsync(Viewer, clientId, ct));

    [HttpGet("{id:int}")]
    [HasPermission(AppPermission.ViewClient)]
    public async Task<ActionResult<CdcItemDetailDto>> Get(int id, CancellationToken ct) => ToAction(await cdc.GetAsync(Viewer, id, ct));

    [HttpPost]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<CdcItemDto>> Add([FromQuery] int listId, [FromBody] SaveCdcItemDto dto, CancellationToken ct) =>
        ToAction(await cdc.SaveAsync(Viewer, listId, null, dto, ct));

    [HttpPut("{id:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<CdcItemDto>> Update(int id, [FromQuery] int listId, [FromBody] SaveCdcItemDto dto, CancellationToken ct) =>
        ToAction(await cdc.SaveAsync(Viewer, listId, id, dto, ct));

    [HttpDelete("{id:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<ActionResult<bool>> Delete(int id, CancellationToken ct) => ToAction(await cdc.DeleteAsync(Viewer, id, ct));

    /// <summary>multipart/form-data "file". dryRun=true previews without saving.</summary>
    [HttpPost("import")]
    [HasPermission(AppPermission.UpdateClient)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxUploadBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxUploadBytes)]
    public async Task<ActionResult<CdcImportResultDto>> Import(
        [FromQuery] int listId, [FromQuery] bool dryRun, [FromQuery] bool updateOpening, IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0) return BadRequest(new { error = "Choose the master-list workbook (.xlsx)." });
        if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = "Save the master list as .xlsx first (Excel → Save As → Excel Workbook)." });
        await using var stream = file.OpenReadStream();
        using var copy = new MemoryStream();
        await stream.CopyToAsync(copy, ct);
        copy.Position = 0;
        return ToAction(await cdc.ImportAsync(Viewer, listId, copy, dryRun, updateOpening, ct));
    }

    [HttpGet("export")]
    [HasPermission(AppPermission.ViewClient)]
    public async Task<IActionResult> Export([FromQuery] int listId, CancellationToken ct)
    {
        var result = await cdc.ExportAsync(Viewer, listId, ct);
        if (!result.IsSuccess) return NotFound(new { error = result.ErrorMessage });
        return File(result.Value.Bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", result.Value.FileName);
    }
}

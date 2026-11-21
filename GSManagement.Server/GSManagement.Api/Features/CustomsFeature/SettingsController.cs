using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Customs setup: company details, exchange rates, customs ports.</summary>
[ApiController]
[Route("api/settings")]
public class SettingsController(SettingsService settings) : CustomsControllerBase
{
    [HttpGet("customs")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<CustomsSettingsDto>> Get(CancellationToken ct) => Ok(await settings.GetAsync(ct));

    /// <summary>Ports, today's rate and VAT, for anyone working shipments.</summary>
    [HttpGet("customs/lookups")]
    [HasPermission(AppPermission.ViewShipment)]
    public async Task<ActionResult<CustomsLookupsDto>> Lookups(CancellationToken ct) => Ok(await settings.LookupsAsync(ct));

    [HttpPut("company")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<CompanyProfileDto>> SaveCompany([FromBody] CompanyProfileDto dto, CancellationToken ct) =>
        ToAction(await settings.SaveCompanyAsync(dto, ct));

    [HttpPost("exchange-rates")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<ExchangeRateDto>> SaveRate([FromBody] SaveExchangeRateDto dto, CancellationToken ct) =>
        ToAction(await settings.SaveRateAsync(dto, ct));

    [HttpDelete("exchange-rates/{id:int}")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<bool>> DeleteRate(int id, CancellationToken ct) => ToAction(await settings.DeleteRateAsync(id, ct));

    [HttpPost("ports")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<CustomsPortDto>> AddPort([FromBody] SaveCustomsPortDto dto, CancellationToken ct) =>
        ToAction(await settings.SavePortAsync(null, dto, ct));

    [HttpPut("ports/{id:int}")]
    [HasPermission(AppPermission.ManageSettings)]
    public async Task<ActionResult<CustomsPortDto>> UpdatePort(int id, [FromBody] SaveCustomsPortDto dto, CancellationToken ct) =>
        ToAction(await settings.SavePortAsync(id, dto, ct));
}

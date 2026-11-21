using System.Security.Claims;
using GSManagement.Api.Features.ClientFeature.DTOs;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.ClientFeature;

/// <summary>A client's papers on file (authorization letter, CDC master list, certificates).</summary>
[ApiController]
[Route("api/clients/{clientId:int}/papers")]
public class ClientPaperController(ClientPaperService papers) : ControllerBase
{
    private const long MaxRequestBytes = ClientPaperService.MaxFileBytes + 256 * 1024;

    private ClientViewer Viewer => new(
        int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!),
        User.HasClaim(UserAccessCache.PermissionClaimType, AppPermission.ViewAllClients.ToString()),
        User.HasClaim(UserAccessCache.PermissionClaimType, AppPermission.AssignClient.ToString()));

    [HttpGet]
    [HasPermission(AppPermission.ViewClient)]
    public async Task<ActionResult<List<ClientPaperDto>>> List(int clientId, CancellationToken ct) =>
        ToAction(await papers.ListAsync(Viewer, clientId, ct));

    /// <summary>multipart/form-data: type, title, number, validUntil, notes and an optional file.</summary>
    [HttpPost]
    [HasPermission(AppPermission.UpdateClient)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<ClientPaperDto>> Create(int clientId, [FromForm] SaveClientPaperForm form, CancellationToken ct) =>
        ToAction(await papers.SaveAsync(Viewer, clientId, null, form, ct));

    [HttpPut("{paperId:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    public async Task<ActionResult<ClientPaperDto>> Update(int clientId, int paperId, [FromForm] SaveClientPaperForm form, CancellationToken ct) =>
        ToAction(await papers.SaveAsync(Viewer, clientId, paperId, form, ct));

    [HttpDelete("{paperId:int}")]
    [HasPermission(AppPermission.UpdateClient)]
    public async Task<IActionResult> Delete(int clientId, int paperId, CancellationToken ct)
    {
        var result = await papers.DeleteAsync(Viewer, clientId, paperId, ct);
        if (result.IsSuccess) return NoContent();
        return result.ErrorType == ErrorType.NotFound
            ? NotFound(new { error = result.ErrorMessage })
            : BadRequest(new { error = result.ErrorMessage });
    }

    private ActionResult<T> ToAction<T>(Result<T> result)
    {
        if (result.IsSuccess) return Ok(result.Value);
        return result.ErrorType switch
        {
            ErrorType.NotFound => NotFound(new { error = result.ErrorMessage }),
            ErrorType.Unauthorized => StatusCode(StatusCodes.Status403Forbidden, new { error = result.ErrorMessage }),
            _ => BadRequest(new { error = result.ErrorMessage }),
        };
    }
}

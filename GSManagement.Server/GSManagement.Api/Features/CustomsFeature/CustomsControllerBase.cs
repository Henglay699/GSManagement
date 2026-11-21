using System.Security.Claims;
using GSManagement.Api.Shared.Models;
using GSManagement.Domain.Entities.Enums;
using JwtTest.Middlewares.CheckPermission;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Who is asking, for the customs and accounting services.</summary>
public record CustomsViewer(
    int UserId,
    bool SeeAllClients,
    bool CanUpdateShipment,
    bool CanApprove,
    bool CanViewAccounting,
    bool CanManageAccounting,
    bool CanUpdateClient,
    bool CanManageSettings);

/// <summary>Shared plumbing of the customs, CDC, accounting and settings controllers.</summary>
public abstract class CustomsControllerBase : ControllerBase
{
    protected CustomsViewer Viewer => new(
        int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!),
        Has(AppPermission.ViewAllClients),
        Has(AppPermission.UpdateShipment),
        Has(AppPermission.ApproveShipment),
        Has(AppPermission.ViewAccounting),
        Has(AppPermission.ManageAccounting),
        Has(AppPermission.UpdateClient),
        Has(AppPermission.ManageSettings));

    private bool Has(AppPermission p) => User.HasClaim(UserAccessCache.PermissionClaimType, p.ToString());

    protected ActionResult<T> ToAction<T>(Result<T> result)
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

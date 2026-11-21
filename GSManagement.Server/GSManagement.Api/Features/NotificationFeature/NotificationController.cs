using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;

namespace GSManagement.Api.Features.NotificationFeature;

/// <summary>The signed-in user's own notifications; needs only a login.</summary>
[ApiController]
[Route("api/notifications")]
public class NotificationController(NotificationService notifications) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<ActionResult<NotificationListDto>> List(CancellationToken ct) =>
        Ok(await notifications.ListAsync(UserId, ct));

    [HttpPost("{id:long}/read")]
    public async Task<IActionResult> MarkRead(long id, CancellationToken ct)
    {
        await notifications.MarkReadAsync(UserId, id, ct);
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken ct)
    {
        await notifications.MarkReadAsync(UserId, null, ct);
        return NoContent();
    }
}

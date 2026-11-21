using GSManagement.Api.Hubs;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.NotificationFeature;

public record NotificationDto(long Id, string Title, string? Body, string? Link, string Kind, bool IsRead, DateTime CreatedAt);

public record NotificationListDto(List<NotificationDto> Items, int UnreadCount);

/// <summary>
/// Stores notifications for users and pushes each new one over UserHub ("NotificationAdded"),
/// so the bell updates without a reload. A failed push never fails the request behind it.
/// </summary>
public class NotificationService(GSDbContext context, IHubContext<UserHub> hub, ILogger<NotificationService> logger)
{
    public const string AddedEvent = "NotificationAdded";
    private const int ListSize = 30;

    public async Task NotifyAsync(
        IEnumerable<int> userIds, string title, string? body, string? link, string kind = "Workflow",
        CancellationToken ct = default)
    {
        var ids = userIds.Distinct().ToList();
        if (ids.Count == 0) return;

        var rows = ids.Select(id => new Notification
        {
            UserId = id,
            Title = Cut(title, 200)!,
            Body = Cut(body, 500),
            Link = link,
            Kind = kind,
        }).ToList();
        context.Notifications.AddRange(rows);
        await context.SaveChangesAsync(ct);

        foreach (var row in rows)
        {
            try
            {
                await hub.Clients.User(row.UserId.ToString()).SendAsync(AddedEvent, Map(row), ct);
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Failed to push notification to user {UserId}", row.UserId);
            }
        }
    }

    /// <summary>Active users holding a permission, e.g. everyone who can approve shipments.</summary>
    public Task<List<int>> UsersWithAsync(AppPermission permission, CancellationToken ct) =>
        context.Users
            .Where(u => u.IsActive && u.Roles.SelectMany(r => r.Permissions).Any(p => p.PermissionName == permission))
            .Select(u => u.Id)
            .ToListAsync(ct);

    public async Task<NotificationListDto> ListAsync(int userId, CancellationToken ct)
    {
        var items = await context.Notifications.AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .Take(ListSize)
            .ToListAsync(ct);
        var unread = await context.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead, ct);
        return new NotificationListDto(items.Select(Map).ToList(), unread);
    }

    public async Task MarkReadAsync(int userId, long? id, CancellationToken ct)
    {
        var query = context.Notifications.Where(n => n.UserId == userId && !n.IsRead);
        if (id is long one) query = query.Where(n => n.Id == one);
        await query.ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true), ct);
    }

    private static NotificationDto Map(Notification n) =>
        new(n.Id, n.Title, n.Body, n.Link, n.Kind, n.IsRead, n.CreatedAt);

    private static string? Cut(string? text, int max) =>
        text is null ? null : text.Length <= max ? text : text[..(max - 1)] + "…";
}

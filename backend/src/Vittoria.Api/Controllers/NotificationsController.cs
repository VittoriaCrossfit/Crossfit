using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Notificaciones dentro de la app y registro de dispositivos para push (Firebase Cloud Messaging).</summary>
[ApiController]
[Route("api/notifications")]
[Authorize]
public sealed class NotificationsController(AppDbContext db, NotificationService notifications) : ControllerBase
{
    public sealed record NotificationDto(Guid Id, string Title, string Body, string Type, string? Link, bool IsRead, DateTime CreatedAt);
    public sealed record NotificationList(int Unread, IReadOnlyList<NotificationDto> Items);
    public sealed record DeviceTokenRequest([Required, MaxLength(400)] string Token, [MaxLength(20)] string? Platform);
    public sealed record BroadcastRequest(
        [Required, MaxLength(150)] string Title,
        [Required, MaxLength(1000)] string Body,
        UserRole? Role,
        [MaxLength(300)] string? Link);

    [HttpGet]
    public async Task<NotificationList> List([FromQuery] bool unreadOnly = false, [FromQuery] int take = 50, CancellationToken ct = default)
    {
        var me = User.UserId();
        var q = db.Notifications.AsNoTracking().Where(n => n.UserId == me);
        var unread = await q.CountAsync(n => n.ReadAt == null, ct);
        if (unreadOnly) q = q.Where(n => n.ReadAt == null);
        var rows = await q.OrderByDescending(n => n.CreatedAt).Take(Math.Clamp(take, 1, 200)).ToListAsync(ct);
        return new NotificationList(unread, rows.Select(n => new NotificationDto(n.Id, n.Title, n.Body, n.Type, n.Link, n.ReadAt != null, n.CreatedAt)).ToList());
    }

    [HttpPost("{id:guid}/read")]
    public async Task<IActionResult> Read(Guid id, CancellationToken ct)
    {
        var me = User.UserId();
        var now = DateTime.UtcNow;
        await db.Notifications.Where(n => n.Id == id && n.UserId == me && n.ReadAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAt, now), ct);
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> ReadAll(CancellationToken ct)
    {
        var me = User.UserId();
        var now = DateTime.UtcNow;
        await db.Notifications.Where(n => n.UserId == me && n.ReadAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAt, now), ct);
        return NoContent();
    }

    /// <summary>Aviso general del box (p. ej. "Mañana no hay clase de 6 am"). Llega a la app y como push.</summary>
    [HttpPost("broadcast"), Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Broadcast(BroadcastRequest request, CancellationToken ct)
    {
        var q = db.Users.Where(u => u.IsActive && u.DeletedAt == null);
        if (request.Role is not null) q = q.Where(u => u.Role == request.Role);
        var ids = await q.Select(u => u.Id).ToListAsync(ct);
        await notifications.NotifyAsync(ids, request.Title.Trim(), request.Body.Trim(), "Broadcast", request.Link, ct);
        return Ok(new { sent = ids.Count });
    }

    /// <summary>Registra el token FCM del dispositivo (app Flutter o navegador).</summary>
    [HttpPost("device-tokens")]
    public async Task<IActionResult> RegisterDevice(DeviceTokenRequest request, CancellationToken ct)
    {
        var me = User.UserId();
        var token = request.Token.Trim();
        var existing = await db.DeviceTokens.FirstOrDefaultAsync(t => t.Token == token, ct);
        if (existing is null)
        {
            db.DeviceTokens.Add(new DeviceToken { UserId = me, Token = token, Platform = (request.Platform ?? "unknown").ToLowerInvariant() });
        }
        else
        {
            // El mismo dispositivo puede cambiar de usuario (cerrar sesión e iniciar con otra cuenta).
            existing.UserId = me;
            existing.Platform = (request.Platform ?? existing.Platform).ToLowerInvariant();
            existing.LastSeenAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpDelete("device-tokens")]
    public async Task<IActionResult> UnregisterDevice([FromQuery] string token, CancellationToken ct)
    {
        var me = User.UserId();
        await db.DeviceTokens.Where(t => t.Token == token && t.UserId == me).ExecuteDeleteAsync(ct);
        return NoContent();
    }
}

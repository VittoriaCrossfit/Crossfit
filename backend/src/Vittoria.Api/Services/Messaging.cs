using System.Net;
using System.Net.Mail;
using FirebaseAdmin;
using FirebaseAdmin.Messaging;
using Google.Apis.Auth.OAuth2;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using FcmNotification = FirebaseAdmin.Messaging.Notification;
using Notification = Vittoria.Api.Domain.Notification;

namespace Vittoria.Api.Services;

#region Correo

public interface IEmailSender
{
    Task SendAsync(string to, string subject, string htmlBody, CancellationToken ct);
}

public sealed class SmtpEmailSender(IOptions<SmtpOptions> options) : IEmailSender
{
    public async Task SendAsync(string to, string subject, string htmlBody, CancellationToken ct)
    {
        var o = options.Value;
        using var client = new SmtpClient(o.Host, o.Port) { EnableSsl = o.EnableSsl };
        if (!string.IsNullOrWhiteSpace(o.User))
            client.Credentials = new NetworkCredential(o.User, o.Password);
        using var message = new MailMessage(o.From, to, subject, htmlBody) { IsBodyHtml = true };
        await client.SendMailAsync(message, ct);
    }
}

/// <summary>Sin SMTP configurado: el correo se escribe en el log (útil en desarrollo).</summary>
public sealed class LogEmailSender(ILogger<LogEmailSender> logger) : IEmailSender
{
    public Task SendAsync(string to, string subject, string htmlBody, CancellationToken ct)
    {
        logger.LogInformation("[EMAIL simulado] Para: {To} | Asunto: {Subject}\n{Body}", to, subject, htmlBody);
        return Task.CompletedTask;
    }
}

public static class EmailTemplates
{
    public static string ResetPassword(string firstName, string link) => $"""
        <div style="font-family:Arial,sans-serif;background:#0b0f19;color:#fff;padding:32px">
          <h2 style="color:#ffc21a;margin:0 0 16px">VITTORIA CROSSFIT</h2>
          <p>Hola {WebUtility.HtmlEncode(firstName)},</p>
          <p>Recibimos una solicitud para restablecer tu contraseña. El enlace es válido durante 1 hora.</p>
          <p><a href="{link}" style="display:inline-block;background:#ffc21a;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Restablecer contraseña</a></p>
          <p style="color:#9aa4b2;font-size:12px">Si no fuiste tú, ignora este correo.</p>
        </div>
        """;

    public static string Welcome(string firstName, string email, string tempPassword, string webUrl) => $"""
        <div style="font-family:Arial,sans-serif;background:#0b0f19;color:#fff;padding:32px">
          <h2 style="color:#ffc21a;margin:0 0 16px">¡Bienvenido a Vittoria CrossFit!</h2>
          <p>Hola {WebUtility.HtmlEncode(firstName)}, ya tienes acceso a la plataforma.</p>
          <p>Usuario: <b>{WebUtility.HtmlEncode(email)}</b><br/>Contraseña temporal: <b>{WebUtility.HtmlEncode(tempPassword)}</b></p>
          <p><a href="{webUrl}" style="color:#ffc21a">Entrar a la plataforma</a> y cambia tu contraseña en "Mi perfil".</p>
        </div>
        """;
}

#endregion

#region Push (Firebase Cloud Messaging)

public interface IPushSender
{
    /// <summary>Envía la notificación y devuelve los tokens inválidos para eliminarlos.</summary>
    Task<IReadOnlyList<string>> SendAsync(IReadOnlyList<string> tokens, string title, string body, IReadOnlyDictionary<string, string> data, CancellationToken ct);
}

public sealed class FcmPushSender : IPushSender
{
    private readonly FirebaseMessaging? _messaging;
    private readonly ILogger<FcmPushSender> _logger;

    public FcmPushSender(IOptions<FirebaseSettings> options, ILogger<FcmPushSender> logger)
    {
        _logger = logger;
        var path = options.Value.CredentialsPath;
        if (string.IsNullOrWhiteSpace(path) || !File.Exists(path))
        {
            logger.LogInformation("Firebase no configurado: las notificaciones push se omitirán (solo se guardan en la app).");
            return;
        }
        // Nombre completo: Vittoria.Api.Common también define una clase AppOptions.
        var app = FirebaseApp.DefaultInstance ?? FirebaseApp.Create(new FirebaseAdmin.AppOptions { Credential = GoogleCredential.FromFile(path) });
        _messaging = FirebaseMessaging.GetMessaging(app);
    }

    public async Task<IReadOnlyList<string>> SendAsync(IReadOnlyList<string> tokens, string title, string body, IReadOnlyDictionary<string, string> data, CancellationToken ct)
    {
        if (_messaging is null || tokens.Count == 0) return [];
        var invalid = new List<string>();
        // FCM acepta hasta 500 tokens por envío.
        foreach (var chunk in tokens.Chunk(500))
        {
            var response = await _messaging.SendEachForMulticastAsync(new MulticastMessage
            {
                Tokens = chunk,
                Notification = new FcmNotification { Title = title, Body = body },
                Data = data
            }, ct);
            for (var i = 0; i < response.Responses.Count; i++)
            {
                var r = response.Responses[i];
                if (!r.IsSuccess && r.Exception?.MessagingErrorCode is MessagingErrorCode.Unregistered or MessagingErrorCode.InvalidArgument)
                    invalid.Add(chunk[i]);
            }
            _logger.LogDebug("Push enviado: {Ok} correctos, {Fail} fallidos", response.SuccessCount, response.FailureCount);
        }
        return invalid;
    }
}

#endregion

/// <summary>Notificaciones dentro de la app + push al celular.</summary>
public sealed class NotificationService(AppDbContext db, IPushSender push, ILogger<NotificationService> logger)
{
    public Task NotifyAsync(Guid userId, string title, string body, string type, string? link, CancellationToken ct) =>
        NotifyAsync([userId], title, body, type, link, ct);

    public async Task NotifyAsync(IEnumerable<Guid> userIds, string title, string body, string type, string? link, CancellationToken ct)
    {
        var ids = userIds.Distinct().ToList();
        if (ids.Count == 0) return;

        foreach (var id in ids)
            db.Notifications.Add(new Notification { UserId = id, Title = title, Body = body, Type = type, Link = link });
        await db.SaveChangesAsync(ct);

        var tokens = await db.DeviceTokens.Where(t => ids.Contains(t.UserId)).Select(t => t.Token).ToListAsync(ct);
        if (tokens.Count == 0) return;
        try
        {
            var data = new Dictionary<string, string> { ["type"] = type, ["link"] = link ?? "" };
            var invalid = await push.SendAsync(tokens, title, body, data, ct);
            if (invalid.Count > 0)
            {
                var invalidList = invalid.ToList();
                await db.DeviceTokens.Where(t => invalidList.Contains(t.Token)).ExecuteDeleteAsync(ct);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "No se pudo enviar la notificación push");
        }
    }

    /// <summary>Ids de usuarios activos con cierto rol (para avisos al personal).</summary>
    public Task<List<Guid>> UsersInRoleAsync(Domain.UserRole role, CancellationToken ct) =>
        db.Users.Where(u => u.Role == role && u.IsActive && u.DeletedAt == null).Select(u => u.Id).ToListAsync(ct);
}

/// <summary>Bitácora de acciones administrativas.</summary>
public sealed class AuditService(AppDbContext db, IHttpContextAccessor http)
{
    public void Log(string action, string entity, object? entityId, string? details = null)
    {
        var ctx = http.HttpContext;
        Guid? userId = Guid.TryParse(ctx?.User.FindFirst("sub")?.Value, out var id) ? id : null;
        db.AuditLogs.Add(new Domain.AuditLog
        {
            UserId = userId,
            Action = action,
            Entity = entity,
            EntityId = entityId?.ToString(),
            Details = details,
            Ip = ctx?.Connection.RemoteIpAddress?.ToString()
        });
    }
}

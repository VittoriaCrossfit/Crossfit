using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    AppDbContext db, ITokenService tokens, IPasswordHasher hasher, IEmailSender email,
    IOptions<AppOptions> appOptions, IWebHostEnvironment env, IFileStorage storage) : ControllerBase
{
    // Hash de referencia para igualar el tiempo de respuesta cuando el correo no existe.
    private const string DummyHash = "PBKDF2-SHA256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

    public sealed record LoginRequest([Required, EmailAddress] string Email, [Required] string Password);
    public sealed record RefreshRequest([Required] string RefreshToken);
    public sealed record ForgotPasswordRequest([Required, EmailAddress] string Email);
    public sealed record ResetPasswordRequest([Required] string Token, [Required] string NewPassword);
    public sealed record ChangePasswordRequest([Required] string CurrentPassword, [Required] string NewPassword);
    public sealed record MessageResponse(string Message, string? DevResetLink = null);

    [HttpPost("login"), AllowAnonymous, EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken ct)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == normalized && u.DeletedAt == null, ct);
        if (user is null)
        {
            hasher.Verify(request.Password, DummyHash);
            throw new AppException(401, "Correo o contraseña incorrectos.");
        }
        if (!hasher.Verify(request.Password, user.PasswordHash))
            throw new AppException(401, "Correo o contraseña incorrectos.");
        if (!user.IsActive)
            throw new AppException(403, "Tu cuenta está desactivada. Contacta a la administración del box.");

        user.LastLoginAt = DateTime.UtcNow;
        return await tokens.IssueAsync(user, ct);
    }

    [HttpPost("refresh"), AllowAnonymous, EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Refresh(RefreshRequest request, CancellationToken ct)
    {
        var result = await tokens.RefreshAsync(request.RefreshToken, ct);
        return result ?? throw new AppException(401, "Tu sesión expiró. Inicia sesión de nuevo.");
    }

    [HttpPost("logout"), AllowAnonymous]
    public async Task<IActionResult> Logout(RefreshRequest request, CancellationToken ct)
    {
        await tokens.RevokeAsync(request.RefreshToken, ct);
        return NoContent();
    }

    [HttpPost("forgot-password"), AllowAnonymous, EnableRateLimiting("auth")]
    public async Task<ActionResult<MessageResponse>> ForgotPassword(ForgotPasswordRequest request, CancellationToken ct)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == normalized && u.DeletedAt == null && u.IsActive, ct);
        string? devLink = null;
        if (user is not null)
        {
            var token = TokenHelpers.RandomToken();
            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                UserId = user.Id,
                TokenHash = TokenHelpers.Sha256(token),
                ExpiresAt = DateTime.UtcNow.AddHours(1)
            });
            await db.SaveChangesAsync(ct);

            var link = $"{appOptions.Value.WebUrl.TrimEnd('/')}/reset-password?token={Uri.EscapeDataString(token)}";
            await email.SendAsync(user.Email, $"Restablece tu contraseña — {appOptions.Value.Name}",
                EmailTemplates.ResetPassword(user.FirstName, link), ct);
            if (env.IsDevelopment()) devLink = link;
        }
        // Misma respuesta exista o no el correo (evita enumerar usuarios).
        return new MessageResponse("Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.", devLink);
    }

    [HttpPost("reset-password"), AllowAnonymous, EnableRateLimiting("auth")]
    public async Task<ActionResult<MessageResponse>> ResetPassword(ResetPasswordRequest request, CancellationToken ct)
    {
        PasswordPolicy.Validate(request.NewPassword);
        var hash = TokenHelpers.Sha256(request.Token);
        var reset = await db.PasswordResetTokens.Include(r => r.User).FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (reset?.User is null || reset.UsedAt is not null || reset.ExpiresAt < DateTime.UtcNow)
            throw new AppException(400, "El enlace no es válido o ya expiró. Solicita uno nuevo.");

        reset.UsedAt = DateTime.UtcNow;
        reset.User.PasswordHash = hasher.Hash(request.NewPassword);
        reset.User.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await tokens.RevokeAllAsync(reset.UserId, ct);
        return new MessageResponse("Contraseña actualizada. Ya puedes iniciar sesión.");
    }

    [HttpPost("change-password"), Authorize]
    public async Task<ActionResult<AuthResponse>> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == User.UserId(), ct)
                   ?? throw new AppException(404, "Usuario no encontrado.");
        if (!hasher.Verify(request.CurrentPassword, user.PasswordHash))
            throw new AppException(400, "La contraseña actual no es correcta.");
        if (request.CurrentPassword == request.NewPassword)
            throw new AppException(400, "La nueva contraseña debe ser diferente a la actual.");
        PasswordPolicy.Validate(request.NewPassword);

        user.PasswordHash = hasher.Hash(request.NewPassword);
        user.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        // Cierra las demás sesiones y entrega tokens nuevos para esta.
        await tokens.RevokeAllAsync(user.Id, ct);
        return await tokens.IssueAsync(user, ct);
    }

    [HttpGet("me"), Authorize]
    public async Task<ActionResult<UserDto>> Me(CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == User.UserId() && u.DeletedAt == null, ct)
                   ?? throw new AppException(401, "Sesión inválida.");
        return UserDto.From(user, storage);
    }
}

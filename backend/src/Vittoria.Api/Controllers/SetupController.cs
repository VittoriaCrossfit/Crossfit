using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Controllers;

/// <summary>
/// Primer uso: crear la cuenta del administrador cuando la base está vacía.
/// Requiere el código que la API escribe en su registro al arrancar (ver <see cref="FirstAdminSetup"/>).
/// </summary>
[ApiController]
[Route("api/setup")]
public sealed class SetupController(
    AppDbContext db, IPasswordHasher hasher, FirstAdminSetup setup, ILogger<SetupController> logger) : ControllerBase
{
    public sealed record SetupStatus(bool NeedsAdmin);

    public sealed record CreateAdminRequest(
        [Required] string Code,
        [Required, MaxLength(80)] string FirstName,
        [Required, MaxLength(80)] string LastName,
        [Required, EmailAddress, MaxLength(150)] string Email,
        [Required] string Password);

    [HttpGet("status"), AllowAnonymous]
    public async Task<SetupStatus> Status(CancellationToken ct) => new(!await AnyAdminAsync(ct));

    [HttpPost("admin"), AllowAnonymous, EnableRateLimiting("auth")]
    public async Task<IActionResult> CreateAdmin(CreateAdminRequest request, CancellationToken ct)
    {
        await setup.Lock.WaitAsync(ct);
        try
        {
            if (await AnyAdminAsync(ct))
                throw new AppException(409, "El administrador ya fue creado. Inicia sesión con su correo.");
            if (!setup.Matches(request.Code))
                throw new AppException(400, "El código no es correcto. Usa el que aparece en la ventana del sistema.");

            var firstName = request.FirstName.Trim();
            var lastName = request.LastName.Trim();
            if (firstName.Length == 0 || lastName.Length == 0)
                throw new AppException(400, "Escribe nombre y apellidos.");
            var email = request.Email.Trim().ToLowerInvariant();
            if (await db.Users.AnyAsync(u => u.Email == email && u.DeletedAt == null, ct))
                throw new AppException(409, "Ya existe una cuenta con ese correo.");
            PasswordPolicy.Validate(request.Password);

            db.Users.Add(new User
            {
                Email = email,
                PasswordHash = hasher.Hash(request.Password),
                FirstName = firstName,
                LastName = lastName,
                Role = UserRole.Admin
            });
            await db.SaveChangesAsync(ct);
            setup.Clear();
            logger.LogInformation("Administrador creado desde la configuración inicial: {Email}", email);
            return NoContent();
        }
        finally
        {
            setup.Lock.Release();
        }
    }

    private Task<bool> AnyAdminAsync(CancellationToken ct) =>
        db.Users.AnyAsync(u => u.Role == UserRole.Admin && u.DeletedAt == null, ct);
}

using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>Administración de usuarios y roles (solo Administrador).</summary>
[ApiController]
[Route("api/users")]
[Authorize(Roles = Roles.Admin)]
public sealed class UsersController(
    AppDbContext db, IPasswordHasher hasher, ITokenService tokens, AuditService audit,
    IFileStorage storage, IEmailSender email, IOptions<AppOptions> appOptions) : ControllerBase
{
    public sealed record CreateUserRequest(
        [Required, EmailAddress, MaxLength(150)] string Email,
        string? Password,
        [Required, MaxLength(80)] string FirstName,
        [Required, MaxLength(120)] string LastName,
        [MaxLength(30)] string? Phone,
        UserRole Role,
        Guid? BranchId,
        bool IsActive = true,
        bool SendWelcomeEmail = false,
        // Datos opcionales del atleta
        DateOnly? BirthDate = null,
        Gender? Gender = null,
        decimal? HeightCm = null,
        AthleteLevel? Level = null,
        [MaxLength(300)] string? Goal = null,
        Guid? CoachId = null,
        Guid? NutritionistId = null);

    public sealed record UpdateUserRequest(
        [Required, EmailAddress, MaxLength(150)] string Email,
        [Required, MaxLength(80)] string FirstName,
        [Required, MaxLength(120)] string LastName,
        [MaxLength(30)] string? Phone,
        Guid? BranchId,
        bool IsActive);

    public sealed record ChangeRoleRequest(UserRole Role);
    public sealed record SetPasswordRequest([Required] string NewPassword);
    public sealed record CreateUserResponse(UserDto User, string? TemporaryPassword);

    [HttpGet]
    public async Task<Paged<UserDto>> List([FromQuery] UserRole? role, [FromQuery] string? search, [FromQuery] bool? active,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default)
    {
        var q = db.Users.AsNoTracking().Where(u => u.DeletedAt == null);
        if (role is not null) q = q.Where(u => u.Role == role);
        if (active is not null) q = q.Where(u => u.IsActive == active);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim()}%";
            q = q.Where(u => EF.Functions.ILike(u.FirstName + " " + u.LastName, pattern)
                             || EF.Functions.ILike(u.Email, pattern)
                             || (u.Phone != null && EF.Functions.ILike(u.Phone, pattern)));
        }
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await q.CountAsync(ct);
        var users = await q.OrderBy(u => u.Role).ThenBy(u => u.FirstName).ThenBy(u => u.LastName)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new Paged<UserDto>(users.Select(u => UserDto.From(u, storage)).ToList(), total, page, pageSize);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<UserDto>> Get(Guid id, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id && u.DeletedAt == null, ct)
                   ?? throw new AppException(404, "Usuario no encontrado.");
        return UserDto.From(user, storage);
    }

    [HttpPost]
    public async Task<ActionResult<CreateUserResponse>> Create(CreateUserRequest request, CancellationToken ct)
    {
        var normalized = request.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email == normalized && u.DeletedAt == null, ct))
            throw new AppException(409, "Ya existe un usuario con ese correo.");
        await ValidateStaffAsync(request.CoachId, UserRole.Coach, ct);
        await ValidateStaffAsync(request.NutritionistId, UserRole.Nutritionist, ct);

        string? temporary = null;
        var password = request.Password;
        if (string.IsNullOrWhiteSpace(password))
        {
            temporary = PasswordPolicy.Generate();
            password = temporary;
        }
        else
        {
            PasswordPolicy.Validate(password);
        }

        var user = new User
        {
            Email = normalized,
            PasswordHash = hasher.Hash(password),
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim(),
            Phone = request.Phone?.Trim(),
            Role = request.Role,
            BranchId = request.BranchId,
            IsActive = request.IsActive
        };
        db.Users.Add(user);

        if (request.Role == UserRole.Athlete)
        {
            db.Athletes.Add(new Athlete
            {
                Id = user.Id,
                BirthDate = request.BirthDate,
                Gender = request.Gender,
                HeightCm = request.HeightCm,
                Level = request.Level ?? AthleteLevel.Beginner,
                Goal = request.Goal,
                CoachId = request.CoachId,
                NutritionistId = request.NutritionistId,
                CheckInCode = NewCheckInCode(),
                JoinedOn = DateOnly.FromDateTime(DateTime.UtcNow)
            });
            db.AthleteMedicalInfo.Add(new AthleteMedicalInfo { AthleteId = user.Id, UpdatedBy = User.UserId() });
        }

        audit.Log("user.create", "User", user.Id, $"{normalized} ({request.Role})");
        await db.SaveChangesAsync(ct);

        if (request.SendWelcomeEmail && temporary is not null)
            await email.SendAsync(user.Email, $"Bienvenido a {appOptions.Value.Name}",
                EmailTemplates.Welcome(user.FirstName, user.Email, temporary, appOptions.Value.WebUrl), ct);

        return CreatedAtAction(nameof(Get), new { id = user.Id }, new CreateUserResponse(UserDto.From(user, storage), temporary));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<UserDto>> Update(Guid id, UpdateUserRequest request, CancellationToken ct)
    {
        var user = await FindAsync(id, ct);
        var normalized = request.Email.Trim().ToLowerInvariant();
        if (normalized != user.Email && await db.Users.AnyAsync(u => u.Email == normalized && u.DeletedAt == null && u.Id != id, ct))
            throw new AppException(409, "Ya existe un usuario con ese correo.");
        if (id == User.UserId() && !request.IsActive)
            throw new AppException(400, "No puedes desactivar tu propia cuenta.");

        user.Email = normalized;
        user.FirstName = request.FirstName.Trim();
        user.LastName = request.LastName.Trim();
        user.Phone = request.Phone?.Trim();
        user.BranchId = request.BranchId;
        user.IsActive = request.IsActive;
        user.UpdatedAt = DateTime.UtcNow;
        audit.Log("user.update", "User", id, normalized);
        await db.SaveChangesAsync(ct);
        if (!user.IsActive) await tokens.RevokeAllAsync(id, ct);
        return UserDto.From(user, storage);
    }

    [HttpPut("{id:guid}/role")]
    public async Task<ActionResult<UserDto>> ChangeRole(Guid id, ChangeRoleRequest request, CancellationToken ct)
    {
        var user = await FindAsync(id, ct);
        if (id == User.UserId() && request.Role != UserRole.Admin)
            throw new AppException(400, "No puedes quitarte el rol de administrador a ti mismo.");

        var previous = user.Role;
        user.Role = request.Role;
        user.UpdatedAt = DateTime.UtcNow;
        if (request.Role == UserRole.Athlete && !await db.Athletes.AnyAsync(a => a.Id == id, ct))
        {
            db.Athletes.Add(new Athlete { Id = id, CheckInCode = NewCheckInCode(), JoinedOn = DateOnly.FromDateTime(DateTime.UtcNow) });
            db.AthleteMedicalInfo.Add(new AthleteMedicalInfo { AthleteId = id });
        }
        audit.Log("user.role", "User", id, $"{previous} → {request.Role}");
        await db.SaveChangesAsync(ct);
        // El rol viaja en el JWT: se cierran sesiones para que tome efecto de inmediato.
        await tokens.RevokeAllAsync(id, ct);
        return UserDto.From(user, storage);
    }

    [HttpPut("{id:guid}/password")]
    public async Task<IActionResult> SetPassword(Guid id, SetPasswordRequest request, CancellationToken ct)
    {
        var user = await FindAsync(id, ct);
        PasswordPolicy.Validate(request.NewPassword);
        user.PasswordHash = hasher.Hash(request.NewPassword);
        user.UpdatedAt = DateTime.UtcNow;
        audit.Log("user.password", "User", id);
        await db.SaveChangesAsync(ct);
        await tokens.RevokeAllAsync(id, ct);
        return NoContent();
    }

    /// <summary>Borrado lógico: se conserva el historial (pagos, resultados) y se libera el correo.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        if (id == User.UserId()) throw new AppException(400, "No puedes eliminar tu propia cuenta.");
        var user = await FindAsync(id, ct);
        user.DeletedAt = DateTime.UtcNow;
        user.IsActive = false;
        user.UpdatedAt = DateTime.UtcNow;
        audit.Log("user.delete", "User", id, user.Email);
        await db.SaveChangesAsync(ct);
        await tokens.RevokeAllAsync(id, ct);
        return NoContent();
    }

    [HttpGet("/api/audit")]
    public async Task<Paged<AuditLog>> Audit([FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);
        var total = await db.AuditLogs.CountAsync(ct);
        var items = await db.AuditLogs.AsNoTracking().OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new Paged<AuditLog>(items, total, page, pageSize);
    }

    private async Task<User> FindAsync(Guid id, CancellationToken ct) =>
        await db.Users.FirstOrDefaultAsync(u => u.Id == id && u.DeletedAt == null, ct)
        ?? throw new AppException(404, "Usuario no encontrado.");

    private async Task ValidateStaffAsync(Guid? userId, UserRole role, CancellationToken ct)
    {
        if (userId is null) return;
        if (!await db.Users.AnyAsync(u => u.Id == userId && u.Role == role && u.DeletedAt == null, ct))
            throw new AppException(400, role == UserRole.Coach ? "El coach seleccionado no existe." : "La nutrióloga seleccionada no existe.");
    }

    internal static string NewCheckInCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        var code = new char[12];
        for (var i = 0; i < code.Length; i++) code[i] = chars[RandomNumberGenerator.GetInt32(chars.Length)];
        return "VCF-" + new string(code);
    }
}

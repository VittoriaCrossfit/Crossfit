using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>Módulo de atletas: información personal, médica, resumen (tarjeta de perfil) y evolución.</summary>
[ApiController]
[Route("api/athletes")]
[Authorize]
public sealed class AthletesController(
    AppDbContext db, IGymClock clock, IFileStorage storage, AthleteMetricsService metrics, AuditService audit) : ControllerBase
{
    public sealed record AthleteListItem(
        Guid Id, string FullName, string Email, string? Phone, bool IsActive, string? AvatarUrl,
        AthleteLevel Level, string? CoachName, string? NutritionistName, DateOnly? LastAttendance,
        bool TrainingActive, DateOnly? MembershipEndDate, bool HasActiveMembership);

    public sealed record MedicalDto(string? Injuries, string? PhysicalRestrictions, string? Allergies,
        string? Medications, string? Observations, DateTime? UpdatedAt);

    public sealed record AthleteProfileDto(
        Guid Id, string FirstName, string LastName, string FullName, string Email, string? Phone, bool IsActive,
        string? AvatarUrl, DateOnly? BirthDate, int? Age, Gender? Gender, string? Address,
        string? EmergencyContactName, string? EmergencyContactPhone, string? EmergencyContactRelation,
        string? BloodType, decimal? HeightCm, AthleteLevel Level, string? Goal,
        Guid? CoachId, string? CoachName, Guid? NutritionistId, string? NutritionistName,
        string CheckInCode, DateOnly JoinedOn, MedicalDto? Medical);

    public sealed record UpdateAthleteRequest(
        [Required, MaxLength(80)] string FirstName,
        [Required, MaxLength(120)] string LastName,
        [MaxLength(30)] string? Phone,
        DateOnly? BirthDate,
        Gender? Gender,
        [MaxLength(300)] string? Address,
        [MaxLength(150)] string? EmergencyContactName,
        [MaxLength(30)] string? EmergencyContactPhone,
        [MaxLength(60)] string? EmergencyContactRelation,
        [RegularExpression("^(A|B|AB|O)[+-]$", ErrorMessage = "Tipo de sangre inválido.")] string? BloodType,
        [Range(80, 250)] decimal? HeightCm,
        AthleteLevel? Level,
        [MaxLength(300)] string? Goal,
        Guid? CoachId,
        Guid? NutritionistId);

    public sealed record UpdateMedicalRequest(
        [MaxLength(2000)] string? Injuries,
        [MaxLength(2000)] string? PhysicalRestrictions,
        [MaxLength(1000)] string? Allergies,
        [MaxLength(1000)] string? Medications,
        [MaxLength(2000)] string? Observations);

    public sealed record StaffMember(Guid Id, string FullName, UserRole Role, string? AvatarUrl);

    /// <summary>Listado para el personal. status: active (entrenó en los últimos 30 días) | inactive.</summary>
    [HttpGet, Authorize(Roles = Roles.Staff)]
    public async Task<List<AthleteListItem>> List([FromQuery] string? search, [FromQuery] AthleteLevel? level,
        [FromQuery] Guid? coachId, [FromQuery] string? status, [FromQuery] bool mine = false, CancellationToken ct = default)
    {
        var today = clock.Today;
        var since = today.AddDays(-30);
        var me = User.UserId();

        var q = db.Athletes.AsNoTracking().Where(a => a.User!.DeletedAt == null);
        if (level is not null) q = q.Where(a => a.Level == level);
        if (coachId is not null) q = q.Where(a => a.CoachId == coachId);
        if (mine && User.IsInRole(Roles.Coach)) q = q.Where(a => a.CoachId == me);
        if (mine && User.IsInRole(Roles.Nutritionist)) q = q.Where(a => a.NutritionistId == me);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim()}%";
            q = q.Where(a => EF.Functions.ILike(a.User!.FirstName + " " + a.User.LastName, pattern) || EF.Functions.ILike(a.User.Email, pattern));
        }

        var rows = await q.Select(a => new
        {
            a.Id,
            a.User!.FirstName,
            a.User.LastName,
            a.User.Email,
            a.User.Phone,
            a.User.IsActive,
            a.User.AvatarKey,
            a.Level,
            CoachName = a.Coach != null ? a.Coach.FirstName + " " + a.Coach.LastName : null,
            NutritionistName = a.Nutritionist != null ? a.Nutritionist.FirstName + " " + a.Nutritionist.LastName : null,
            LastAttendance = db.Attendances.Where(x => x.AthleteId == a.Id).Max(x => (DateOnly?)x.CheckInDate),
            MembershipEnd = db.Memberships.Where(m => m.AthleteId == a.Id && m.Status == MembershipStatus.Active && m.StartDate <= today)
                .Max(m => (DateOnly?)m.EndDate)
        }).OrderBy(a => a.FirstName).ThenBy(a => a.LastName).ToListAsync(ct);

        var list = rows.Select(r => new AthleteListItem(
            r.Id, $"{r.FirstName} {r.LastName}", r.Email, r.Phone, r.IsActive,
            r.AvatarKey is null ? null : storage.GetReadUrl(r.AvatarKey),
            r.Level, r.CoachName, r.NutritionistName, r.LastAttendance,
            r.LastAttendance is not null && r.LastAttendance >= since,
            r.MembershipEnd, r.MembershipEnd is not null && r.MembershipEnd >= today)).ToList();

        return status switch
        {
            "active" => list.Where(x => x.TrainingActive).ToList(),
            "inactive" => list.Where(x => !x.TrainingActive).ToList(),
            _ => list
        };
    }

    /// <summary>Personal del box (coaches, nutriólogas, administradores) para listas desplegables.</summary>
    [HttpGet("/api/staff"), Authorize(Roles = Roles.Staff)]
    public async Task<List<StaffMember>> Staff([FromQuery] UserRole? role, CancellationToken ct)
    {
        var q = db.Users.AsNoTracking().Where(u => u.DeletedAt == null && u.IsActive && u.Role != UserRole.Athlete);
        if (role is not null) q = q.Where(u => u.Role == role);
        var users = await q.OrderBy(u => u.FirstName).ToListAsync(ct);
        return users.Select(u => new StaffMember(u.Id, u.FullName, u.Role, u.AvatarKey is null ? null : storage.GetReadUrl(u.AvatarKey))).ToList();
    }

    [HttpGet("me"), Authorize(Roles = Roles.Athlete)]
    public Task<AthleteProfileDto> Me(CancellationToken ct) => LoadProfileAsync(User.UserId(), ct);

    [HttpGet("{id:guid}")]
    public Task<AthleteProfileDto> Get(Guid id, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        return LoadProfileAsync(id, ct);
    }

    [HttpPut("{id:guid}")]
    public async Task<AthleteProfileDto> Update(Guid id, UpdateAthleteRequest request, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        if (User.IsInRole(Roles.Nutritionist))
            throw new AppException(403, "La nutrióloga no puede modificar los datos personales del atleta.");

        var athlete = await db.Athletes.Include(a => a.User).FirstOrDefaultAsync(a => a.Id == id && a.User!.DeletedAt == null, ct)
                      ?? throw new AppException(404, "Atleta no encontrado.");
        var user = athlete.User!;
        var isStaff = User.IsStaff();

        user.FirstName = request.FirstName.Trim();
        user.LastName = request.LastName.Trim();
        user.Phone = request.Phone?.Trim();
        user.UpdatedAt = DateTime.UtcNow;
        athlete.BirthDate = request.BirthDate;
        athlete.Gender = request.Gender;
        athlete.Address = request.Address;
        athlete.EmergencyContactName = request.EmergencyContactName;
        athlete.EmergencyContactPhone = request.EmergencyContactPhone;
        athlete.EmergencyContactRelation = request.EmergencyContactRelation;
        athlete.BloodType = string.IsNullOrWhiteSpace(request.BloodType) ? null : request.BloodType.ToUpperInvariant();
        athlete.HeightCm = request.HeightCm;
        athlete.Goal = request.Goal;

        // Nivel y asignaciones solo los cambia el personal.
        if (isStaff)
        {
            if (request.Level is not null) athlete.Level = request.Level.Value;
            if (request.CoachId != athlete.CoachId)
            {
                if (request.CoachId is not null && !await db.Users.AnyAsync(u => u.Id == request.CoachId && u.Role == UserRole.Coach, ct))
                    throw new AppException(400, "El coach seleccionado no existe.");
                athlete.CoachId = request.CoachId;
            }
            if (request.NutritionistId != athlete.NutritionistId)
            {
                if (request.NutritionistId is not null && !await db.Users.AnyAsync(u => u.Id == request.NutritionistId && u.Role == UserRole.Nutritionist, ct))
                    throw new AppException(400, "La nutrióloga seleccionada no existe.");
                athlete.NutritionistId = request.NutritionistId;
            }
        }
        audit.Log("athlete.update", "Athlete", id);
        await db.SaveChangesAsync(ct);
        return await LoadProfileAsync(id, ct);
    }

    [HttpGet("{id:guid}/medical")]
    public async Task<MedicalDto> GetMedical(Guid id, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        var m = await db.AthleteMedicalInfo.AsNoTracking().FirstOrDefaultAsync(x => x.AthleteId == id, ct);
        return m is null ? new MedicalDto(null, null, null, null, null, null)
            : new MedicalDto(m.Injuries, m.PhysicalRestrictions, m.Allergies, m.Medications, m.Observations, m.UpdatedAt);
    }

    [HttpPut("{id:guid}/medical")]
    public async Task<MedicalDto> UpdateMedical(Guid id, UpdateMedicalRequest request, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        if (!await db.Athletes.AnyAsync(a => a.Id == id, ct)) throw new AppException(404, "Atleta no encontrado.");
        var m = await db.AthleteMedicalInfo.FirstOrDefaultAsync(x => x.AthleteId == id, ct);
        if (m is null)
        {
            m = new AthleteMedicalInfo { AthleteId = id };
            db.AthleteMedicalInfo.Add(m);
        }
        m.Injuries = request.Injuries;
        m.PhysicalRestrictions = request.PhysicalRestrictions;
        m.Allergies = request.Allergies;
        m.Medications = request.Medications;
        m.Observations = request.Observations;
        m.UpdatedAt = DateTime.UtcNow;
        m.UpdatedBy = User.UserId();
        audit.Log("athlete.medical", "Athlete", id);
        await db.SaveChangesAsync(ct);
        return new MedicalDto(m.Injuries, m.PhysicalRestrictions, m.Allergies, m.Medications, m.Observations, m.UpdatedAt);
    }

    /// <summary>Tarjeta de perfil: edad, estatura, peso, % grasa, objetivo, coach, nutrióloga, PRs y estadísticas.</summary>
    [HttpGet("{id:guid}/summary")]
    public Task<AthleteSummaryDto> Summary(Guid id, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        return metrics.GetSummaryAsync(id, ct);
    }

    /// <summary>Evolución mensual: asistencia, entrenamientos, PRs, peso, grasa, músculo y Harvard.</summary>
    [HttpGet("{id:guid}/evolution")]
    public Task<List<MonthPoint>> Evolution(Guid id, [FromQuery] int months = 6, CancellationToken ct = default)
    {
        User.EnsureAthleteAccess(id);
        return metrics.GetEvolutionAsync(id, months, ct);
    }

    [HttpPost("{id:guid}/check-in-code")]
    public async Task<object> RegenerateCheckInCode(Guid id, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        var athlete = await db.Athletes.FirstOrDefaultAsync(a => a.Id == id, ct) ?? throw new AppException(404, "Atleta no encontrado.");
        athlete.CheckInCode = UsersController.NewCheckInCode();
        audit.Log("athlete.qr", "Athlete", id);
        await db.SaveChangesAsync(ct);
        return new { checkInCode = athlete.CheckInCode };
    }

    [HttpPost("{id:guid}/avatar")]
    [RequestSizeLimit(12 * 1024 * 1024)]
    public async Task<object> UploadAvatar(Guid id, IFormFile file, CancellationToken ct)
    {
        User.EnsureAthleteAccess(id);
        UploadRules.EnsureImage(file, 5);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw new AppException(404, "Usuario no encontrado.");
        await using var stream = file.OpenReadStream();
        var key = await storage.SaveAsync(stream, file.FileName, file.ContentType, "avatars", ct);
        if (user.AvatarKey is not null) await storage.DeleteAsync(user.AvatarKey, ct);
        user.AvatarKey = key;
        user.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return new { avatarUrl = storage.GetReadUrl(key) };
    }

    private async Task<AthleteProfileDto> LoadProfileAsync(Guid id, CancellationToken ct)
    {
        var a = await db.Athletes.AsNoTracking()
            .Include(x => x.User).Include(x => x.Coach).Include(x => x.Nutritionist).Include(x => x.MedicalInfo)
            .FirstOrDefaultAsync(x => x.Id == id && x.User!.DeletedAt == null, ct)
            ?? throw new AppException(404, "Atleta no encontrado.");
        var u = a.User!;
        var m = a.MedicalInfo;
        return new AthleteProfileDto(
            a.Id, u.FirstName, u.LastName, u.FullName, u.Email, u.Phone, u.IsActive,
            u.AvatarKey is null ? null : storage.GetReadUrl(u.AvatarKey),
            a.BirthDate, AthleteMetricsService.Age(a.BirthDate, clock.Today), a.Gender, a.Address,
            a.EmergencyContactName, a.EmergencyContactPhone, a.EmergencyContactRelation,
            a.BloodType, a.HeightCm, a.Level, a.Goal,
            a.CoachId, a.Coach?.FullName, a.NutritionistId, a.Nutritionist?.FullName,
            a.CheckInCode, a.JoinedOn,
            m is null ? null : new MedicalDto(m.Injuries, m.PhysicalRestrictions, m.Allergies, m.Medications, m.Observations, m.UpdatedAt));
    }
}

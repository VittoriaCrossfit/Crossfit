using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Gestión de sucursales (Administrador).</summary>
[ApiController]
[Route("api/branches")]
[Authorize]
public sealed class BranchesController(AppDbContext db, AuditService audit) : ControllerBase
{
    public sealed record BranchDto(Guid Id, string Name, string? Address, string? Phone, string? Email, bool IsActive, string? CheckInQr);

    public sealed record SaveBranchRequest(
        [Required, MaxLength(120)] string Name,
        [MaxLength(300)] string? Address,
        [MaxLength(30)] string? Phone,
        [EmailAddress, MaxLength(150)] string? Email,
        bool IsActive = true);

    /// <summary>Contenido del QR que se imprime en la entrada para el auto check-in desde la app.</summary>
    public static string CheckInPayload(Branch b) => $"VCF-CHECKIN:{b.Id}:{b.CheckinSecret}";

    [HttpGet]
    public async Task<List<BranchDto>> List(CancellationToken ct)
    {
        var isAdmin = User.IsInRole(Roles.Admin);
        var branches = await db.Branches.AsNoTracking().OrderBy(b => b.Name).ToListAsync(ct);
        return branches.Select(b => ToDto(b, isAdmin)).ToList();
    }

    [HttpPost, Authorize(Roles = Roles.Admin)]
    public async Task<BranchDto> Create(SaveBranchRequest request, CancellationToken ct)
    {
        var branch = new Branch();
        Apply(branch, request);
        db.Branches.Add(branch);
        audit.Log("branch.create", "Branch", branch.Id, branch.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(branch, true);
    }

    [HttpPut("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<BranchDto> Update(Guid id, SaveBranchRequest request, CancellationToken ct)
    {
        var branch = await db.Branches.FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new AppException(404, "Sucursal no encontrada.");
        Apply(branch, request);
        audit.Log("branch.update", "Branch", id, branch.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(branch, true);
    }

    /// <summary>Genera un secreto nuevo: los QR impresos anteriores dejan de funcionar.</summary>
    [HttpPost("{id:guid}/rotate-qr"), Authorize(Roles = Roles.Admin)]
    public async Task<BranchDto> RotateQr(Guid id, CancellationToken ct)
    {
        var branch = await db.Branches.FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new AppException(404, "Sucursal no encontrada.");
        branch.CheckinSecret = Guid.NewGuid().ToString("N");
        audit.Log("branch.rotate-qr", "Branch", id);
        await db.SaveChangesAsync(ct);
        return ToDto(branch, true);
    }

    [HttpDelete("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var branch = await db.Branches.FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw new AppException(404, "Sucursal no encontrada.");
        // Si tiene historial solo se desactiva.
        var inUse = await db.ClassSessions.AnyAsync(s => s.BranchId == id, ct) || await db.Attendances.AnyAsync(a => a.BranchId == id, ct);
        if (inUse) branch.IsActive = false;
        else db.Branches.Remove(branch);
        audit.Log("branch.delete", "Branch", id, inUse ? "desactivada" : "eliminada");
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static void Apply(Branch b, SaveBranchRequest r)
    {
        b.Name = r.Name.Trim();
        b.Address = r.Address;
        b.Phone = r.Phone;
        b.Email = r.Email;
        b.IsActive = r.IsActive;
    }

    private static BranchDto ToDto(Branch b, bool includeQr) =>
        new(b.Id, b.Name, b.Address, b.Phone, b.Email, b.IsActive, includeQr ? CheckInPayload(b) : null);
}

/// <summary>Horarios semanales que generan las clases (Administrador).</summary>
[ApiController]
[Route("api/schedules")]
[Authorize]
public sealed class SchedulesController(AppDbContext db, IGymClock clock, AuditService audit) : ControllerBase
{
    public sealed record ScheduleDto(Guid Id, Guid BranchId, string BranchName, string Name, int DayOfWeek,
        TimeOnly StartTime, TimeOnly EndTime, int Capacity, Guid? CoachId, string? CoachName, bool IsActive);

    public sealed record SaveScheduleRequest(
        Guid BranchId,
        [Required, MaxLength(80)] string Name,
        [Range(0, 6)] int DayOfWeek,
        TimeOnly StartTime,
        TimeOnly EndTime,
        [Range(1, 200)] int Capacity,
        Guid? CoachId,
        bool IsActive = true);

    [HttpGet]
    public async Task<List<ScheduleDto>> List([FromQuery] Guid? branchId, CancellationToken ct)
    {
        var q = db.ClassSchedules.AsNoTracking().Include(s => s.Branch).Include(s => s.Coach).AsQueryable();
        if (branchId is not null) q = q.Where(s => s.BranchId == branchId);
        if (!User.IsInRole(Roles.Admin)) q = q.Where(s => s.IsActive);
        var list = await q.OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime).ToListAsync(ct);
        return list.Select(ToDto).ToList();
    }

    [HttpPost, Authorize(Roles = Roles.Admin)]
    public async Task<ScheduleDto> Create(SaveScheduleRequest request, CancellationToken ct)
    {
        await ValidateAsync(request, ct);
        var s = new ClassSchedule();
        Apply(s, request);
        db.ClassSchedules.Add(s);
        audit.Log("schedule.create", "ClassSchedule", s.Id, $"{request.DayOfWeek} {request.StartTime}");
        await db.SaveChangesAsync(ct);
        return await GetDtoAsync(s.Id, ct);
    }

    [HttpPut("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<ScheduleDto> Update(Guid id, SaveScheduleRequest request, CancellationToken ct)
    {
        await ValidateAsync(request, ct);
        var s = await db.ClassSchedules.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Horario no encontrado.");
        var dayChanged = s.DayOfWeek != request.DayOfWeek;
        Apply(s, request);

        // Actualiza las clases futuras ya generadas de este horario.
        var today = clock.Today;
        var future = await db.ClassSessions.Include(x => x.Reservations)
            .Where(x => x.ScheduleId == id && x.Date > today && x.Status == SessionStatus.Scheduled).ToListAsync(ct);
        foreach (var session in future)
        {
            if (dayChanged || !s.IsActive)
            {
                // Si cambió el día o se desactivó: se eliminan las clases futuras sin reservaciones.
                if (session.Reservations.All(r => r.Status == ReservationStatus.Cancelled)) db.ClassSessions.Remove(session);
                continue;
            }
            session.Name = s.Name;
            session.StartTime = s.StartTime;
            session.EndTime = s.EndTime;
            session.Capacity = Math.Max(s.Capacity, session.Reservations.Count(r => r.Status == ReservationStatus.Confirmed));
            session.CoachId = s.CoachId;
            session.BranchId = s.BranchId;
        }
        audit.Log("schedule.update", "ClassSchedule", id);
        await db.SaveChangesAsync(ct);
        return await GetDtoAsync(id, ct);
    }

    [HttpDelete("{id:guid}"), Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var s = await db.ClassSchedules.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Horario no encontrado.");
        s.IsActive = false;
        var today = clock.Today;
        var future = await db.ClassSessions.Include(x => x.Reservations)
            .Where(x => x.ScheduleId == id && x.Date > today).ToListAsync(ct);
        foreach (var session in future.Where(f => f.Reservations.All(r => r.Status == ReservationStatus.Cancelled)))
            db.ClassSessions.Remove(session);
        audit.Log("schedule.delete", "ClassSchedule", id);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task ValidateAsync(SaveScheduleRequest r, CancellationToken ct)
    {
        if (r.EndTime <= r.StartTime) throw new AppException(400, "La hora de fin debe ser posterior a la de inicio.");
        if (!await db.Branches.AnyAsync(b => b.Id == r.BranchId, ct)) throw new AppException(400, "La sucursal no existe.");
        if (r.CoachId is not null && !await db.Users.AnyAsync(u => u.Id == r.CoachId && u.Role == UserRole.Coach, ct))
            throw new AppException(400, "El coach seleccionado no existe.");
    }

    private static void Apply(ClassSchedule s, SaveScheduleRequest r)
    {
        s.BranchId = r.BranchId;
        s.Name = r.Name.Trim();
        s.DayOfWeek = r.DayOfWeek;
        s.StartTime = r.StartTime;
        s.EndTime = r.EndTime;
        s.Capacity = r.Capacity;
        s.CoachId = r.CoachId;
        s.IsActive = r.IsActive;
    }

    private async Task<ScheduleDto> GetDtoAsync(Guid id, CancellationToken ct)
    {
        var s = await db.ClassSchedules.AsNoTracking().Include(x => x.Branch).Include(x => x.Coach).FirstAsync(x => x.Id == id, ct);
        return ToDto(s);
    }

    private static ScheduleDto ToDto(ClassSchedule s) => new(s.Id, s.BranchId, s.Branch?.Name ?? "", s.Name, s.DayOfWeek,
        s.StartTime, s.EndTime, s.Capacity, s.CoachId, s.Coach?.FullName, s.IsActive);
}

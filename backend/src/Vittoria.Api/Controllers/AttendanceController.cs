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

/// <summary>Módulo de asistencia: check-in por QR (kiosco o auto check-in) y manual, historial e indicadores.</summary>
[ApiController]
[Route("api/attendance")]
[Authorize]
public sealed class AttendanceController(
    AppDbContext db, IGymClock clock, IFileStorage storage, AthleteMetricsService metrics, MembershipService memberships) : ControllerBase
{
    public sealed record AttendanceDto(Guid Id, Guid AthleteId, string AthleteName, DateOnly Date, TimeOnly Time,
        CheckInMethod Method, Guid? SessionId, string? ClassName);

    public sealed record CheckInResult(AttendanceDto Attendance, bool AlreadyRegistered, string? AvatarUrl,
        MembershipBrief? Membership, bool MembershipOk, string Message);

    public sealed record QrCheckInRequest([Required, MaxLength(200)] string Code);
    public sealed record ManualCheckInRequest(Guid AthleteId, DateOnly? Date, TimeOnly? Time, Guid? SessionId);

    /// <summary>Kiosco / recepción: el personal escanea el QR personal del atleta.</summary>
    [HttpPost("check-in/qr"), Authorize(Roles = Roles.Staff)]
    public async Task<CheckInResult> QrCheckIn(QrCheckInRequest request, CancellationToken ct)
    {
        var code = request.Code.Trim();
        var athlete = await db.Athletes.AsNoTracking().Include(a => a.User)
            .FirstOrDefaultAsync(a => a.CheckInCode == code, ct)
            ?? throw new AppException(404, "Código QR no reconocido.");
        if (athlete.User is null || !athlete.User.IsActive || athlete.User.DeletedAt is not null)
            throw new AppException(400, "El atleta está inactivo.");
        return await RegisterAsync(athlete, clock.Today, clock.TimeOfDay, null, CheckInMethod.QR, User.UserId(), null, ct);
    }

    /// <summary>Auto check-in: el atleta escanea con la app el QR impreso en la entrada del box.</summary>
    [HttpPost("check-in/self"), Authorize(Roles = Roles.Athlete)]
    public async Task<CheckInResult> SelfCheckIn(QrCheckInRequest request, CancellationToken ct)
    {
        // Formato: VCF-CHECKIN:{branchId}:{secret}
        var parts = request.Code.Trim().Split(':');
        if (parts.Length != 3 || parts[0] != "VCF-CHECKIN" || !Guid.TryParse(parts[1], out var branchId))
            throw new AppException(400, "Este QR no es de check-in de Vittoria.");
        var branch = await db.Branches.AsNoTracking().FirstOrDefaultAsync(b => b.Id == branchId && b.IsActive, ct);
        if (branch is null || branch.CheckinSecret != parts[2])
            throw new AppException(400, "El QR de check-in no es válido o fue reemplazado.");

        var me = User.UserId();
        var athlete = await db.Athletes.AsNoTracking().Include(a => a.User).FirstAsync(a => a.Id == me, ct);
        return await RegisterAsync(athlete, clock.Today, clock.TimeOfDay, branch.Id, CheckInMethod.QR, me, null, ct);
    }

    [HttpPost("check-in/manual"), Authorize(Roles = Roles.Staff)]
    public async Task<CheckInResult> ManualCheckIn(ManualCheckInRequest request, CancellationToken ct)
    {
        var athlete = await db.Athletes.AsNoTracking().Include(a => a.User)
            .FirstOrDefaultAsync(a => a.Id == request.AthleteId && a.User!.DeletedAt == null, ct)
            ?? throw new AppException(404, "Atleta no encontrado.");
        var date = request.Date ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "No se puede registrar asistencia en una fecha futura.");
        return await RegisterAsync(athlete, date, request.Time ?? clock.TimeOfDay, null, CheckInMethod.Manual, User.UserId(), request.SessionId, ct);
    }

    [HttpGet]
    public async Task<List<AttendanceDto>> List([FromQuery] Guid? athleteId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var start = from ?? clock.Today.AddDays(-90);
        var end = to ?? clock.Today;
        return await Query(a => a.AthleteId == id && a.CheckInDate >= start && a.CheckInDate <= end).Take(500).ToListAsync(ct);
    }

    [HttpGet("today"), Authorize(Roles = Roles.Staff)]
    public async Task<List<AttendanceDto>> Today([FromQuery] DateOnly? date, CancellationToken ct)
    {
        var day = date ?? clock.Today;
        return await Query(a => a.CheckInDate == day).ToListAsync(ct);
    }

    /// <summary>Indicadores: asistencia semanal, mensual, anual, racha y serie de 12 semanas.</summary>
    [HttpGet("stats")]
    public Task<AttendanceStatsDto> Stats([FromQuery] Guid? athleteId, CancellationToken ct) =>
        metrics.GetAttendanceStatsAsync(User.ResolveAthleteId(athleteId), ct);

    [HttpDelete("{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var row = await db.Attendances.FirstOrDefaultAsync(a => a.Id == id, ct) ?? throw new AppException(404, "Asistencia no encontrada.");
        db.Attendances.Remove(row);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>El filtro y el orden se aplican sobre la entidad (EF no traduce filtros sobre el DTO).</summary>
    private IQueryable<AttendanceDto> Query(System.Linq.Expressions.Expression<Func<Attendance, bool>> filter) =>
        from a in db.Attendances.AsNoTracking().Where(filter)
        join u in db.Users on a.AthleteId equals u.Id
        join s in db.ClassSessions on a.SessionId equals (Guid?)s.Id into sessions
        from s in sessions.DefaultIfEmpty()
        orderby a.CheckInDate descending, a.CheckInTime descending
        select new AttendanceDto(a.Id, a.AthleteId, u.FirstName + " " + u.LastName, a.CheckInDate, a.CheckInTime, a.Method,
            a.SessionId, s != null ? s.Name : null);

    private async Task<CheckInResult> RegisterAsync(Athlete athlete, DateOnly date, TimeOnly time, Guid? branchId,
        CheckInMethod method, Guid registeredBy, Guid? sessionId, CancellationToken ct)
    {
        var name = athlete.User!.FullName;
        var avatar = athlete.User.AvatarKey is null ? null : storage.GetReadUrl(athlete.User.AvatarKey);
        var membership = await metrics.GetCurrentMembershipAsync(athlete.Id, ct);
        var membershipOk = await memberships.HasActiveMembershipAsync(athlete.Id, date, ct);

        // Evita duplicados: misma persona, mismo día, menos de 60 minutos de diferencia.
        var sameDay = await db.Attendances.AsNoTracking().Where(a => a.AthleteId == athlete.Id && a.CheckInDate == date).ToListAsync(ct);
        var duplicate = sameDay.FirstOrDefault(a => Math.Abs(a.CheckInTime.ToTimeSpan().TotalMinutes - time.ToTimeSpan().TotalMinutes) < 60);
        if (duplicate is not null)
        {
            var dto = new AttendanceDto(duplicate.Id, athlete.Id, name, duplicate.CheckInDate, duplicate.CheckInTime, duplicate.Method, duplicate.SessionId, null);
            return new CheckInResult(dto, true, avatar, membership, membershipOk, $"{athlete.User.FirstName} ya tenía registrada su asistencia.");
        }

        // Asocia la clase: primero la reservación confirmada del atleta, luego cualquier clase en curso.
        if (sessionId is null)
        {
            var window = await db.ClassSessions.AsNoTracking()
                .Where(s => s.Date == date && s.Status == SessionStatus.Scheduled)
                .Select(s => new { s.Id, s.BranchId, s.StartTime, s.EndTime, Reserved = s.Reservations.Any(r => r.AthleteId == athlete.Id && r.Status == ReservationStatus.Confirmed) })
                .ToListAsync(ct);
            var candidates = window.Where(s => time >= s.StartTime.AddMinutes(-30) && time <= s.EndTime).ToList();
            var match = candidates.OrderByDescending(s => s.Reserved).ThenBy(s => s.StartTime).FirstOrDefault();
            if (match is not null)
            {
                sessionId = match.Id;
                branchId ??= match.BranchId;
            }
        }
        branchId ??= athlete.User.BranchId;

        var attendance = new Attendance
        {
            AthleteId = athlete.Id,
            BranchId = branchId,
            SessionId = sessionId,
            CheckInDate = date,
            CheckInTime = new TimeOnly(time.Hour, time.Minute, time.Second),
            Method = method,
            RegisteredBy = registeredBy
        };
        db.Attendances.Add(attendance);
        await db.SaveChangesAsync(ct);

        var message = membershipOk
            ? $"¡Bienvenido, {athlete.User.FirstName}! Asistencia registrada."
            : $"Asistencia registrada para {athlete.User.FirstName}, pero su membresía no está vigente.";
        return new CheckInResult(
            new AttendanceDto(attendance.Id, athlete.Id, name, attendance.CheckInDate, attendance.CheckInTime, method, sessionId, null),
            false, avatar, membership, membershipOk, message);
    }
}

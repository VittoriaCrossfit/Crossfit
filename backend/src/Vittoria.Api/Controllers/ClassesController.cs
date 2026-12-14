using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>Módulo de clases: calendario, reservaciones, cancelaciones y lista de espera.</summary>
[ApiController]
[Route("api")]
[Authorize]
public sealed class ClassesController(AppDbContext db, IGymClock clock, ClassService classes, IFileStorage storage) : ControllerBase
{
    public sealed record MyReservation(Guid Id, ReservationStatus Status, int? WaitlistPosition);

    public sealed record SessionDto(
        Guid Id, DateOnly Date, TimeOnly StartTime, TimeOnly EndTime, string Name, Guid BranchId, string BranchName,
        Guid? CoachId, string? CoachName, int Capacity, int Confirmed, int Waitlist, SessionStatus Status,
        bool IsPast, MyReservation? MyReservation);

    public sealed record ReservationDto(
        Guid Id, Guid SessionId, DateOnly Date, TimeOnly StartTime, TimeOnly EndTime, string ClassName,
        Guid AthleteId, string AthleteName, ReservationStatus Status, int? WaitlistPosition, DateTime CreatedAt);

    public sealed record RosterItem(Guid ReservationId, Guid AthleteId, string AthleteName, string? AvatarUrl,
        ReservationStatus Status, int? WaitlistPosition, bool CheckedIn);

    public sealed record ReserveRequest(Guid? AthleteId);

    [HttpGet("classes")]
    public async Task<List<SessionDto>> List([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] Guid? branchId, CancellationToken ct)
    {
        var start = from ?? clock.Today;
        var end = to ?? start.AddDays(6);
        if (end < start) (start, end) = (end, start);
        if (end.DayNumber - start.DayNumber > 31) end = start.AddDays(31);
        await classes.EnsureSessionsAsync(start, end, ct);

        var now = clock.LocalNow;
        var q = db.ClassSessions.AsNoTracking().Where(s => s.Date >= start && s.Date <= end);
        if (branchId is not null) q = q.Where(s => s.BranchId == branchId);

        var rows = await q.OrderBy(s => s.Date).ThenBy(s => s.StartTime).Select(s => new
        {
            s.Id, s.Date, s.StartTime, s.EndTime, s.Name, s.BranchId,
            BranchName = s.Branch!.Name,
            s.CoachId,
            CoachName = s.Coach != null ? s.Coach.FirstName + " " + s.Coach.LastName : null,
            s.Capacity, s.Status,
            Confirmed = s.Reservations.Count(r => r.Status == ReservationStatus.Confirmed),
            Waitlist = s.Reservations.Count(r => r.Status == ReservationStatus.Pending)
        }).ToListAsync(ct);

        var mine = new Dictionary<Guid, MyReservation>();
        if (User.IsAthlete())
        {
            var me = User.UserId();
            var ids = rows.Select(r => r.Id).ToList();
            mine = await db.Reservations.AsNoTracking()
                .Where(r => r.AthleteId == me && ids.Contains(r.SessionId) && r.Status != ReservationStatus.Cancelled)
                .ToDictionaryAsync(r => r.SessionId, r => new MyReservation(r.Id, r.Status, r.WaitlistPosition), ct);
        }

        return rows.Select(s => new SessionDto(s.Id, s.Date, s.StartTime, s.EndTime, s.Name, s.BranchId, s.BranchName,
            s.CoachId, s.CoachName, s.Capacity, s.Confirmed, s.Waitlist, s.Status,
            s.Date.ToDateTime(s.StartTime) <= now, mine.GetValueOrDefault(s.Id))).ToList();
    }

    /// <summary>Reserva un lugar. Si la clase está llena queda en lista de espera (estado Pendiente).</summary>
    [HttpPost("classes/{sessionId:guid}/reserve")]
    public async Task<ReservationDto> Reserve(Guid sessionId, ReserveRequest? request, CancellationToken ct)
    {
        var byStaff = User.IsInRole(Roles.Admin) || User.IsInRole(Roles.Coach);
        Guid athleteId;
        if (User.IsAthlete()) athleteId = User.UserId();
        else if (byStaff) athleteId = request?.AthleteId ?? throw new AppException(400, "Indica el atleta a reservar.");
        else throw new AppException(403, "Solo atletas, coaches o administración pueden reservar.");

        var reservation = await classes.ReserveAsync(sessionId, athleteId, byStaff, ct);
        return await GetDtoAsync(reservation.Id, ct);
    }

    [HttpPost("reservations/{id:guid}/cancel")]
    public async Task<ReservationDto> Cancel(Guid id, CancellationToken ct)
    {
        var byStaff = User.IsInRole(Roles.Admin) || User.IsInRole(Roles.Coach);
        var reservation = await classes.CancelReservationAsync(id, User.UserId(), byStaff, ct);
        return await GetDtoAsync(reservation.Id, ct);
    }

    [HttpGet("reservations")]
    public async Task<List<ReservationDto>> MyReservations([FromQuery] Guid? athleteId, [FromQuery] bool upcoming = true, CancellationToken ct = default)
    {
        var id = User.ResolveAthleteId(athleteId);
        var today = clock.Today;
        var q = db.Reservations.AsNoTracking().Include(r => r.Session).Include(r => r.Athlete).ThenInclude(a => a!.User)
            .Where(r => r.AthleteId == id);
        q = upcoming
            ? q.Where(r => r.Session!.Date >= today && r.Status != ReservationStatus.Cancelled)
            : q.Where(r => r.Session!.Date >= today.AddDays(-90));
        var list = await q.OrderBy(r => r.Session!.Date).ThenBy(r => r.Session!.StartTime).Take(100).ToListAsync(ct);
        return list.Select(ToDto).ToList();
    }

    [HttpGet("classes/{sessionId:guid}/roster"), Authorize(Roles = Roles.Staff)]
    public async Task<List<RosterItem>> Roster(Guid sessionId, CancellationToken ct)
    {
        var session = await db.ClassSessions.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sessionId, ct)
                      ?? throw new AppException(404, "Clase no encontrada.");
        var reservations = await db.Reservations.AsNoTracking().Include(r => r.Athlete).ThenInclude(a => a!.User)
            .Where(r => r.SessionId == sessionId && r.Status != ReservationStatus.Cancelled)
            .OrderBy(r => r.Status).ThenBy(r => r.WaitlistPosition).ThenBy(r => r.CreatedAt)
            .ToListAsync(ct);
        var athleteIds = reservations.Select(r => r.AthleteId).ToList();
        var checkedIn = (await db.Attendances.AsNoTracking()
                .Where(a => a.CheckInDate == session.Date && athleteIds.Contains(a.AthleteId))
                .Select(a => a.AthleteId).ToListAsync(ct))
            .ToHashSet();
        return reservations.Select(r =>
        {
            var u = r.Athlete!.User!;
            return new RosterItem(r.Id, r.AthleteId, u.FullName, u.AvatarKey is null ? null : storage.GetReadUrl(u.AvatarKey),
                r.Status, r.WaitlistPosition, checkedIn.Contains(r.AthleteId));
        }).ToList();
    }

    [HttpPost("classes/{sessionId:guid}/cancel"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<IActionResult> CancelSession(Guid sessionId, CancellationToken ct)
    {
        await classes.CancelSessionAsync(sessionId, ct);
        return NoContent();
    }

    private async Task<ReservationDto> GetDtoAsync(Guid id, CancellationToken ct)
    {
        var r = await db.Reservations.AsNoTracking().Include(x => x.Session).Include(x => x.Athlete).ThenInclude(a => a!.User)
            .FirstAsync(x => x.Id == id, ct);
        return ToDto(r);
    }

    private static ReservationDto ToDto(Reservation r) => new(
        r.Id, r.SessionId, r.Session!.Date, r.Session.StartTime, r.Session.EndTime, r.Session.Name,
        r.AthleteId, r.Athlete?.User?.FullName ?? "", r.Status, r.WaitlistPosition, r.CreatedAt);
}

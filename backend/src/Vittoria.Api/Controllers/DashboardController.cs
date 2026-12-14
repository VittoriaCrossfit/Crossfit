using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Controllers;

/// <summary>Dashboards por rol (Administrador, Coach, Nutrióloga y Atleta).</summary>
[ApiController]
[Route("api/dashboard")]
[Authorize]
public sealed class DashboardController(AppDbContext db, IGymClock clock, IFileStorage storage, AthleteMetricsService metrics,
    ClassService classes, IOptions<AppOptions> appOptions) : ControllerBase
{
    private static readonly string[] MonthNames = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    private static readonly string[] DayNames = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

    // ------------------------------------------------------------------ DTOs compartidos
    public sealed record AlertBrief(Guid Id, Guid? AthleteId, string? AthleteName, AlertType Type, AlertSeverity Severity,
        string Title, string Message, DateTime CreatedAt, bool IsRead);

    public sealed record ClassToday(Guid Id, TimeOnly StartTime, TimeOnly EndTime, string Name, string? CoachName,
        int Capacity, int Confirmed, int Waitlist, int CheckedIn, SessionStatus Status);

    public sealed record DayCount(DateOnly Date, string Label, int Count);
    public sealed record LabelValue(string Label, decimal Value, int Count);
    public sealed record MonthAmount(string Month, string Label, decimal Amount);

    public sealed record RecentPr(Guid Id, Guid AthleteId, string AthleteName, string Exercise, int? Reps, decimal Value,
        decimal? PreviousValue, string Unit, DateOnly AchievedOn);

    public sealed record AthleteCount(Guid AthleteId, string AthleteName, string? AvatarUrl, int Count, DateOnly? LastAttendance);

    public sealed record WodToday(Guid Id, string Name, WodType Type, string Description, int? TimeCapMinutes, WodLevel Level,
        ScoreType ScoreType, string? ExerciseName, int ResultsCount, string? MyScore);

    // ------------------------------------------------------------------ Administrador
    public sealed record AdminDashboardDto(
        int TotalAthletes, int ActiveAthletes, int InactiveAthletes, int NewAthletesThisMonth,
        int ActiveMemberships, int ExpiringSoon, int WithoutMembership,
        decimal RevenueThisMonth, decimal RevenueLastMonth, decimal PendingAmount, int PendingCount, decimal OverdueAmount, int OverdueCount,
        int CheckInsToday, int CheckInsThisWeek, double AverageDailyAttendance,
        IReadOnlyList<DayCount> AttendanceLast30Days, IReadOnlyList<LabelValue> MembershipsByPlan, IReadOnlyList<MonthAmount> Revenue,
        IReadOnlyList<ClassToday> ClassesToday, int OpenAlerts, IReadOnlyList<AlertBrief> Alerts,
        int Coaches, int Nutritionists, string Currency);

    [HttpGet("admin"), Authorize(Roles = Roles.Admin)]
    public async Task<AdminDashboardDto> Admin(CancellationToken ct)
    {
        var today = clock.Today;
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var weekStart = clock.WeekStart(today);
        var since30 = today.AddDays(-29);

        var athletes = await db.Athletes.AsNoTracking().Where(a => a.User!.DeletedAt == null && a.User.IsActive)
            .Select(a => new
            {
                a.Id,
                a.JoinedOn,
                Last = db.Attendances.Where(x => x.AthleteId == a.Id).Max(x => (DateOnly?)x.CheckInDate)
            }).ToListAsync(ct);
        var trainingActive = athletes.Count(a => a.Last is not null && a.Last >= today.AddDays(-30));

        var memberships = await db.Memberships.AsNoTracking()
            .Where(m => m.Status != MembershipStatus.Cancelled && m.EndDate >= today)
            .Select(m => new { m.AthleteId, m.StartDate, m.EndDate, m.Status, PlanName = m.Plan!.Name }).ToListAsync(ct);
        var current = memberships.Where(m => m.Status == MembershipStatus.Active && m.StartDate <= today).ToList();
        var expiring = current.Count(m => m.EndDate <= today.AddDays(7) && !memberships.Any(o => o.AthleteId == m.AthleteId && o.StartDate > m.EndDate));
        var withMembership = current.Select(m => m.AthleteId).ToHashSet();

        var payments = await PaymentWindowAsync(monthStart.AddMonths(-5), ct);
        var open = await db.Payments.AsNoTracking().Where(p => p.Status == PaymentStatus.Pending || p.Status == PaymentStatus.Overdue)
            .Select(p => new { p.Amount, p.Status }).ToListAsync(ct);

        var attendance = await db.Attendances.AsNoTracking().Where(a => a.CheckInDate >= since30 && a.CheckInDate <= today)
            .GroupBy(a => a.CheckInDate).Select(g => new { Date = g.Key, Count = g.Select(x => x.AthleteId).Distinct().Count() })
            .ToListAsync(ct);
        var byDay = attendance.ToDictionary(x => x.Date, x => x.Count);
        var series = Enumerable.Range(0, 30).Select(i => since30.AddDays(i))
            .Select(d => new DayCount(d, $"{DayNames[(int)d.DayOfWeek]} {d.Day}", byDay.GetValueOrDefault(d))).ToList();
        var trainingDays = series.Where(s => s.Count > 0).ToList();

        var revenue = Enumerable.Range(0, 6).Select(i =>
        {
            var ms = monthStart.AddMonths(i - 5);
            return new MonthAmount($"{ms.Year}-{ms.Month:00}", $"{MonthNames[ms.Month - 1]} {ms.Year % 100:00}",
                payments.Where(p => p.Date >= ms && p.Date < ms.AddMonths(1)).Sum(p => p.Amount));
        }).ToList();

        var staff = await db.Users.AsNoTracking().Where(u => u.DeletedAt == null && u.IsActive && (u.Role == UserRole.Coach || u.Role == UserRole.Nutritionist))
            .GroupBy(u => u.Role).Select(g => new { Role = g.Key, Count = g.Count() }).ToListAsync(ct);

        var (openAlerts, alerts) = await AlertsAsync([AlertAudience.Admin, AlertAudience.All, AlertAudience.Coach, AlertAudience.Nutritionist], 6, ct);

        return new AdminDashboardDto(
            athletes.Count, trainingActive, athletes.Count - trainingActive, athletes.Count(a => a.JoinedOn >= monthStart),
            withMembership.Count, expiring, athletes.Count(a => !withMembership.Contains(a.Id)),
            payments.Where(p => p.Date >= monthStart).Sum(p => p.Amount),
            payments.Where(p => p.Date >= monthStart.AddMonths(-1) && p.Date < monthStart).Sum(p => p.Amount),
            open.Where(o => o.Status == PaymentStatus.Pending).Sum(o => o.Amount), open.Count(o => o.Status == PaymentStatus.Pending),
            open.Where(o => o.Status == PaymentStatus.Overdue).Sum(o => o.Amount), open.Count(o => o.Status == PaymentStatus.Overdue),
            byDay.GetValueOrDefault(today), series.Where(s => s.Date >= weekStart).Sum(s => s.Count),
            trainingDays.Count == 0 ? 0 : Math.Round(trainingDays.Average(s => s.Count), 1),
            series,
            current.GroupBy(m => m.PlanName).Select(g => new LabelValue(g.Key, g.Count(), g.Count())).OrderByDescending(x => x.Count).ToList(),
            revenue,
            await ClassesTodayAsync(ct),
            openAlerts, alerts,
            staff.FirstOrDefault(s => s.Role == UserRole.Coach)?.Count ?? 0,
            staff.FirstOrDefault(s => s.Role == UserRole.Nutritionist)?.Count ?? 0,
            appOptions.Value.Currency);
    }

    // ------------------------------------------------------------------ Coach
    public sealed record CoachDashboardDto(
        int ActiveAthletes, int InactiveAthletes, double AverageAttendancePerWeek, int PrsThisMonth, int PendingEvaluations,
        int CheckInsToday, IReadOnlyList<WodToday> TodayWods, IReadOnlyList<ClassToday> ClassesToday, IReadOnlyList<RecentPr> RecentPrs,
        IReadOnlyList<AthleteCount> TopAttendance, IReadOnlyList<AthleteCount> Inactive, IReadOnlyList<WeekPoint> WeeklyAttendance,
        int OpenAlerts, IReadOnlyList<AlertBrief> Alerts);

    [HttpGet("coach"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<CoachDashboardDto> Coach(CancellationToken ct)
    {
        var today = clock.Today;
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var weekStart = clock.WeekStart(today);
        var seriesStart = weekStart.AddDays(-7 * 11);
        var evalLimit = today.AddDays(-appOptions.Value.PhysicalEvaluationEveryDays);

        var athletes = await db.Athletes.AsNoTracking().Where(a => a.User!.DeletedAt == null && a.User.IsActive)
            .Select(a => new
            {
                a.Id,
                Name = a.User!.FirstName + " " + a.User.LastName,
                a.User.AvatarKey,
                a.JoinedOn,
                Last = db.Attendances.Where(x => x.AthleteId == a.Id).Max(x => (DateOnly?)x.CheckInDate),
                LastEval = db.HarvardTests.Where(h => h.AthleteId == a.Id).Max(h => (DateOnly?)h.TestDate),
                LastMaxRep = db.MaxRepTests.Where(t => t.AthleteId == a.Id).Max(t => (DateOnly?)t.TestDate)
            }).ToListAsync(ct);

        var attendance = await db.Attendances.AsNoTracking().Where(a => a.CheckInDate >= seriesStart && a.CheckInDate <= today)
            .Select(a => new { a.AthleteId, a.CheckInDate }).Distinct().ToListAsync(ct);

        var active = athletes.Where(a => a.Last is not null && a.Last >= today.AddDays(-30)).ToList();
        var weekly = Enumerable.Range(0, 12).Select(i =>
        {
            var ws = seriesStart.AddDays(7 * i);
            return new WeekPoint(ws, $"{ws.Day} {MonthNames[ws.Month - 1]}", attendance.Count(x => x.CheckInDate >= ws && x.CheckInDate <= ws.AddDays(6)));
        }).ToList();

        // Promedio de asistencias por atleta activo por semana (últimas 4 semanas completas).
        var last4Start = weekStart.AddDays(-28);
        var last4 = attendance.Count(x => x.CheckInDate >= last4Start && x.CheckInDate < weekStart);
        var avgPerWeek = active.Count == 0 ? 0 : Math.Round(last4 / 4.0 / active.Count, 1);

        var monthCounts = attendance.Where(x => x.CheckInDate >= today.AddDays(-29)).GroupBy(x => x.AthleteId)
            .ToDictionary(g => g.Key, g => g.Count());
        var top = athletes.Where(a => monthCounts.ContainsKey(a.Id))
            .OrderByDescending(a => monthCounts[a.Id]).ThenBy(a => a.Name).Take(5)
            .Select(a => new AthleteCount(a.Id, a.Name, Avatar(a.AvatarKey), monthCounts[a.Id], a.Last)).ToList();
        var inactive = athletes.Where(a => a.Last is null || a.Last < today.AddDays(-14))
            .OrderBy(a => a.Last ?? DateOnly.MinValue).Take(8)
            .Select(a => new AthleteCount(a.Id, a.Name, Avatar(a.AvatarKey), a.Last is null ? 0 : today.DayNumber - a.Last.Value.DayNumber, a.Last))
            .ToList();

        var pending = athletes.Count(a =>
        {
            var last = a.LastEval > a.LastMaxRep || a.LastMaxRep is null ? a.LastEval : a.LastMaxRep;
            return last is null ? today.DayNumber - a.JoinedOn.DayNumber >= 7 : last < evalLimit;
        });

        var prsThisMonth = await db.PersonalRecords.CountAsync(p => p.AchievedOn >= monthStart && p.AchievedOn <= today, ct);
        var recentPrs = await RecentPrsAsync(10, ct);
        var checkInsToday = await db.Attendances.Where(a => a.CheckInDate == today).Select(a => a.AthleteId).Distinct().CountAsync(ct);
        var (openAlerts, alerts) = await AlertsAsync([AlertAudience.Coach, AlertAudience.All], 6, ct);

        return new CoachDashboardDto(active.Count, athletes.Count - active.Count, avgPerWeek, prsThisMonth, pending, checkInsToday,
            await WodsTodayAsync(null, ct), await ClassesTodayAsync(ct), recentPrs, top, inactive, weekly, openAlerts, alerts);
    }

    // ------------------------------------------------------------------ Nutrióloga
    public sealed record BodyChange(Guid AthleteId, string AthleteName, string? AvatarUrl, DateOnly From, DateOnly To,
        decimal WeightFrom, decimal WeightTo, decimal? FatFrom, decimal? FatTo, decimal? MuscleFrom, decimal? MuscleTo);

    public sealed record PendingBrief(Guid AthleteId, string AthleteName, DateOnly? LastEvaluation, int? DaysSince);

    public sealed record NutritionistDashboardDto(
        int AthletesWithPlan, int AssignedToMe, int PendingEvaluations, int EvaluationsThisMonth,
        decimal? AverageWeightChange, decimal? AverageFatChange, decimal? AverageMuscleChange,
        int ImprovingFat, int WorseningFat, IReadOnlyList<BodyChange> Changes, IReadOnlyList<PendingBrief> Pending,
        IReadOnlyList<DayCount> EvaluationsByWeek, int OpenAlerts, IReadOnlyList<AlertBrief> Alerts);

    [HttpGet("nutritionist"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<NutritionistDashboardDto> Nutritionist(CancellationToken ct)
    {
        var today = clock.Today;
        var me = User.UserId();
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var evalLimit = today.AddDays(-appOptions.Value.BodyEvaluationEveryDays);

        var athletes = await db.Athletes.AsNoTracking().Where(a => a.User!.DeletedAt == null && a.User.IsActive)
            .Select(a => new
            {
                a.Id,
                Name = a.User!.FirstName + " " + a.User.LastName,
                a.User.AvatarKey,
                a.NutritionistId,
                HasPlan = db.Memberships.Any(m => m.AthleteId == a.Id && m.Status == MembershipStatus.Active
                                                  && m.StartDate <= today && m.EndDate >= today && m.Plan!.IncludesNutrition)
            }).ToListAsync(ct);
        var followed = athletes.Where(a => a.HasPlan || a.NutritionistId != null).ToList();
        var followedIds = followed.Select(a => a.Id).ToList();

        var evals = await db.BodyEvaluations.AsNoTracking().Where(e => followedIds.Contains(e.AthleteId))
            .OrderBy(e => e.EvaluationDate).ThenBy(e => e.CreatedAt)
            .Select(e => new { e.AthleteId, e.EvaluationDate, e.WeightKg, e.BodyFatPct, e.MuscleMassKg }).ToListAsync(ct);
        var byAthlete = evals.GroupBy(e => e.AthleteId).ToDictionary(g => g.Key, g => g.ToList());

        var changes = new List<BodyChange>();
        foreach (var a in followed)
        {
            if (!byAthlete.TryGetValue(a.Id, out var list) || list.Count < 2) continue;
            var prev = list[^2];
            var cur = list[^1];
            changes.Add(new BodyChange(a.Id, a.Name, Avatar(a.AvatarKey), prev.EvaluationDate, cur.EvaluationDate,
                prev.WeightKg, cur.WeightKg, prev.BodyFatPct, cur.BodyFatPct, prev.MuscleMassKg, cur.MuscleMassKg));
        }

        static decimal? Avg(IEnumerable<decimal> values)
        {
            var list = values.ToList();
            return list.Count == 0 ? null : Math.Round(list.Average(), 1);
        }
        var fatDiffs = changes.Where(c => c.FatFrom is not null && c.FatTo is not null).Select(c => c.FatTo!.Value - c.FatFrom!.Value).ToList();

        var pending = followed
            .Select(a => new { a, Last = byAthlete.TryGetValue(a.Id, out var l) ? l[^1].EvaluationDate : (DateOnly?)null })
            .Where(x => x.Last is null || x.Last < evalLimit)
            .OrderBy(x => x.Last ?? DateOnly.MinValue)
            .Select(x => new PendingBrief(x.a.Id, x.a.Name, x.Last, x.Last is null ? null : today.DayNumber - x.Last.Value.DayNumber))
            .ToList();

        var weeksStart = clock.WeekStart(today).AddDays(-7 * 7);
        var evalWeeks = Enumerable.Range(0, 8).Select(i =>
        {
            var ws = weeksStart.AddDays(7 * i);
            return new DayCount(ws, $"{ws.Day} {MonthNames[ws.Month - 1]}", evals.Count(e => e.EvaluationDate >= ws && e.EvaluationDate <= ws.AddDays(6)));
        }).ToList();

        var (openAlerts, alerts) = await AlertsAsync([AlertAudience.Nutritionist, AlertAudience.All], 6, ct);

        return new NutritionistDashboardDto(
            followed.Count, athletes.Count(a => a.NutritionistId == me), pending.Count,
            evals.Count(e => e.EvaluationDate >= monthStart),
            Avg(changes.Select(c => c.WeightTo - c.WeightFrom)),
            Avg(fatDiffs),
            Avg(changes.Where(c => c.MuscleFrom is not null && c.MuscleTo is not null).Select(c => c.MuscleTo!.Value - c.MuscleFrom!.Value)),
            fatDiffs.Count(d => d < 0), fatDiffs.Count(d => d > 0),
            changes.OrderByDescending(c => Math.Abs((c.FatTo ?? 0) - (c.FatFrom ?? 0)) + Math.Abs(c.WeightTo - c.WeightFrom) / 10).Take(10).ToList(),
            pending.Take(10).ToList(), evalWeeks, openAlerts, alerts);
    }

    // ------------------------------------------------------------------ Atleta
    public sealed record NextClassDto(Guid ReservationId, Guid SessionId, DateOnly Date, TimeOnly StartTime, TimeOnly EndTime,
        string Name, string? CoachName, ReservationStatus Status, int? WaitlistPosition);

    public sealed record AthletePrItem(string Exercise, int? Reps, decimal Value, decimal? PreviousValue, string Unit, DateOnly AchievedOn);

    public sealed record AthleteDashboardDto(
        string FirstName, string FullName, string? AvatarUrl, string LevelLabel, string? Goal,
        IReadOnlyList<WodToday> TodayWods, NextClassDto? NextClass, AttendanceStatsDto Attendance, BodyBrief? Body,
        IReadOnlyList<AthletePrItem> LatestPrs, HarvardBrief? LastHarvard, IReadOnlyList<MonthPoint> Evolution,
        MembershipBrief? Membership, int UnreadNotifications, IReadOnlyList<AlertBrief> Highlights);

    [HttpGet("athlete")]
    public async Task<AthleteDashboardDto> Athlete([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var summary = await metrics.GetSummaryAsync(id, ct);
        var today = clock.Today;
        var nowTime = clock.TimeOfDay;

        var next = await db.Reservations.AsNoTracking().Include(r => r.Session).ThenInclude(s => s!.Coach)
            .Where(r => r.AthleteId == id && r.Status != ReservationStatus.Cancelled && r.Session!.Status == SessionStatus.Scheduled
                        && (r.Session.Date > today || (r.Session.Date == today && r.Session.EndTime > nowTime)))
            .OrderBy(r => r.Session!.Date).ThenBy(r => r.Session!.StartTime)
            .FirstOrDefaultAsync(ct);

        var prs = await db.PersonalRecords.AsNoTracking().Include(p => p.Exercise).Where(p => p.AthleteId == id)
            .OrderByDescending(p => p.AchievedOn).ThenByDescending(p => p.CreatedAt).Take(5).ToListAsync(ct);

        var since = DateTime.UtcNow.AddDays(-30);
        var highlights = await db.AiAlerts.AsNoTracking()
            .Where(a => a.AthleteId == id && a.Severity == AlertSeverity.Positive && a.CreatedAt >= since)
            .OrderByDescending(a => a.CreatedAt).Take(3).ToListAsync(ct);

        var unread = User.IsAthlete() ? await db.Notifications.CountAsync(n => n.UserId == id && n.ReadAt == null, ct) : 0;

        return new AthleteDashboardDto(
            summary.FirstName, summary.FullName, summary.AvatarUrl, summary.LevelLabel, summary.Goal,
            await WodsTodayAsync(id, ct),
            next is null ? null : new NextClassDto(next.Id, next.SessionId, next.Session!.Date, next.Session.StartTime, next.Session.EndTime,
                next.Session.Name, next.Session.Coach?.FullName, next.Status, next.WaitlistPosition),
            await metrics.GetAttendanceStatsAsync(id, ct),
            summary.Body,
            prs.Select(p => new AthletePrItem(p.Exercise!.Name, p.Reps, p.Value, p.PreviousValue,
                p.Exercise.Unit == ExerciseUnit.Kg ? "kg" : "reps", p.AchievedOn)).ToList(),
            summary.LastHarvard,
            await metrics.GetEvolutionAsync(id, 6, ct),
            summary.Membership,
            unread,
            highlights.Select(a => ToBrief(a, summary.FullName)).ToList());
    }

    // ------------------------------------------------------------------ Helpers
    private string? Avatar(string? key) => key is null ? null : storage.GetReadUrl(key);

    private sealed record PaidRow(DateOnly Date, decimal Amount);

    private async Task<List<PaidRow>> PaymentWindowAsync(DateOnly from, CancellationToken ct)
    {
        var since = from.AddDays(-1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var rows = await db.Payments.AsNoTracking().Where(p => p.Status == PaymentStatus.Paid && p.PaidAt >= since)
            .Select(p => new { p.Amount, PaidAt = p.PaidAt!.Value }).ToListAsync(ct);
        return rows.Select(r => new PaidRow(DateOnly.FromDateTime(clock.ToLocal(r.PaidAt)), r.Amount)).Where(r => r.Date >= from).ToList();
    }

    private async Task<List<ClassToday>> ClassesTodayAsync(CancellationToken ct)
    {
        var today = clock.Today;
        await classes.EnsureSessionsAsync(today, today, ct);
        return await db.ClassSessions.AsNoTracking().Where(s => s.Date == today)
            .OrderBy(s => s.StartTime)
            .Select(s => new ClassToday(s.Id, s.StartTime, s.EndTime, s.Name,
                s.Coach != null ? s.Coach.FirstName + " " + s.Coach.LastName : null,
                s.Capacity,
                s.Reservations.Count(r => r.Status == ReservationStatus.Confirmed),
                s.Reservations.Count(r => r.Status == ReservationStatus.Pending),
                db.Attendances.Count(a => a.SessionId == s.Id),
                s.Status))
            .ToListAsync(ct);
    }

    private async Task<List<WodToday>> WodsTodayAsync(Guid? athleteId, CancellationToken ct)
    {
        var today = clock.Today;
        var wods = await db.Wods.AsNoTracking().Include(w => w.Exercise)
            .Where(w => w.Date == today && w.IsPublished)
            .OrderBy(w => w.SortOrder).ThenBy(w => w.CreatedAt).ToListAsync(ct);
        var ids = wods.Select(w => w.Id).ToList();
        var counts = await db.WodResults.Where(r => ids.Contains(r.WodId)).GroupBy(r => r.WodId)
            .Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var mine = athleteId is null
            ? new Dictionary<Guid, WodResult>()
            : await db.WodResults.AsNoTracking().Where(r => r.AthleteId == athleteId && ids.Contains(r.WodId)).ToDictionaryAsync(r => r.WodId, ct);

        return wods.Select(w => new WodToday(w.Id, w.Name, w.Type, w.Description, w.TimeCapMinutes, w.Level, w.ScoreType,
            w.Exercise?.Name, counts.GetValueOrDefault(w.Id),
            mine.TryGetValue(w.Id, out var r) ? ScoreFormatter.Format(w.ScoreType, r.TimeSeconds, r.Rounds, r.Reps, r.WeightKg) : null)).ToList();
    }

    private async Task<List<RecentPr>> RecentPrsAsync(int take, CancellationToken ct)
    {
        var rows = await db.PersonalRecords.AsNoTracking().Include(p => p.Exercise).Include(p => p.Athlete).ThenInclude(a => a!.User)
            .OrderByDescending(p => p.AchievedOn).ThenByDescending(p => p.CreatedAt).Take(take).ToListAsync(ct);
        return rows.Select(p => new RecentPr(p.Id, p.AthleteId, p.Athlete?.User?.FullName ?? "", p.Exercise!.Name, p.Reps, p.Value,
            p.PreviousValue, p.Exercise.Unit == ExerciseUnit.Kg ? "kg" : "reps", p.AchievedOn)).ToList();
    }

    private async Task<(int Open, List<AlertBrief> Items)> AlertsAsync(AlertAudience[] audiences, int take, CancellationToken ct)
    {
        var q = db.AiAlerts.AsNoTracking().Where(a => a.ResolvedAt == null && audiences.Contains(a.Audience));
        var open = await q.CountAsync(ct);
        // La severidad se guarda como texto: se ordena con un CASE para que Critical > Warning > Info > Positive.
        var rows = await q.Include(a => a.Athlete).ThenInclude(x => x!.User)
            .OrderBy(a => a.IsRead)
            .ThenByDescending(a => a.Severity == AlertSeverity.Critical ? 3 : a.Severity == AlertSeverity.Warning ? 2 : a.Severity == AlertSeverity.Info ? 1 : 0)
            .ThenByDescending(a => a.CreatedAt)
            .Take(take).ToListAsync(ct);
        return (open, rows.Select(a => ToBrief(a, a.Athlete?.User?.FullName)).ToList());
    }

    internal static AlertBrief ToBrief(AiAlert a, string? athleteName) =>
        new(a.Id, a.AthleteId, athleteName, a.Type, a.Severity, a.Title, a.Message, a.CreatedAt, a.IsRead);
}

using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Services;

public sealed record PrBrief(string Exercise, int? Reps, decimal Value, string Unit, DateOnly AchievedOn);
public sealed record HarvardBrief(DateOnly Date, decimal Result, HarvardClassification Classification, string ClassificationLabel);
public sealed record LastWodBrief(Guid WodId, string Name, DateOnly Date, string Score, Division Division);
public sealed record MembershipBrief(Guid Id, string Plan, DateOnly StartDate, DateOnly EndDate, MembershipStatus Status, int DaysLeft, bool IncludesNutrition);
public sealed record BodyBrief(DateOnly Date, decimal WeightKg, decimal? BodyFatPct, decimal? MuscleMassKg, decimal? Bmi,
    decimal? WeightDelta, decimal? BodyFatDelta, decimal? MuscleDelta);

public sealed record AthleteSummaryDto(
    Guid Id, string FullName, string FirstName, string? AvatarUrl, AthleteLevel Level, string LevelLabel,
    int? Age, decimal? HeightCm, string? Goal, string? CoachName, string? NutritionistName,
    BodyBrief? Body, IReadOnlyList<PrBrief> TopPrs, int AttendanceThisMonth,
    HarvardBrief? LastHarvard, LastWodBrief? LastWod, MembershipBrief? Membership);

public sealed record MonthPoint(string Month, string Label, int Attendance, int Workouts, int Prs,
    decimal? WeightKg, decimal? BodyFatPct, decimal? MuscleMassKg, decimal? Harvard);

public sealed record WeekPoint(DateOnly WeekStart, string Label, int Count);

public sealed record AttendanceStatsDto(int Week, int Month, int Year, int StreakWeeks, double AveragePerWeek,
    DateOnly? LastAttendance, IReadOnlyList<WeekPoint> Weekly);

public sealed record RepMaxDto(int Reps, decimal Value, DateOnly AchievedOn);

public sealed record CurrentPrDto(int ExerciseId, string Exercise, ExerciseCategory Category, ExerciseUnit Unit,
    decimal? OneRepMax, decimal? EstimatedOneRepMax, decimal? MaxReps, IReadOnlyList<RepMaxDto> RepMaxes, DateOnly LastAchievedOn);

/// <summary>Cálculos de perfil, evolución y estadísticas compartidos por dashboards, perfil e IA.</summary>
public sealed class AthleteMetricsService(AppDbContext db, IGymClock clock, IFileStorage storage)
{
    private static readonly string[] KeyLifts = ["Deadlift", "Back Squat", "Snatch", "Clean & Jerk", "Front Squat", "Strict Press"];
    private static readonly string[] MonthNames = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

    public static int? Age(DateOnly? birthDate, DateOnly today)
    {
        if (birthDate is null) return null;
        var age = today.Year - birthDate.Value.Year;
        if (birthDate.Value.AddYears(age) > today) age--;
        return age;
    }

    public async Task<AthleteSummaryDto> GetSummaryAsync(Guid athleteId, CancellationToken ct)
    {
        var today = clock.Today;
        var a = await db.Athletes.AsNoTracking()
            .Include(x => x.User).Include(x => x.Coach).Include(x => x.Nutritionist)
            .FirstOrDefaultAsync(x => x.Id == athleteId, ct) ?? throw new AppException(404, "Atleta no encontrado.");

        var body = await GetBodyBriefAsync(athleteId, ct);
        var prs = await GetCurrentPrsAsync(athleteId, ct);
        var top = prs.Where(p => p.OneRepMax is not null)
            .OrderBy(p => Array.IndexOf(KeyLifts, p.Exercise) is var i && i >= 0 ? i : 99)
            .ThenByDescending(p => p.LastAchievedOn)
            .Take(3)
            .Select(p => new PrBrief(p.Exercise, 1, p.OneRepMax!.Value, "kg", p.RepMaxes.First(r => r.Reps == 1).AchievedOn))
            .ToList();

        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var attendanceMonth = await db.Attendances
            .Where(x => x.AthleteId == athleteId && x.CheckInDate >= monthStart && x.CheckInDate <= today)
            .Select(x => x.CheckInDate).Distinct().CountAsync(ct);

        var harvard = await db.HarvardTests.AsNoTracking().Where(h => h.AthleteId == athleteId)
            .OrderByDescending(h => h.TestDate).ThenByDescending(h => h.CreatedAt).FirstOrDefaultAsync(ct);

        var lastResult = await db.WodResults.AsNoTracking().Include(r => r.Wod)
            .Where(r => r.AthleteId == athleteId)
            .OrderByDescending(r => r.PerformedOn).ThenByDescending(r => r.CreatedAt)
            .FirstOrDefaultAsync(ct);

        var membership = await GetCurrentMembershipAsync(athleteId, ct);

        return new AthleteSummaryDto(
            a.Id, a.User!.FullName, a.User.FirstName,
            a.User.AvatarKey is null ? null : storage.GetReadUrl(a.User.AvatarKey),
            a.Level, Labels.Level(a.Level), Age(a.BirthDate, today), a.HeightCm, a.Goal,
            a.Coach?.FullName, a.Nutritionist?.FullName, body, top, attendanceMonth,
            harvard is null ? null : new HarvardBrief(harvard.TestDate, harvard.Result, harvard.Classification, Labels.Harvard(harvard.Classification)),
            lastResult?.Wod is null ? null : new LastWodBrief(lastResult.WodId, lastResult.Wod.Name, lastResult.PerformedOn,
                ScoreFormatter.Format(lastResult.Wod.ScoreType, lastResult.TimeSeconds, lastResult.Rounds, lastResult.Reps, lastResult.WeightKg),
                lastResult.Division),
            membership);
    }

    public async Task<BodyBrief?> GetBodyBriefAsync(Guid athleteId, CancellationToken ct)
    {
        var last2 = await db.BodyEvaluations.AsNoTracking().Where(e => e.AthleteId == athleteId)
            .OrderByDescending(e => e.EvaluationDate).ThenByDescending(e => e.CreatedAt).Take(2).ToListAsync(ct);
        if (last2.Count == 0) return null;
        var cur = last2[0];
        var prev = last2.Count > 1 ? last2[1] : null;
        return new BodyBrief(cur.EvaluationDate, cur.WeightKg, cur.BodyFatPct, cur.MuscleMassKg, cur.Bmi,
            prev is null ? null : cur.WeightKg - prev.WeightKg,
            cur.BodyFatPct - prev?.BodyFatPct,
            cur.MuscleMassKg - prev?.MuscleMassKg);
    }

    public async Task<MembershipBrief?> GetCurrentMembershipAsync(Guid athleteId, CancellationToken ct)
    {
        var today = clock.Today;
        var m = await db.Memberships.AsNoTracking().Include(x => x.Plan)
            .Where(x => x.AthleteId == athleteId && x.Status != MembershipStatus.Cancelled)
            .OrderByDescending(x => x.StartDate <= today && x.EndDate >= today)
            .ThenByDescending(x => x.EndDate)
            .FirstOrDefaultAsync(ct);
        if (m is null) return null;
        return new MembershipBrief(m.Id, m.Plan?.Name ?? "Membresía", m.StartDate, m.EndDate, m.Status,
            Math.Max(0, m.EndDate.DayNumber - today.DayNumber), m.Plan?.IncludesNutrition ?? false);
    }

    public async Task<List<CurrentPrDto>> GetCurrentPrsAsync(Guid athleteId, CancellationToken ct)
    {
        var rows = await db.PersonalRecords.AsNoTracking().Include(p => p.Exercise)
            .Where(p => p.AthleteId == athleteId).ToListAsync(ct);

        return rows.GroupBy(p => p.ExerciseId).Select(g =>
        {
            var ex = g.First().Exercise!;
            var repMaxes = g.Where(p => p.Reps is not null)
                .GroupBy(p => p.Reps!.Value)
                .Select(rg => rg.OrderByDescending(p => p.Value).ThenBy(p => p.AchievedOn).First())
                .OrderBy(p => p.Reps)
                .Select(p => new RepMaxDto(p.Reps!.Value, p.Value, p.AchievedOn))
                .ToList();
            var oneRm = repMaxes.FirstOrDefault(r => r.Reps == 1)?.Value;
            decimal? estimated = repMaxes.Count == 0 ? null : repMaxes.Max(r => PrService.EstimateOneRepMax(r.Value, r.Reps));
            var maxReps = g.Where(p => p.Reps is null).Select(p => (decimal?)p.Value).Max();
            return new CurrentPrDto(ex.Id, ex.Name, ex.Category, ex.Unit, oneRm, estimated, maxReps, repMaxes, g.Max(p => p.AchievedOn));
        })
        .OrderBy(p => p.Category).ThenBy(p => p.Exercise)
        .ToList();
    }

    public async Task<AttendanceStatsDto> GetAttendanceStatsAsync(Guid athleteId, CancellationToken ct)
    {
        var today = clock.Today;
        var weekStart = clock.WeekStart(today);
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var yearStart = new DateOnly(today.Year, 1, 1);
        var seriesStart = weekStart.AddDays(-7 * 11);
        var from = seriesStart < yearStart ? seriesStart : yearStart;
        // Para la racha se revisa hasta un año atrás.
        var streakFrom = weekStart.AddDays(-7 * 52);
        if (streakFrom < from) from = streakFrom;

        var days = (await db.Attendances.Where(x => x.AthleteId == athleteId && x.CheckInDate >= from && x.CheckInDate <= today)
                .Select(x => x.CheckInDate).Distinct().ToListAsync(ct))
            .ToHashSet();
        var last = await db.Attendances.Where(x => x.AthleteId == athleteId).MaxAsync(x => (DateOnly?)x.CheckInDate, ct);

        var weekly = Enumerable.Range(0, 12).Select(i =>
        {
            var ws = seriesStart.AddDays(7 * i);
            var count = days.Count(d => d >= ws && d <= ws.AddDays(6));
            return new WeekPoint(ws, $"{ws.Day} {MonthNames[ws.Month - 1]}", count);
        }).ToList();

        // Racha: semanas consecutivas con al menos una asistencia (la semana actual cuenta si ya asistió).
        var streak = 0;
        var cursor = days.Any(d => d >= weekStart) ? weekStart : weekStart.AddDays(-7);
        while (cursor >= streakFrom && days.Any(d => d >= cursor && d <= cursor.AddDays(6)))
        {
            streak++;
            cursor = cursor.AddDays(-7);
        }

        var completedWeeks = weekly.Take(11).ToList();
        return new AttendanceStatsDto(
            days.Count(d => d >= weekStart),
            days.Count(d => d >= monthStart),
            days.Count(d => d >= yearStart),
            streak,
            Math.Round(completedWeeks.Average(w => w.Count), 1),
            last,
            weekly);
    }

    public async Task<List<MonthPoint>> GetEvolutionAsync(Guid athleteId, int months, CancellationToken ct)
    {
        months = Math.Clamp(months, 1, 24);
        var today = clock.Today;
        var firstMonth = new DateOnly(today.Year, today.Month, 1).AddMonths(-(months - 1));

        var attendance = await db.Attendances.AsNoTracking().Where(x => x.AthleteId == athleteId && x.CheckInDate >= firstMonth)
            .Select(x => x.CheckInDate).Distinct().ToListAsync(ct);
        var workouts = await db.WodResults.AsNoTracking().Where(x => x.AthleteId == athleteId && x.PerformedOn >= firstMonth)
            .Select(x => x.PerformedOn).ToListAsync(ct);
        var prs = await db.PersonalRecords.AsNoTracking().Where(x => x.AthleteId == athleteId && x.AchievedOn >= firstMonth)
            .Select(x => x.AchievedOn).ToListAsync(ct);
        var evals = await db.BodyEvaluations.AsNoTracking().Where(x => x.AthleteId == athleteId && x.EvaluationDate >= firstMonth)
            .OrderBy(x => x.EvaluationDate).ToListAsync(ct);
        var harvard = await db.HarvardTests.AsNoTracking().Where(x => x.AthleteId == athleteId && x.TestDate >= firstMonth)
            .OrderBy(x => x.TestDate).ToListAsync(ct);

        var result = new List<MonthPoint>();
        for (var i = 0; i < months; i++)
        {
            var ms = firstMonth.AddMonths(i);
            var me = ms.AddMonths(1).AddDays(-1);
            bool InMonth(DateOnly d) => d >= ms && d <= me;
            var lastEval = evals.LastOrDefault(e => InMonth(e.EvaluationDate));
            var lastHarvard = harvard.LastOrDefault(h => InMonth(h.TestDate));
            result.Add(new MonthPoint(
                $"{ms.Year}-{ms.Month:00}", $"{MonthNames[ms.Month - 1]} {ms.Year % 100:00}",
                attendance.Count(InMonth), workouts.Count(InMonth), prs.Count(InMonth),
                lastEval?.WeightKg, lastEval?.BodyFatPct, lastEval?.MuscleMassKg, lastHarvard?.Result));
        }
        return result;
    }

    /// <summary>Datos anónimos del atleta para el análisis de IA (sin nombre completo, correo ni datos médicos).</summary>
    public async Task<AiAthleteContext> BuildAiContextAsync(Guid athleteId, CancellationToken ct)
    {
        var today = clock.Today;
        var a = await db.Athletes.AsNoTracking().Include(x => x.User).FirstOrDefaultAsync(x => x.Id == athleteId, ct)
                ?? throw new AppException(404, "Atleta no encontrado.");
        var stats = await GetAttendanceStatsAsync(athleteId, ct);
        var evolution = await GetEvolutionAsync(athleteId, 6, ct);
        var since = today.AddMonths(-12);

        var prHistory = await db.PersonalRecords.AsNoTracking().Include(p => p.Exercise)
            .Where(p => p.AthleteId == athleteId && p.AchievedOn >= since)
            .OrderBy(p => p.AchievedOn).ToListAsync(ct);
        var evals = await db.BodyEvaluations.AsNoTracking()
            .Where(e => e.AthleteId == athleteId && e.EvaluationDate >= since)
            .OrderBy(e => e.EvaluationDate).ToListAsync(ct);
        var harvard = await db.HarvardTests.AsNoTracking()
            .Where(h => h.AthleteId == athleteId && h.TestDate >= since)
            .OrderBy(h => h.TestDate).ToListAsync(ct);

        return new AiAthleteContext(
            a.User!.FirstName, Age(a.BirthDate, today), a.Gender?.ToString(), Labels.Level(a.Level), a.Goal, a.HeightCm,
            today,
            stats,
            evolution,
            prHistory.Select(p => new AiPrPoint(p.Exercise!.Name, p.Reps, p.Value, p.PreviousValue, p.AchievedOn)).ToList(),
            evals.Select(e => new AiBodyPoint(e.EvaluationDate, e.WeightKg, e.BodyFatPct, e.MuscleMassKg, e.WaistCm)).ToList(),
            harvard.Select(h => new AiHarvardPoint(h.TestDate, h.Result, Labels.Harvard(h.Classification))).ToList());
    }
}

public sealed record AiPrPoint(string Exercise, int? Reps, decimal Value, decimal? PreviousValue, DateOnly Date);
public sealed record AiBodyPoint(DateOnly Date, decimal WeightKg, decimal? BodyFatPct, decimal? MuscleMassKg, decimal? WaistCm);
public sealed record AiHarvardPoint(DateOnly Date, decimal Result, string Classification);

public sealed record AiAthleteContext(
    string FirstName, int? Age, string? Gender, string Level, string? Goal, decimal? HeightCm, DateOnly Today,
    AttendanceStatsDto Attendance, IReadOnlyList<MonthPoint> Monthly,
    IReadOnlyList<AiPrPoint> PrHistory, IReadOnlyList<AiBodyPoint> BodyHistory, IReadOnlyList<AiHarvardPoint> Harvard);

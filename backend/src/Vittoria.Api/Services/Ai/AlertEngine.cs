using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services.Ai;

/// <summary>
/// Motor de alertas inteligentes. Reglas explicables y configurables (AlertOptions) sobre
/// asistencia, composición corporal, fuerza, pagos y membresías. Cada alerta tiene una
/// "dedup_key" para no repetirse mientras la situación no cambie.
/// </summary>
public sealed class AlertEngine(AppDbContext db, IGymClock clock, IOptions<AlertOptions> options,
    NotificationService notifications, ILogger<AlertEngine> logger)
{
    private sealed record Candidate(AiAlert Alert, Guid? NotifyCoach, Guid? NotifyNutritionist);

    public async Task<int> RunAsync(CancellationToken ct)
    {
        var o = options.Value;
        var today = clock.Today;

        var athletes = await db.Athletes.AsNoTracking()
            .Where(a => a.User!.IsActive && a.User.DeletedAt == null)
            .Select(a => new { a.Id, a.User!.FirstName, a.User.LastName, a.CoachId, a.NutritionistId, a.JoinedOn })
            .ToListAsync(ct);

        var since120 = today.AddDays(-120);
        var attendance = (await db.Attendances.AsNoTracking().Where(x => x.CheckInDate >= since120)
                .Select(x => new { x.AthleteId, x.CheckInDate }).ToListAsync(ct))
            .GroupBy(x => x.AthleteId).ToDictionary(g => g.Key, g => g.Select(x => x.CheckInDate).Distinct().ToList());
        var lastEver = (await db.Attendances.AsNoTracking().GroupBy(x => x.AthleteId)
                .Select(g => new { AthleteId = g.Key, Last = g.Max(x => x.CheckInDate) }).ToListAsync(ct))
            .ToDictionary(x => x.AthleteId, x => x.Last);

        var since180 = today.AddDays(-180);
        var evaluations = (await db.BodyEvaluations.AsNoTracking().Where(e => e.EvaluationDate >= since180)
                .OrderBy(e => e.EvaluationDate).ThenBy(e => e.CreatedAt)
                .Select(e => new { e.AthleteId, e.EvaluationDate, e.WeightKg, e.BodyFatPct, e.MuscleMassKg }).ToListAsync(ct))
            .GroupBy(e => e.AthleteId).ToDictionary(g => g.Key, g => g.ToList());

        var since90 = today.AddDays(-90);
        var prs = (await db.PersonalRecords.AsNoTracking().Where(p => p.AchievedOn >= since90)
                .Select(p => new { p.AthleteId, p.AchievedOn }).ToListAsync(ct))
            .GroupBy(p => p.AthleteId).ToDictionary(g => g.Key, g => g.Select(p => p.AchievedOn).ToList());

        var memberships = await db.Memberships.AsNoTracking().Include(m => m.Plan)
            .Where(m => m.Status == MembershipStatus.Active || m.Status == MembershipStatus.PendingPayment)
            .Select(m => new { m.AthleteId, m.EndDate, m.Status, PlanName = m.Plan!.Name }).ToListAsync(ct);

        var overdue = await db.Payments.AsNoTracking()
            .Where(p => p.Status == PaymentStatus.Overdue)
            .Select(p => new { p.Id, p.AthleteId, p.Amount, p.DueDate, p.Concept }).ToListAsync(ct);

        var candidates = new List<Candidate>();

        foreach (var a in athletes)
        {
            var name = $"{a.FirstName} {a.LastName}";
            var days = attendance.GetValueOrDefault(a.Id) ?? [];
            var hasMembership = memberships.Any(m => m.AthleteId == a.Id && m.EndDate >= today);

            // 1) Inasistencia prolongada
            if (lastEver.TryGetValue(a.Id, out var last))
            {
                var absent = today.DayNumber - last.DayNumber;
                if (absent >= o.AbsenceDays)
                {
                    var weeks = absent / 7;
                    candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Attendance,
                        absent >= o.AbsenceDays * 2 ? AlertSeverity.Critical : AlertSeverity.Warning, AlertAudience.Coach,
                        $"Inasistencia: {name}",
                        $"El atleta ha faltado {weeks} {(weeks == 1 ? "semana consecutiva" : "semanas consecutivas")} (última asistencia el {last:dd/MM/yyyy}).",
                        $"absence:{a.Id}:{last:yyyyMMdd}"), a.CoachId, null));
                }
            }
            else if (hasMembership && today.DayNumber - a.JoinedOn.DayNumber >= 7)
            {
                candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Attendance, AlertSeverity.Warning, AlertAudience.Coach,
                    $"Sin asistencias: {name}", "El atleta tiene membresía activa pero no ha registrado ninguna asistencia.",
                    $"no-attendance:{a.Id}"), a.CoachId, null));
            }

            // 2) Caída de frecuencia de entrenamiento (últimos 30 días vs. promedio de los 60 anteriores)
            var last30 = days.Count(d => d > today.AddDays(-30));
            var previousAvg = days.Count(d => d <= today.AddDays(-30) && d > today.AddDays(-90)) / 2.0;
            if (previousAvg >= 8 && last30 < previousAvg * 0.5 && last30 > 0)
            {
                var drop = (int)Math.Round((1 - last30 / previousAvg) * 100);
                candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Attendance, AlertSeverity.Warning, AlertAudience.Coach,
                    $"Baja frecuencia: {name}",
                    $"La frecuencia de entrenamiento bajó {drop}% ({last30} asistencias en 30 días vs. {previousAvg:0} de promedio).",
                    $"frequency:{a.Id}:{today:yyyyMM}"), a.CoachId, null));
            }

            // 3) Composición corporal (comparando las dos últimas evaluaciones)
            if (evaluations.TryGetValue(a.Id, out var ev) && ev.Count >= 2)
            {
                var cur = ev[^1];
                var prev = ev[^2];
                var key = $"{a.Id}:{cur.EvaluationDate:yyyyMMdd}";

                if (cur.BodyFatPct is decimal f1 && prev.BodyFatPct is decimal f0)
                {
                    var diff = f1 - f0;
                    if (diff >= o.BodyFatIncreasePoints)
                        candidates.Add(new Candidate(NewAlert(a.Id, AlertType.BodyFat, AlertSeverity.Warning, AlertAudience.Nutritionist,
                            $"Aumento de grasa corporal: {name}",
                            $"El porcentaje de grasa aumentó {diff:0.#}% ({f0:0.#}% → {f1:0.#}%).",
                            $"fat-up:{key}"), null, a.NutritionistId));
                    else if (diff <= -o.BodyFatDecreasePoints)
                        candidates.Add(new Candidate(NewAlert(a.Id, AlertType.BodyFat, AlertSeverity.Positive, AlertAudience.All,
                            $"Menos grasa corporal: {name}",
                            $"El porcentaje de grasa disminuyó {Math.Abs(diff):0.#}% ({f0:0.#}% → {f1:0.#}%). ¡Gran avance!",
                            $"fat-down:{key}"), null, null));
                }

                if (prev.WeightKg > 0)
                {
                    var pct = (cur.WeightKg - prev.WeightKg) / prev.WeightKg * 100;
                    if (Math.Abs(pct) >= o.WeightChangePercent)
                        candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Weight, AlertSeverity.Info, AlertAudience.Nutritionist,
                            $"Cambio de peso importante: {name}",
                            $"El peso {(pct > 0 ? "aumentó" : "disminuyó")} {Math.Abs(pct):0.#}% ({prev.WeightKg:0.#} → {cur.WeightKg:0.#} kg).",
                            $"weight:{key}"), null, a.NutritionistId));
                }

                if (cur.MuscleMassKg is decimal m1 && prev.MuscleMassKg is decimal m0)
                {
                    var diff = m1 - m0;
                    if (diff <= -o.MuscleLossKg)
                        candidates.Add(new Candidate(NewAlert(a.Id, AlertType.MuscleMass, AlertSeverity.Warning, AlertAudience.Nutritionist,
                            $"Pérdida de masa muscular: {name}",
                            $"La masa muscular disminuyó {Math.Abs(diff):0.#} kg ({m0:0.#} → {m1:0.#} kg).",
                            $"muscle-down:{key}"), a.CoachId, a.NutritionistId));
                    else if (diff >= 1)
                        candidates.Add(new Candidate(NewAlert(a.Id, AlertType.MuscleMass, AlertSeverity.Positive, AlertAudience.All,
                            $"Más masa muscular: {name}",
                            $"La masa muscular aumentó {diff:0.#} kg. ¡Excelente trabajo!",
                            $"muscle-up:{key}"), null, null));
                }
            }

            // 4) Mejora constante de fuerza: varios PRs recientes o PRs en 3 meses distintos
            if (prs.TryGetValue(a.Id, out var prDates))
            {
                var recent = prDates.Count(d => d >= today.AddDays(-60));
                var distinctMonths = prDates.Select(d => d.Year * 12 + d.Month).Distinct().Count();
                if (recent >= o.StrengthPrThreshold || distinctMonths >= 3)
                    candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Strength, AlertSeverity.Positive, AlertAudience.All,
                        $"Progreso de fuerza: {name}",
                        $"Se detecta mejora constante de fuerza ({prDates.Count} PRs en los últimos 90 días).",
                        $"strength:{a.Id}:{today:yyyyMM}"), null, null));
            }

            // 5) Membresía por vencer sin renovación
            var current = memberships.Where(m => m.AthleteId == a.Id && m.Status == MembershipStatus.Active)
                .OrderByDescending(m => m.EndDate).FirstOrDefault();
            if (current is not null)
            {
                var left = current.EndDate.DayNumber - today.DayNumber;
                var renewed = memberships.Any(m => m.AthleteId == a.Id && m.EndDate > current.EndDate);
                if (left >= 0 && left <= o.MembershipExpiringDays && !renewed)
                    candidates.Add(new Candidate(NewAlert(a.Id, AlertType.Membership, AlertSeverity.Info, AlertAudience.Admin,
                        $"Membresía por vencer: {name}",
                        $"{current.PlanName} vence el {current.EndDate:dd/MM/yyyy} ({left} días).",
                        $"expiring:{a.Id}:{current.EndDate:yyyyMMdd}"), null, null));
            }
        }

        // 6) Pagos vencidos
        foreach (var p in overdue)
        {
            var athlete = athletes.FirstOrDefault(x => x.Id == p.AthleteId);
            if (athlete is null) continue;
            candidates.Add(new Candidate(NewAlert(p.AthleteId, AlertType.Payment, AlertSeverity.Warning, AlertAudience.Admin,
                $"Pago vencido: {athlete.FirstName} {athlete.LastName}",
                $"{p.Concept}: ${p.Amount:N2} vencido desde el {p.DueDate:dd/MM/yyyy}.",
                $"overdue:{p.Id}"), null, null));
        }

        if (candidates.Count == 0) return 0;

        var keys = candidates.Select(c => c.Alert.DedupKey).Distinct().ToList();
        var existing = (await db.AiAlerts.Where(x => keys.Contains(x.DedupKey)).Select(x => x.DedupKey).ToListAsync(ct)).ToHashSet();
        var fresh = candidates.Where(c => !existing.Contains(c.Alert.DedupKey))
            .GroupBy(c => c.Alert.DedupKey).Select(g => g.First()).ToList();
        if (fresh.Count == 0) return 0;

        db.AiAlerts.AddRange(fresh.Select(c => c.Alert));
        await db.SaveChangesAsync(ct);

        await NotifyStaffAsync(fresh, ct);
        logger.LogInformation("Motor de alertas: {Count} alertas nuevas", fresh.Count);
        return fresh.Count;
    }

    private async Task NotifyStaffAsync(List<Candidate> fresh, CancellationToken ct)
    {
        var important = fresh.Where(c => c.Alert.Severity is AlertSeverity.Warning or AlertSeverity.Critical).ToList();
        if (important.Count == 0) return;
        var admins = await notifications.UsersInRoleAsync(UserRole.Admin, ct);
        var coaches = await notifications.UsersInRoleAsync(UserRole.Coach, ct);
        var nutritionists = await notifications.UsersInRoleAsync(UserRole.Nutritionist, ct);

        foreach (var c in important)
        {
            IEnumerable<Guid> targets = c.Alert.Audience switch
            {
                AlertAudience.Coach => c.NotifyCoach is { } coach ? [coach] : coaches,
                AlertAudience.Nutritionist => c.NotifyNutritionist is { } nutri ? [nutri] : nutritionists,
                AlertAudience.Admin => admins,
                _ => []
            };
            await notifications.NotifyAsync(targets, c.Alert.Title, c.Alert.Message, "Alert", "/alerts", ct);
        }
    }

    private static AiAlert NewAlert(Guid? athleteId, AlertType type, AlertSeverity severity, AlertAudience audience,
        string title, string message, string dedupKey) => new()
    {
        AthleteId = athleteId,
        Type = type,
        Severity = severity,
        Audience = audience,
        Title = title.Length > 150 ? title[..150] : title,
        Message = message,
        DedupKey = dedupKey
    };
}

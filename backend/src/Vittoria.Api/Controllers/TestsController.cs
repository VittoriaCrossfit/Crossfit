using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Pruebas físicas: test de Harvard y repeticiones máximas, con historial completo.</summary>
[ApiController]
[Route("api/tests")]
[Authorize]
public sealed class TestsController(AppDbContext db, IGymClock clock, PrService prService, NotificationService notifications,
    IOptions<AppOptions> appOptions) : ControllerBase
{
    public sealed record HarvardDto(Guid Id, Guid AthleteId, DateOnly TestDate, int DurationSeconds, int HeartRate,
        int? HeartRateSecond, int? HeartRateThird, decimal Result, HarvardClassification Classification,
        string ClassificationLabel, string? Notes, string Formula);

    public sealed record SaveHarvardRequest(
        Guid AthleteId,
        DateOnly? TestDate,
        [Range(30, 600)] int DurationSeconds,
        [Range(30, 250)] int HeartRate,
        [Range(30, 250)] int? HeartRateSecond,
        [Range(30, 250)] int? HeartRateThird,
        [MaxLength(1000)] string? Notes);

    public sealed record HarvardPreviewRequest(
        [Range(30, 600)] int DurationSeconds,
        [Range(30, 250)] int HeartRate,
        [Range(30, 250)] int? HeartRateSecond,
        [Range(30, 250)] int? HeartRateThird);

    public sealed record HarvardPreview(decimal Result, HarvardClassification Classification, string ClassificationLabel, string Formula);

    public sealed record MaxRepDto(Guid Id, Guid AthleteId, DateOnly TestDate, MaxRepExercise Exercise, string ExerciseLabel,
        int Reps, int? DurationSeconds, string? Notes, int? PreviousBest, bool IsBest);

    public sealed record SaveMaxRepRequest(
        Guid AthleteId,
        DateOnly? TestDate,
        MaxRepExercise Exercise,
        [Range(0, 5000)] int Reps,
        [Range(10, 3600)] int? DurationSeconds,
        [MaxLength(500)] string? Notes);

    public sealed record MaxRepSummary(MaxRepExercise Exercise, string ExerciseLabel, int? Best, DateOnly? BestDate,
        int? Last, DateOnly? LastDate, int? Previous, int Tests);

    public sealed record PendingEvaluation(Guid AthleteId, string AthleteName, string? CoachName, DateOnly? LastHarvard,
        DateOnly? LastMaxReps, int? DaysSince, string Reason);

    public static string MaxRepLabel(MaxRepExercise e) => e switch
    {
        MaxRepExercise.PullUps => "Pull Ups",
        MaxRepExercise.PushUps => "Push Ups",
        MaxRepExercise.SitUps => "Sit Ups",
        MaxRepExercise.Burpees => "Burpees",
        MaxRepExercise.AirSquats => "Air Squats",
        MaxRepExercise.Dips => "Dips",
        _ => e.ToString()
    };

    // ------------------------------------------------------------------ Harvard
    [HttpGet("harvard")]
    public async Task<List<HarvardDto>> HarvardHistory([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.HarvardTests.AsNoTracking().Where(h => h.AthleteId == id)
            .OrderByDescending(h => h.TestDate).ThenByDescending(h => h.CreatedAt).ToListAsync(ct);
        return rows.Select(ToDto).ToList();
    }

    /// <summary>Calcula el índice sin guardar (vista previa en el formulario).</summary>
    [HttpPost("harvard/preview"), Authorize(Roles = Roles.AdminCoach)]
    public HarvardPreview Preview(HarvardPreviewRequest r)
    {
        var (result, cls) = HarvardCalculator.Compute(r.DurationSeconds, r.HeartRate, r.HeartRateSecond, r.HeartRateThird);
        return new HarvardPreview(result, cls, Labels.Harvard(cls), Formula(r.HeartRateSecond, r.HeartRateThird));
    }

    [HttpPost("harvard"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<HarvardDto> CreateHarvard(SaveHarvardRequest request, CancellationToken ct)
    {
        await EnsureAthleteAsync(request.AthleteId, ct);
        var test = new HarvardTest { AthleteId = request.AthleteId, RegisteredBy = User.UserId() };
        Apply(test, request);
        db.HarvardTests.Add(test);
        await db.SaveChangesAsync(ct);
        await notifications.NotifyAsync(test.AthleteId, "Test de Harvard registrado",
            $"Tu índice fue {test.Result:0.#} ({Labels.Harvard(test.Classification)}).", "Test", "/tests", ct);
        return ToDto(test);
    }

    [HttpPut("harvard/{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<HarvardDto> UpdateHarvard(Guid id, SaveHarvardRequest request, CancellationToken ct)
    {
        var test = await db.HarvardTests.FirstOrDefaultAsync(h => h.Id == id, ct) ?? throw new AppException(404, "Prueba no encontrada.");
        Apply(test, request);
        await db.SaveChangesAsync(ct);
        return ToDto(test);
    }

    [HttpDelete("harvard/{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<IActionResult> DeleteHarvard(Guid id, CancellationToken ct)
    {
        var deleted = await db.HarvardTests.Where(h => h.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0) throw new AppException(404, "Prueba no encontrada.");
        return NoContent();
    }

    // ------------------------------------------------------------------ Repeticiones máximas
    [HttpGet("max-reps")]
    public async Task<List<MaxRepDto>> MaxRepHistory([FromQuery] Guid? athleteId, [FromQuery] MaxRepExercise? exercise, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var q = db.MaxRepTests.AsNoTracking().Where(t => t.AthleteId == id);
        if (exercise is not null) q = q.Where(t => t.Exercise == exercise);
        var rows = await q.OrderBy(t => t.TestDate).ThenBy(t => t.CreatedAt).ToListAsync(ct);

        // Calcula el mejor previo de cada prueba recorriendo en orden cronológico.
        var result = new List<MaxRepDto>();
        foreach (var group in rows.GroupBy(t => t.Exercise))
        {
            int? best = null;
            foreach (var t in group)
            {
                var isBest = best is null || t.Reps > best;
                result.Add(new MaxRepDto(t.Id, t.AthleteId, t.TestDate, t.Exercise, MaxRepLabel(t.Exercise), t.Reps,
                    t.DurationSeconds, t.Notes, best, isBest));
                if (isBest) best = t.Reps;
            }
        }
        return result.OrderByDescending(r => r.TestDate).ThenBy(r => r.Exercise).ToList();
    }

    [HttpGet("max-reps/summary")]
    public async Task<List<MaxRepSummary>> MaxRepSummaryList([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.MaxRepTests.AsNoTracking().Where(t => t.AthleteId == id)
            .OrderBy(t => t.TestDate).ThenBy(t => t.CreatedAt).ToListAsync(ct);
        return Enum.GetValues<MaxRepExercise>().Select(e =>
        {
            var list = rows.Where(t => t.Exercise == e).ToList();
            var best = list.OrderByDescending(t => t.Reps).ThenBy(t => t.TestDate).FirstOrDefault();
            var last = list.LastOrDefault();
            var prev = list.Count > 1 ? list[^2] : null;
            return new MaxRepSummary(e, MaxRepLabel(e), best?.Reps, best?.TestDate, last?.Reps, last?.TestDate, prev?.Reps, list.Count);
        }).ToList();
    }

    [HttpPost("max-reps"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<MaxRepDto> CreateMaxRep(SaveMaxRepRequest request, CancellationToken ct)
    {
        await EnsureAthleteAsync(request.AthleteId, ct);
        var date = request.TestDate ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "La fecha no puede ser futura.");

        var previousBest = await db.MaxRepTests.Where(t => t.AthleteId == request.AthleteId && t.Exercise == request.Exercise)
            .MaxAsync(t => (int?)t.Reps, ct);

        var test = new MaxRepTest
        {
            AthleteId = request.AthleteId,
            TestDate = date,
            Exercise = request.Exercise,
            Reps = request.Reps,
            DurationSeconds = request.DurationSeconds,
            Notes = request.Notes,
            RegisteredBy = User.UserId()
        };
        db.MaxRepTests.Add(test);

        // Pull-ups, push-ups y dips también alimentan la tabla de PRs gimnásticos.
        NewPrInfo? newPr = null;
        if (PrService.MaxRepToExercise.TryGetValue(request.Exercise, out var exerciseName) && request.Reps > 0)
        {
            var exercise = await db.Exercises.FirstOrDefaultAsync(e => e.Name == exerciseName, ct);
            if (exercise is not null)
                newPr = await prService.EvaluateAsync(request.AthleteId, exercise, null, request.Reps, date, PrSource.MaxRepTest, test.Id, ct);
        }
        await db.SaveChangesAsync(ct);

        if (newPr is not null)
            await notifications.NotifyAsync(request.AthleteId, "🏆 ¡Nuevo PR!", PrService.Describe(newPr), "PR", "/prs", ct);

        return new MaxRepDto(test.Id, test.AthleteId, test.TestDate, test.Exercise, MaxRepLabel(test.Exercise), test.Reps,
            test.DurationSeconds, test.Notes, previousBest, previousBest is null || test.Reps > previousBest);
    }

    [HttpDelete("max-reps/{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<IActionResult> DeleteMaxRep(Guid id, CancellationToken ct)
    {
        var deleted = await db.MaxRepTests.Where(t => t.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0) throw new AppException(404, "Prueba no encontrada.");
        return NoContent();
    }

    /// <summary>Atletas activos sin evaluación física reciente (dashboard del coach).</summary>
    [HttpGet("pending"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<List<PendingEvaluation>> Pending([FromQuery] bool mine = false, CancellationToken ct = default)
    {
        var today = clock.Today;
        var limit = today.AddDays(-appOptions.Value.PhysicalEvaluationEveryDays);
        var me = User.UserId();

        var q = db.Athletes.AsNoTracking().Where(a => a.User!.IsActive && a.User.DeletedAt == null);
        if (mine) q = q.Where(a => a.CoachId == me);

        var rows = await q.Select(a => new
        {
            a.Id,
            Name = a.User!.FirstName + " " + a.User.LastName,
            CoachName = a.Coach != null ? a.Coach.FirstName + " " + a.Coach.LastName : null,
            a.JoinedOn,
            LastHarvard = db.HarvardTests.Where(h => h.AthleteId == a.Id).Max(h => (DateOnly?)h.TestDate),
            LastMaxReps = db.MaxRepTests.Where(t => t.AthleteId == a.Id).Max(t => (DateOnly?)t.TestDate)
        }).ToListAsync(ct);

        return rows
            .Select(r =>
            {
                var last = new[] { r.LastHarvard, r.LastMaxReps }.Where(d => d is not null).Max();
                var reason = last is null
                    ? "Sin evaluación física inicial"
                    : $"Última evaluación hace {today.DayNumber - last.Value.DayNumber} días";
                return new { r, last, reason };
            })
            .Where(x => x.last is null ? today.DayNumber - x.r.JoinedOn.DayNumber >= 7 : x.last < limit)
            .OrderBy(x => x.last ?? DateOnly.MinValue)
            .Select(x => new PendingEvaluation(x.r.Id, x.r.Name, x.r.CoachName, x.r.LastHarvard, x.r.LastMaxReps,
                x.last is null ? null : today.DayNumber - x.last.Value.DayNumber, x.reason))
            .ToList();
    }

    // ------------------------------------------------------------------ Helpers
    private async Task EnsureAthleteAsync(Guid athleteId, CancellationToken ct)
    {
        if (!await db.Athletes.AnyAsync(a => a.Id == athleteId, ct)) throw new AppException(404, "Atleta no encontrado.");
    }

    private void Apply(HarvardTest test, SaveHarvardRequest r)
    {
        var date = r.TestDate ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "La fecha no puede ser futura.");
        var (result, cls) = HarvardCalculator.Compute(r.DurationSeconds, r.HeartRate, r.HeartRateSecond, r.HeartRateThird);
        test.TestDate = date;
        test.DurationSeconds = r.DurationSeconds;
        test.HeartRate = r.HeartRate;
        test.HeartRateSecond = r.HeartRateSecond;
        test.HeartRateThird = r.HeartRateThird;
        test.Result = result;
        test.Classification = cls;
        test.Notes = r.Notes;
    }

    private static string Formula(int? second, int? third) => second is > 0 && third is > 0
        ? "Forma larga: (segundos × 100) ÷ (2 × suma de 3 pulsos)"
        : "Forma corta: (segundos × 100) ÷ (5.5 × pulso)";

    private static HarvardDto ToDto(HarvardTest h) => new(h.Id, h.AthleteId, h.TestDate, h.DurationSeconds, h.HeartRate,
        h.HeartRateSecond, h.HeartRateThird, h.Result, h.Classification, Labels.Harvard(h.Classification), h.Notes,
        Formula(h.HeartRateSecond, h.HeartRateThird));
}

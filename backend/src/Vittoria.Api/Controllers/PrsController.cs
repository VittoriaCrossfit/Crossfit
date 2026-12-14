using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Récords personales: tabla de PRs con porcentajes, historial y registro de levantamientos.</summary>
[ApiController]
[Route("api/prs")]
[Authorize]
public sealed class PrsController(AppDbContext db, IGymClock clock, PrService prService, NotificationService notifications) : ControllerBase
{
    public sealed record PrHistoryItem(Guid Id, int ExerciseId, string Exercise, ExerciseCategory Category, int? Reps,
        decimal Value, decimal? PreviousValue, string Unit, DateOnly AchievedOn, PrSource Source);

    public sealed record RecentPrItem(Guid Id, Guid AthleteId, string AthleteName, string Exercise, int? Reps,
        decimal Value, decimal? PreviousValue, string Unit, DateOnly AchievedOn);

    public sealed record LogLiftRequest(
        Guid? AthleteId,
        int ExerciseId,
        [Range(1, 1000)] int Reps,
        [Range(0, 1000)] decimal? WeightKg,
        DateOnly? Date,
        [MaxLength(500)] string? Notes);

    public sealed record LogEntryDto(Guid Id, int ExerciseId, string Exercise, int Reps, decimal? WeightKg, DateOnly PerformedOn,
        string? Notes, decimal? EstimatedOneRepMax);

    public sealed record LogLiftResponse(LogEntryDto Entry, NewPrInfo? NewPr);

    /// <summary>PR vigente por ejercicio (1RM, rep-maxes, 1RM estimado y máximo de repeticiones).</summary>
    [HttpGet]
    public async Task<List<CurrentPrDto>> Current([FromQuery] Guid? athleteId, [FromServices] AthleteMetricsService metrics, CancellationToken ct) =>
        await metrics.GetCurrentPrsAsync(User.ResolveAthleteId(athleteId), ct);

    [HttpGet("history")]
    public async Task<List<PrHistoryItem>> History([FromQuery] Guid? athleteId, [FromQuery] int? exerciseId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var q = db.PersonalRecords.AsNoTracking().Include(p => p.Exercise).Where(p => p.AthleteId == id);
        if (exerciseId is not null) q = q.Where(p => p.ExerciseId == exerciseId);
        var rows = await q.OrderByDescending(p => p.AchievedOn).ThenByDescending(p => p.CreatedAt).Take(500).ToListAsync(ct);
        return rows.Select(p => new PrHistoryItem(p.Id, p.ExerciseId, p.Exercise!.Name, p.Exercise.Category, p.Reps, p.Value,
            p.PreviousValue, p.Exercise.Unit == ExerciseUnit.Kg ? "kg" : "reps", p.AchievedOn, p.Source)).ToList();
    }

    /// <summary>Últimos PRs del box (dashboard del coach / pizarra).</summary>
    [HttpGet("recent"), Authorize(Roles = Roles.Staff)]
    public async Task<List<RecentPrItem>> Recent([FromQuery] int days = 30, CancellationToken ct = default)
    {
        var since = clock.Today.AddDays(-Math.Clamp(days, 1, 365));
        var rows = await db.PersonalRecords.AsNoTracking().Include(p => p.Exercise).Include(p => p.Athlete).ThenInclude(a => a!.User)
            .Where(p => p.AchievedOn >= since)
            .OrderByDescending(p => p.AchievedOn).ThenByDescending(p => p.CreatedAt)
            .Take(100).ToListAsync(ct);
        return rows.Select(p => new RecentPrItem(p.Id, p.AthleteId, p.Athlete?.User?.FullName ?? "", p.Exercise!.Name, p.Reps,
            p.Value, p.PreviousValue, p.Exercise.Unit == ExerciseUnit.Kg ? "kg" : "reps", p.AchievedOn)).ToList();
    }

    /// <summary>Registra un levantamiento o serie de repeticiones; detecta PR automáticamente.</summary>
    [HttpPost("log")]
    public async Task<LogLiftResponse> Log(LogLiftRequest request, CancellationToken ct)
    {
        if (User.IsInRole(Roles.Nutritionist)) throw new AppException(403, "La nutrióloga no registra levantamientos.");
        var athleteId = User.ResolveAthleteId(request.AthleteId);
        var exercise = await db.Exercises.FirstOrDefaultAsync(e => e.Id == request.ExerciseId && e.IsActive, ct)
                       ?? throw new AppException(400, "El ejercicio no existe.");
        if (exercise.Category == ExerciseCategory.Strength && request.WeightKg is not > 0)
            throw new AppException(400, "Indica el peso levantado en kg.");
        var date = request.Date ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "La fecha no puede ser futura.");

        var log = new ExerciseLog
        {
            AthleteId = athleteId,
            ExerciseId = exercise.Id,
            Reps = request.Reps,
            WeightKg = exercise.Category == ExerciseCategory.Strength ? request.WeightKg : null,
            PerformedOn = date,
            Notes = request.Notes,
            CreatedBy = User.UserId()
        };
        db.ExerciseLogs.Add(log);

        var newPr = exercise.Category == ExerciseCategory.Strength
            ? await prService.EvaluateAsync(athleteId, exercise, request.Reps, request.WeightKg!.Value, date, PrSource.Log, log.Id, ct)
            : await prService.EvaluateAsync(athleteId, exercise, null, request.Reps, date, PrSource.Log, log.Id, ct);
        await db.SaveChangesAsync(ct);

        if (newPr is not null)
            await notifications.NotifyAsync(athleteId, "🏆 ¡Nuevo PR!", PrService.Describe(newPr), "PR", "/prs", ct);

        return new LogLiftResponse(ToDto(log, exercise), newPr);
    }

    [HttpGet("logs")]
    public async Task<List<LogEntryDto>> Logs([FromQuery] Guid? athleteId, [FromQuery] int? exerciseId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var q = db.ExerciseLogs.AsNoTracking().Include(l => l.Exercise).Where(l => l.AthleteId == id);
        if (exerciseId is not null) q = q.Where(l => l.ExerciseId == exerciseId);
        var rows = await q.OrderByDescending(l => l.PerformedOn).ThenByDescending(l => l.CreatedAt).Take(300).ToListAsync(ct);
        return rows.Select(l => ToDto(l, l.Exercise!)).ToList();
    }

    /// <summary>Elimina un PR (p. ej. capturado por error). El atleta solo puede borrar los propios registrados manualmente.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var pr = await db.PersonalRecords.FirstOrDefaultAsync(p => p.Id == id, ct) ?? throw new AppException(404, "PR no encontrado.");
        var allowed = User.IsInRole(Roles.Admin) || User.IsInRole(Roles.Coach)
                      || (User.IsAthlete() && pr.AthleteId == User.UserId() && pr.Source is PrSource.Log or PrSource.Manual);
        if (!allowed) throw new AppException(403, "No puedes eliminar este PR.");
        db.PersonalRecords.Remove(pr);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static LogEntryDto ToDto(ExerciseLog l, Exercise e) => new(
        l.Id, l.ExerciseId, e.Name, l.Reps, l.WeightKg, l.PerformedOn, l.Notes,
        l.WeightKg is > 0 ? PrService.EstimateOneRepMax(l.WeightKg.Value, l.Reps) : null);
}

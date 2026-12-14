using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;

namespace Vittoria.Api.Controllers;

/// <summary>Módulos de WODs y de resultados (leaderboard tipo pizarra + historial).</summary>
[ApiController]
[Route("api")]
[Authorize]
public sealed class WodsController(AppDbContext db, IGymClock clock, PrService prs, NotificationService notifications, AuditService audit) : ControllerBase
{
    public sealed record ResultDto(
        Guid Id, Guid WodId, string WodName, DateOnly Date, WodType WodType, ScoreType ScoreType,
        Guid AthleteId, string AthleteName, int? TimeSeconds, decimal? WeightKg, int? Rounds, int? Reps,
        Division Division, string? Notes, string Score, int? Rank);

    public sealed record WodDto(
        Guid Id, DateOnly Date, string Name, WodType Type, string Description, int? TimeCapMinutes, WodLevel Level,
        ScoreType ScoreType, int? ExerciseId, string? ExerciseName, int? RepScheme, int SortOrder, bool IsPublished,
        bool AiGenerated, string? CreatedByName, int ResultsCount, ResultDto? MyResult);

    public sealed record SaveWodRequest(
        DateOnly Date,
        [Required, MaxLength(120)] string Name,
        WodType Type,
        [Required, MaxLength(5000)] string Description,
        [Range(1, 240)] int? TimeCapMinutes,
        WodLevel Level = WodLevel.All,
        ScoreType ScoreType = ScoreType.ForTime,
        int? ExerciseId = null,
        [Range(1, 20)] int? RepScheme = null,
        int SortOrder = 0,
        bool IsPublished = true,
        bool AiGenerated = false,
        Guid? BranchId = null);

    public sealed record CopyWodRequest(DateOnly Date);

    public sealed record RegisterResultRequest(
        Guid? AthleteId,
        [Range(1, 86400)] int? TimeSeconds,
        [Range(0, 1000)] decimal? WeightKg,
        [Range(0, 10000)] int? Rounds,
        [Range(0, 100000)] int? Reps,
        Division Division = Division.RX,
        [MaxLength(1000)] string? Notes = null);

    public sealed record RegisterResultResponse(ResultDto Result, NewPrInfo? NewPr);
    public sealed record ExerciseDto(int Id, string Name, ExerciseCategory Category, ExerciseUnit Unit);

    // ------------------------------------------------------------------ Catálogo
    [HttpGet("exercises")]
    public async Task<List<ExerciseDto>> Exercises(CancellationToken ct) =>
        await db.Exercises.AsNoTracking().Where(e => e.IsActive).OrderBy(e => e.SortOrder)
            .Select(e => new ExerciseDto(e.Id, e.Name, e.Category, e.Unit)).ToListAsync(ct);

    // ------------------------------------------------------------------ WODs
    [HttpGet("wods")]
    public async Task<List<WodDto>> List([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct)
    {
        var start = from ?? clock.WeekStart(clock.Today);
        var end = to ?? start.AddDays(6);
        if (end.DayNumber - start.DayNumber > 62) end = start.AddDays(62);
        return await LoadWodsAsync(start, end, ct);
    }

    /// <summary>WOD del día.</summary>
    [HttpGet("wods/today")]
    public Task<List<WodDto>> Today(CancellationToken ct) => LoadWodsAsync(clock.Today, clock.Today, ct);

    [HttpGet("wods/{id:guid}")]
    public async Task<WodDto> Get(Guid id, CancellationToken ct)
    {
        var wod = await db.Wods.AsNoTracking().Include(w => w.Exercise).FirstOrDefaultAsync(w => w.Id == id, ct)
                  ?? throw new AppException(404, "WOD no encontrado.");
        if (User.IsAthlete() && (!wod.IsPublished || wod.Date > clock.Today))
            throw new AppException(404, "WOD no encontrado.");
        return (await MapWodsAsync([wod], ct))[0];
    }

    [HttpPost("wods"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<WodDto> Create(SaveWodRequest request, CancellationToken ct)
    {
        var wod = new Wod { CreatedBy = User.UserId() };
        await ApplyAsync(wod, request, ct);
        db.Wods.Add(wod);
        audit.Log("wod.create", "Wod", wod.Id, $"{wod.Date:yyyy-MM-dd} {wod.Name}");
        await db.SaveChangesAsync(ct);
        return await Get(wod.Id, ct);
    }

    [HttpPut("wods/{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<WodDto> Update(Guid id, SaveWodRequest request, CancellationToken ct)
    {
        var wod = await db.Wods.FirstOrDefaultAsync(w => w.Id == id, ct) ?? throw new AppException(404, "WOD no encontrado.");
        await ApplyAsync(wod, request, ct);
        wod.UpdatedAt = DateTime.UtcNow;
        audit.Log("wod.update", "Wod", id, wod.Name);
        await db.SaveChangesAsync(ct);
        return await Get(id, ct);
    }

    /// <summary>Programa una copia del WOD en otra fecha.</summary>
    [HttpPost("wods/{id:guid}/copy"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<WodDto> Copy(Guid id, CopyWodRequest request, CancellationToken ct)
    {
        var src = await db.Wods.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id, ct) ?? throw new AppException(404, "WOD no encontrado.");
        var copy = new Wod
        {
            Date = request.Date, Name = src.Name, Type = src.Type, Description = src.Description, TimeCapMinutes = src.TimeCapMinutes,
            Level = src.Level, ScoreType = src.ScoreType, ExerciseId = src.ExerciseId, RepScheme = src.RepScheme,
            BranchId = src.BranchId, SortOrder = src.SortOrder, IsPublished = src.IsPublished, AiGenerated = src.AiGenerated,
            CreatedBy = User.UserId()
        };
        db.Wods.Add(copy);
        audit.Log("wod.copy", "Wod", copy.Id, $"{src.Id} → {request.Date:yyyy-MM-dd}");
        await db.SaveChangesAsync(ct);
        return await Get(copy.Id, ct);
    }

    [HttpDelete("wods/{id:guid}"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var wod = await db.Wods.FirstOrDefaultAsync(w => w.Id == id, ct) ?? throw new AppException(404, "WOD no encontrado.");
        if (await db.WodResults.AnyAsync(r => r.WodId == id, ct))
            throw new AppException(409, "El WOD ya tiene resultados registrados; despublícalo en lugar de eliminarlo.");
        db.Wods.Remove(wod);
        audit.Log("wod.delete", "Wod", id, wod.Name);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    // ------------------------------------------------------------------ Resultados
    /// <summary>Leaderboard del WOD (RX primero, luego Scaled).</summary>
    [HttpGet("wods/{id:guid}/results")]
    public async Task<List<ResultDto>> Leaderboard(Guid id, CancellationToken ct)
    {
        var wod = await db.Wods.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id, ct) ?? throw new AppException(404, "WOD no encontrado.");
        var results = await db.WodResults.AsNoTracking().Include(r => r.Athlete).ThenInclude(a => a!.User)
            .Where(r => r.WodId == id).ToListAsync(ct);
        var rank = 0;
        return Rank(wod.ScoreType, results).Select(r => ToDto(r, wod, ++rank)).ToList();
    }

    [HttpPost("wods/{id:guid}/results")]
    public async Task<RegisterResultResponse> RegisterResult(Guid id, RegisterResultRequest request, CancellationToken ct)
    {
        if (User.IsInRole(Roles.Nutritionist)) throw new AppException(403, "La nutrióloga no registra resultados de WOD.");
        var athleteId = User.ResolveAthleteId(request.AthleteId);
        var wod = await db.Wods.Include(w => w.Exercise).FirstOrDefaultAsync(w => w.Id == id, ct)
                  ?? throw new AppException(404, "WOD no encontrado.");
        if (User.IsAthlete() && (wod.Date > clock.Today || !wod.IsPublished))
            throw new AppException(400, "Aún no puedes registrar resultados para este WOD.");
        if (!await db.Athletes.AnyAsync(a => a.Id == athleteId, ct))
            throw new AppException(404, "Atleta no encontrado.");
        ValidateScore(wod.ScoreType, request);

        var result = await db.WodResults.FirstOrDefaultAsync(r => r.WodId == id && r.AthleteId == athleteId, ct);
        if (result is null)
        {
            result = new WodResult { WodId = id, AthleteId = athleteId, PerformedOn = wod.Date };
            db.WodResults.Add(result);
        }
        result.TimeSeconds = request.TimeSeconds;
        result.WeightKg = request.WeightKg;
        result.Rounds = request.Rounds;
        result.Reps = request.Reps;
        result.Division = request.Division;
        result.Notes = request.Notes;
        result.RegisteredBy = User.UserId();
        result.UpdatedAt = DateTime.UtcNow;

        // Detección automática de PR para WODs ligados a un ejercicio.
        NewPrInfo? newPr = null;
        if (wod.Exercise is { } exercise)
        {
            if (exercise.Category == ExerciseCategory.Strength && request.WeightKg is > 0)
                newPr = await prs.EvaluateAsync(athleteId, exercise, wod.RepScheme ?? 1, request.WeightKg.Value, wod.Date, PrSource.WodResult, result.Id, ct);
            else if (exercise.Category == ExerciseCategory.Gymnastics && request.Reps is > 0)
                newPr = await prs.EvaluateAsync(athleteId, exercise, null, request.Reps.Value, wod.Date, PrSource.WodResult, result.Id, ct);
        }
        await db.SaveChangesAsync(ct);

        if (newPr is not null)
            await notifications.NotifyAsync(athleteId, "🏆 ¡Nuevo PR!", PrService.Describe(newPr), "PR", "/prs", ct);

        var saved = await db.WodResults.AsNoTracking().Include(r => r.Athlete).ThenInclude(a => a!.User).FirstAsync(r => r.Id == result.Id, ct);
        return new RegisterResultResponse(ToDto(saved, wod, null), newPr);
    }

    [HttpDelete("results/{id:guid}")]
    public async Task<IActionResult> DeleteResult(Guid id, CancellationToken ct)
    {
        var result = await db.WodResults.FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw new AppException(404, "Resultado no encontrado.");
        var canDelete = User.IsInRole(Roles.Admin) || User.IsInRole(Roles.Coach) || (User.IsAthlete() && result.AthleteId == User.UserId());
        if (!canDelete) throw new AppException(403, "No puedes eliminar este resultado.");
        db.WodResults.Remove(result);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Historial completo de resultados del atleta.</summary>
    [HttpGet("results")]
    public async Task<List<ResultDto>> History([FromQuery] Guid? athleteId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] WodType? type, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var q = db.WodResults.AsNoTracking().Include(r => r.Wod).Include(r => r.Athlete).ThenInclude(a => a!.User)
            .Where(r => r.AthleteId == id);
        if (from is not null) q = q.Where(r => r.PerformedOn >= from);
        if (to is not null) q = q.Where(r => r.PerformedOn <= to);
        if (type is not null) q = q.Where(r => r.Wod!.Type == type);
        var list = await q.OrderByDescending(r => r.PerformedOn).ThenByDescending(r => r.CreatedAt).Take(500).ToListAsync(ct);
        return list.Select(r => ToDto(r, r.Wod!, null)).ToList();
    }

    // ------------------------------------------------------------------ Helpers
    private async Task<List<WodDto>> LoadWodsAsync(DateOnly start, DateOnly end, CancellationToken ct)
    {
        var q = db.Wods.AsNoTracking().Include(w => w.Exercise).Where(w => w.Date >= start && w.Date <= end);
        if (User.IsAthlete())
        {
            var today = clock.Today;
            q = q.Where(w => w.IsPublished && w.Date <= today);
        }
        var wods = await q.OrderBy(w => w.Date).ThenBy(w => w.SortOrder).ThenBy(w => w.CreatedAt).ToListAsync(ct);
        return await MapWodsAsync(wods, ct);
    }

    private async Task<List<WodDto>> MapWodsAsync(List<Wod> wods, CancellationToken ct)
    {
        var ids = wods.Select(w => w.Id).ToList();
        var counts = await db.WodResults.Where(r => ids.Contains(r.WodId)).GroupBy(r => r.WodId)
            .Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var creatorIds = wods.Where(w => w.CreatedBy != null).Select(w => w.CreatedBy!.Value).Distinct().ToList();
        var creators = await db.Users.Where(u => creatorIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FirstName + " " + u.LastName, ct);

        var mine = new Dictionary<Guid, WodResult>();
        if (User.IsAthlete())
        {
            var me = User.UserId();
            mine = await db.WodResults.AsNoTracking().Include(r => r.Athlete).ThenInclude(a => a!.User)
                .Where(r => r.AthleteId == me && ids.Contains(r.WodId)).ToDictionaryAsync(r => r.WodId, ct);
        }

        return wods.Select(w => new WodDto(
            w.Id, w.Date, w.Name, w.Type, w.Description, w.TimeCapMinutes, w.Level, w.ScoreType,
            w.ExerciseId, w.Exercise?.Name, w.RepScheme, w.SortOrder, w.IsPublished, w.AiGenerated,
            w.CreatedBy is { } c && creators.TryGetValue(c, out var n) ? n : null,
            counts.GetValueOrDefault(w.Id),
            mine.TryGetValue(w.Id, out var r) ? ToDto(r, w, null) : null)).ToList();
    }

    private async Task ApplyAsync(Wod wod, SaveWodRequest r, CancellationToken ct)
    {
        Exercise? exercise = null;
        if (r.ExerciseId is not null)
            exercise = await db.Exercises.FirstOrDefaultAsync(e => e.Id == r.ExerciseId, ct)
                       ?? throw new AppException(400, "El ejercicio seleccionado no existe.");

        wod.Date = r.Date;
        wod.Name = r.Name.Trim();
        wod.Type = r.Type;
        wod.Description = r.Description.Trim();
        wod.TimeCapMinutes = r.TimeCapMinutes;
        wod.Level = r.Level;
        wod.ScoreType = r.ScoreType;
        wod.ExerciseId = r.ExerciseId;
        wod.RepScheme = exercise?.Category == ExerciseCategory.Strength ? (r.RepScheme ?? 1) : null;
        wod.BranchId = r.BranchId;
        wod.SortOrder = r.SortOrder;
        wod.IsPublished = r.IsPublished;
        wod.AiGenerated = r.AiGenerated;
    }

    private static void ValidateScore(ScoreType type, RegisterResultRequest r)
    {
        var ok = type switch
        {
            ScoreType.ForTime => r.TimeSeconds is > 0 || r.Reps is > 0,
            ScoreType.Amrap => r.Rounds is not null,
            ScoreType.Load => r.WeightKg is > 0,
            ScoreType.Reps => r.Reps is not null,
            _ => true
        };
        if (!ok)
        {
            throw new AppException(400, type switch
            {
                ScoreType.ForTime => "Registra tu tiempo (o las repeticiones si no terminaste en el time cap).",
                ScoreType.Amrap => "Registra las rondas completadas (y repeticiones extra).",
                ScoreType.Load => "Registra el peso utilizado en kg.",
                _ => "Registra las repeticiones."
            });
        }
    }

    private static IEnumerable<WodResult> Rank(ScoreType type, List<WodResult> results) => type switch
    {
        ScoreType.ForTime => results.OrderBy(r => r.Division).ThenBy(r => r.TimeSeconds is null ? 1 : 0)
            .ThenBy(r => r.TimeSeconds).ThenByDescending(r => r.Reps ?? 0),
        ScoreType.Amrap => results.OrderBy(r => r.Division).ThenByDescending(r => r.Rounds ?? -1).ThenByDescending(r => r.Reps ?? 0),
        ScoreType.Load => results.OrderBy(r => r.Division).ThenByDescending(r => r.WeightKg ?? 0),
        ScoreType.Reps => results.OrderBy(r => r.Division).ThenByDescending(r => r.Reps ?? 0),
        _ => results.OrderBy(r => r.CreatedAt)
    };

    private static ResultDto ToDto(WodResult r, Wod wod, int? rank) => new(
        r.Id, r.WodId, wod.Name, r.PerformedOn, wod.Type, wod.ScoreType, r.AthleteId, r.Athlete?.User?.FullName ?? "",
        r.TimeSeconds, r.WeightKg, r.Rounds, r.Reps, r.Division, r.Notes,
        ScoreFormatter.Format(wod.ScoreType, r.TimeSeconds, r.Rounds, r.Reps, r.WeightKg), rank);
}

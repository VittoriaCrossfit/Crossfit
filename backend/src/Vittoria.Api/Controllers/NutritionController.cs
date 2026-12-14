using System.ComponentModel.DataAnnotations;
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

/// <summary>
/// Módulo de nutrición: evaluaciones corporales (composición y medidas), comparativos,
/// planes de alimentación (archivos) y observaciones de la nutrióloga.
/// Escritura: Administrador y Nutrióloga. Lectura: personal y el propio atleta.
/// </summary>
[ApiController]
[Route("api/nutrition")]
[Authorize]
public sealed class NutritionController(AppDbContext db, IGymClock clock, IFileStorage storage, NotificationService notifications,
    IOptions<AppOptions> appOptions, IOptions<StorageOptions> storageOptions, AuditService audit) : ControllerBase
{
    public sealed record EvaluationDto(
        Guid Id, Guid AthleteId, DateOnly EvaluationDate, decimal WeightKg, decimal? HeightCm, decimal? Bmi, string? BmiCategory,
        decimal? BodyFatPct, decimal? MuscleMassKg, decimal? VisceralFat, decimal? BodyWaterPct, decimal? BoneMassKg,
        int? BasalMetabolismKcal, decimal? NeckCm, decimal? ChestCm, decimal? WaistCm, decimal? AbdomenCm, decimal? HipCm,
        decimal? ArmCm, decimal? ThighCm, decimal? CalfCm, string? Observations, string? NutritionistName,
        decimal? WeightDelta, decimal? BodyFatDelta, decimal? MuscleDelta);

    public sealed record SaveEvaluationRequest(
        Guid AthleteId,
        DateOnly? EvaluationDate,
        [Range(20, 350)] decimal WeightKg,
        [Range(100, 250)] decimal? HeightCm,
        [Range(2, 70)] decimal? BodyFatPct,
        [Range(5, 150)] decimal? MuscleMassKg,
        [Range(1, 60)] decimal? VisceralFat,
        [Range(20, 80)] decimal? BodyWaterPct,
        [Range(0.5, 10)] decimal? BoneMassKg,
        [Range(500, 6000)] int? BasalMetabolismKcal,
        [Range(10, 100)] decimal? NeckCm,
        [Range(40, 200)] decimal? ChestCm,
        [Range(40, 200)] decimal? WaistCm,
        [Range(40, 200)] decimal? AbdomenCm,
        [Range(40, 200)] decimal? HipCm,
        [Range(10, 80)] decimal? ArmCm,
        [Range(20, 120)] decimal? ThighCm,
        [Range(15, 70)] decimal? CalfCm,
        [MaxLength(2000)] string? Observations);

    public sealed record MetricDiff(string Key, string Label, string Unit, decimal? From, decimal? To, decimal? Change, decimal? ChangePct,
        bool LowerIsBetter);

    public sealed record ComparisonDto(EvaluationDto From, EvaluationDto To, int Days, IReadOnlyList<MetricDiff> Metrics);

    public sealed record WeightPoint(DateOnly Date, decimal WeightKg, decimal? BodyFatPct, decimal? MuscleMassKg, decimal? Bmi);

    public sealed record DietDto(Guid Id, Guid AthleteId, string Title, string? Description, string? FileName, string? FileUrl,
        string? ContentType, DateOnly StartDate, DateOnly? EndDate, bool IsActive, string? NutritionistName, DateTime CreatedAt);

    public sealed class SaveDietForm
    {
        public Guid AthleteId { get; set; }
        [Required, MaxLength(150)] public string Title { get; set; } = "";
        [MaxLength(4000)] public string? Description { get; set; }
        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }
        public IFormFile? File { get; set; }
    }

    public sealed record NoteDto(Guid Id, Guid AthleteId, string Note, DateOnly NoteDate, string? AuthorName, DateTime CreatedAt);
    public sealed record SaveNoteRequest(Guid AthleteId, [Required, MaxLength(4000)] string Note, DateOnly? NoteDate);

    public sealed record PendingBodyEvaluation(Guid AthleteId, string AthleteName, string? NutritionistName, DateOnly? LastEvaluation,
        int? DaysSince, bool HasNutritionPlan, string Reason);

    // ------------------------------------------------------------------ Evaluaciones
    [HttpGet("evaluations")]
    public async Task<List<EvaluationDto>> Evaluations([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.BodyEvaluations.AsNoTracking().Where(e => e.AthleteId == id)
            .OrderBy(e => e.EvaluationDate).ThenBy(e => e.CreatedAt).ToListAsync(ct);
        var names = await NutritionistNamesAsync(rows.Select(r => r.NutritionistId), ct);
        var result = new List<EvaluationDto>();
        BodyEvaluation? prev = null;
        foreach (var e in rows)
        {
            result.Add(ToDto(e, prev, names));
            prev = e;
        }
        result.Reverse(); // más reciente primero
        return result;
    }

    /// <summary>Serie para la gráfica de historial de peso por fecha.</summary>
    [HttpGet("weight-history")]
    public async Task<List<WeightPoint>> WeightHistory([FromQuery] Guid? athleteId, [FromQuery] int months = 12, CancellationToken ct = default)
    {
        var id = User.ResolveAthleteId(athleteId);
        var since = clock.Today.AddMonths(-Math.Clamp(months, 1, 60));
        return await db.BodyEvaluations.AsNoTracking().Where(e => e.AthleteId == id && e.EvaluationDate >= since)
            .OrderBy(e => e.EvaluationDate).ThenBy(e => e.CreatedAt)
            .Select(e => new WeightPoint(e.EvaluationDate, e.WeightKg, e.BodyFatPct, e.MuscleMassKg, e.Bmi))
            .ToListAsync(ct);
    }

    [HttpGet("evaluations/{id:guid}")]
    public async Task<EvaluationDto> GetEvaluation(Guid id, CancellationToken ct)
    {
        var e = await db.BodyEvaluations.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Evaluación no encontrada.");
        User.EnsureAthleteAccess(e.AthleteId);
        var prev = await PreviousAsync(e, ct);
        return ToDto(e, prev, await NutritionistNamesAsync([e.NutritionistId], ct));
    }

    [HttpPost("evaluations"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<EvaluationDto> CreateEvaluation(SaveEvaluationRequest request, CancellationToken ct)
    {
        var athlete = await db.Athletes.FirstOrDefaultAsync(a => a.Id == request.AthleteId, ct) ?? throw new AppException(404, "Atleta no encontrado.");
        var e = new BodyEvaluation { AthleteId = athlete.Id, NutritionistId = User.UserId() };
        Apply(e, request, athlete);
        db.BodyEvaluations.Add(e);
        audit.Log("nutrition.evaluation.create", "BodyEvaluation", e.Id, $"{e.EvaluationDate:yyyy-MM-dd}");
        await db.SaveChangesAsync(ct);

        await notifications.NotifyAsync(athlete.Id, "Nueva evaluación corporal",
            $"Peso {e.WeightKg:0.#} kg" + (e.BodyFatPct is null ? "" : $" · Grasa {e.BodyFatPct:0.#}%") +
            (e.MuscleMassKg is null ? "" : $" · Músculo {e.MuscleMassKg:0.#} kg"), "Nutrition", "/nutrition", ct);
        return await GetEvaluation(e.Id, ct);
    }

    [HttpPut("evaluations/{id:guid}"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<EvaluationDto> UpdateEvaluation(Guid id, SaveEvaluationRequest request, CancellationToken ct)
    {
        var e = await db.BodyEvaluations.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Evaluación no encontrada.");
        var athlete = await db.Athletes.FirstAsync(a => a.Id == e.AthleteId, ct);
        Apply(e, request, athlete);
        audit.Log("nutrition.evaluation.update", "BodyEvaluation", id);
        await db.SaveChangesAsync(ct);
        return await GetEvaluation(id, ct);
    }

    [HttpDelete("evaluations/{id:guid}"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<IActionResult> DeleteEvaluation(Guid id, CancellationToken ct)
    {
        var e = await db.BodyEvaluations.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new AppException(404, "Evaluación no encontrada.");
        db.BodyEvaluations.Remove(e);
        audit.Log("nutrition.evaluation.delete", "BodyEvaluation", id);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Comparativo histórico entre dos evaluaciones (por defecto: la primera vs. la más reciente).</summary>
    [HttpGet("compare")]
    public async Task<ComparisonDto> Compare([FromQuery] Guid? athleteId, [FromQuery] Guid? fromId, [FromQuery] Guid? toId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.BodyEvaluations.AsNoTracking().Where(e => e.AthleteId == id)
            .OrderBy(e => e.EvaluationDate).ThenBy(e => e.CreatedAt).ToListAsync(ct);
        if (rows.Count < 2) throw new AppException(400, "Se necesitan al menos dos evaluaciones para comparar.");

        var from = fromId is null ? rows[0] : rows.FirstOrDefault(r => r.Id == fromId) ?? throw new AppException(404, "Evaluación inicial no encontrada.");
        var to = toId is null ? rows[^1] : rows.FirstOrDefault(r => r.Id == toId) ?? throw new AppException(404, "Evaluación final no encontrada.");
        if (from.EvaluationDate > to.EvaluationDate) (from, to) = (to, from);

        var names = await NutritionistNamesAsync([from.NutritionistId, to.NutritionistId], ct);
        var metrics = new List<MetricDiff>
        {
            Diff("weight", "Peso", "kg", from.WeightKg, to.WeightKg, true),
            Diff("bmi", "IMC", "", from.Bmi, to.Bmi, true),
            Diff("bodyFat", "% Grasa", "%", from.BodyFatPct, to.BodyFatPct, true),
            Diff("muscle", "Masa muscular", "kg", from.MuscleMassKg, to.MuscleMassKg, false),
            Diff("visceral", "Grasa visceral", "", from.VisceralFat, to.VisceralFat, true),
            Diff("water", "Agua corporal", "%", from.BodyWaterPct, to.BodyWaterPct, false),
            Diff("bone", "Masa ósea", "kg", from.BoneMassKg, to.BoneMassKg, false),
            Diff("bmr", "Metabolismo basal", "kcal", from.BasalMetabolismKcal, to.BasalMetabolismKcal, false),
            Diff("neck", "Cuello", "cm", from.NeckCm, to.NeckCm, true),
            Diff("chest", "Pecho", "cm", from.ChestCm, to.ChestCm, false),
            Diff("waist", "Cintura", "cm", from.WaistCm, to.WaistCm, true),
            Diff("abdomen", "Abdomen", "cm", from.AbdomenCm, to.AbdomenCm, true),
            Diff("hip", "Cadera", "cm", from.HipCm, to.HipCm, true),
            Diff("arm", "Brazo", "cm", from.ArmCm, to.ArmCm, false),
            Diff("thigh", "Muslo", "cm", from.ThighCm, to.ThighCm, false),
            Diff("calf", "Pantorrilla", "cm", from.CalfCm, to.CalfCm, false)
        };
        return new ComparisonDto(ToDto(from, null, names), ToDto(to, null, names), to.EvaluationDate.DayNumber - from.EvaluationDate.DayNumber,
            metrics.Where(m => m.From is not null || m.To is not null).ToList());
    }

    /// <summary>Atletas sin evaluación corporal reciente (dashboard de la nutrióloga).</summary>
    [HttpGet("pending"), Authorize(Roles = Roles.Staff)]
    public async Task<List<PendingBodyEvaluation>> Pending([FromQuery] bool mine = false, CancellationToken ct = default)
    {
        var today = clock.Today;
        var limit = today.AddDays(-appOptions.Value.BodyEvaluationEveryDays);
        var me = User.UserId();
        var q = db.Athletes.AsNoTracking().Where(a => a.User!.IsActive && a.User.DeletedAt == null);
        if (mine) q = q.Where(a => a.NutritionistId == me);

        var rows = await q.Select(a => new
        {
            a.Id,
            Name = a.User!.FirstName + " " + a.User.LastName,
            NutritionistName = a.Nutritionist != null ? a.Nutritionist.FirstName + " " + a.Nutritionist.LastName : null,
            a.NutritionistId,
            Last = db.BodyEvaluations.Where(e => e.AthleteId == a.Id).Max(e => (DateOnly?)e.EvaluationDate),
            HasPlan = db.Memberships.Any(m => m.AthleteId == a.Id && m.Status == MembershipStatus.Active
                                              && m.StartDate <= today && m.EndDate >= today && m.Plan!.IncludesNutrition)
        }).ToListAsync(ct);

        return rows
            .Where(r => (r.HasPlan || r.NutritionistId != null) && (r.Last is null || r.Last < limit))
            .OrderBy(r => r.Last ?? DateOnly.MinValue)
            .Select(r => new PendingBodyEvaluation(r.Id, r.Name, r.NutritionistName, r.Last,
                r.Last is null ? null : today.DayNumber - r.Last.Value.DayNumber, r.HasPlan,
                r.Last is null ? "Sin evaluación inicial" : $"Última evaluación hace {today.DayNumber - r.Last.Value.DayNumber} días"))
            .ToList();
    }

    // ------------------------------------------------------------------ Planes de alimentación
    [HttpGet("diets")]
    public async Task<List<DietDto>> Diets([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.DietPlans.AsNoTracking().Where(d => d.AthleteId == id)
            .OrderByDescending(d => d.IsActive).ThenByDescending(d => d.StartDate).ToListAsync(ct);
        var names = await NutritionistNamesAsync(rows.Select(r => r.NutritionistId), ct);
        return rows.Select(d => ToDto(d, names)).ToList();
    }

    [HttpPost("diets"), Authorize(Roles = Roles.AdminNutritionist)]
    [RequestSizeLimit(30 * 1024 * 1024)]
    public async Task<DietDto> CreateDiet([FromForm] SaveDietForm form, CancellationToken ct)
    {
        if (!await db.Athletes.AnyAsync(a => a.Id == form.AthleteId, ct)) throw new AppException(404, "Atleta no encontrado.");
        var start = form.StartDate ?? clock.Today;
        if (form.EndDate is not null && form.EndDate < start) throw new AppException(400, "La fecha final debe ser posterior a la inicial.");

        var diet = new DietPlan
        {
            AthleteId = form.AthleteId,
            NutritionistId = User.UserId(),
            Title = form.Title.Trim(),
            Description = form.Description,
            StartDate = start,
            EndDate = form.EndDate,
            IsActive = true
        };
        if (form.File is not null)
        {
            UploadRules.EnsureDocument(form.File, storageOptions.Value.MaxUploadMb);
            await using var stream = form.File.OpenReadStream();
            diet.FileKey = await storage.SaveAsync(stream, form.File.FileName, form.File.ContentType, "diets", ct);
            diet.FileName = Path.GetFileName(form.File.FileName);
            diet.ContentType = form.File.ContentType;
        }

        // Solo un plan activo a la vez.
        await db.DietPlans.Where(d => d.AthleteId == form.AthleteId && d.IsActive)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsActive, false), ct);
        db.DietPlans.Add(diet);
        audit.Log("nutrition.diet.create", "DietPlan", diet.Id, diet.Title);
        await db.SaveChangesAsync(ct);

        await notifications.NotifyAsync(form.AthleteId, "Nuevo plan de alimentación",
            $"Tu nutrióloga te asignó: {diet.Title}.", "Nutrition", "/nutrition", ct);
        var names = await NutritionistNamesAsync([diet.NutritionistId], ct);
        return ToDto(diet, names);
    }

    [HttpPost("diets/{id:guid}/toggle"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<DietDto> ToggleDiet(Guid id, CancellationToken ct)
    {
        var diet = await db.DietPlans.FirstOrDefaultAsync(d => d.Id == id, ct) ?? throw new AppException(404, "Plan no encontrado.");
        if (!diet.IsActive)
        {
            await db.DietPlans.Where(d => d.AthleteId == diet.AthleteId && d.IsActive && d.Id != id)
                .ExecuteUpdateAsync(s => s.SetProperty(d => d.IsActive, false), ct);
        }
        diet.IsActive = !diet.IsActive;
        await db.SaveChangesAsync(ct);
        return ToDto(diet, await NutritionistNamesAsync([diet.NutritionistId], ct));
    }

    [HttpDelete("diets/{id:guid}"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<IActionResult> DeleteDiet(Guid id, CancellationToken ct)
    {
        var diet = await db.DietPlans.FirstOrDefaultAsync(d => d.Id == id, ct) ?? throw new AppException(404, "Plan no encontrado.");
        db.DietPlans.Remove(diet);
        audit.Log("nutrition.diet.delete", "DietPlan", id, diet.Title);
        await db.SaveChangesAsync(ct);
        if (diet.FileKey is not null) await storage.DeleteAsync(diet.FileKey, ct);
        return NoContent();
    }

    // ------------------------------------------------------------------ Observaciones
    [HttpGet("notes")]
    public async Task<List<NoteDto>> Notes([FromQuery] Guid? athleteId, CancellationToken ct)
    {
        var id = User.ResolveAthleteId(athleteId);
        var rows = await db.NutritionNotes.AsNoTracking().Where(n => n.AthleteId == id)
            .OrderByDescending(n => n.NoteDate).ThenByDescending(n => n.CreatedAt).Take(200).ToListAsync(ct);
        var names = await NutritionistNamesAsync(rows.Select(r => r.AuthorId), ct);
        return rows.Select(n => new NoteDto(n.Id, n.AthleteId, n.Note, n.NoteDate,
            n.AuthorId is { } a && names.TryGetValue(a, out var name) ? name : null, n.CreatedAt)).ToList();
    }

    [HttpPost("notes"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<NoteDto> CreateNote(SaveNoteRequest request, CancellationToken ct)
    {
        if (!await db.Athletes.AnyAsync(a => a.Id == request.AthleteId, ct)) throw new AppException(404, "Atleta no encontrado.");
        var note = new NutritionNote
        {
            AthleteId = request.AthleteId,
            AuthorId = User.UserId(),
            Note = request.Note.Trim(),
            NoteDate = request.NoteDate ?? clock.Today
        };
        db.NutritionNotes.Add(note);
        await db.SaveChangesAsync(ct);
        return new NoteDto(note.Id, note.AthleteId, note.Note, note.NoteDate, User.FindFirst("name")?.Value, note.CreatedAt);
    }

    [HttpDelete("notes/{id:guid}"), Authorize(Roles = Roles.AdminNutritionist)]
    public async Task<IActionResult> DeleteNote(Guid id, CancellationToken ct)
    {
        var deleted = await db.NutritionNotes.Where(n => n.Id == id).ExecuteDeleteAsync(ct);
        if (deleted == 0) throw new AppException(404, "Observación no encontrada.");
        return NoContent();
    }

    // ------------------------------------------------------------------ Helpers
    public static decimal? ComputeBmi(decimal weightKg, decimal? heightCm)
    {
        if (heightCm is not > 0) return null;
        var m = heightCm.Value / 100m;
        return Math.Round(weightKg / (m * m), 1);
    }

    public static string? BmiCategory(decimal? bmi) => bmi switch
    {
        null => null,
        < 18.5m => "Bajo peso",
        < 25m => "Normal",
        < 30m => "Sobrepeso",
        < 35m => "Obesidad I",
        < 40m => "Obesidad II",
        _ => "Obesidad III"
    };

    private void Apply(BodyEvaluation e, SaveEvaluationRequest r, Athlete athlete)
    {
        var date = r.EvaluationDate ?? clock.Today;
        if (date > clock.Today) throw new AppException(400, "La fecha no puede ser futura.");
        var height = r.HeightCm ?? athlete.HeightCm;
        if (r.HeightCm is not null) athlete.HeightCm = r.HeightCm; // mantiene actualizada la estatura del perfil

        e.EvaluationDate = date;
        e.WeightKg = r.WeightKg;
        e.HeightCm = height;
        e.Bmi = ComputeBmi(r.WeightKg, height);
        e.BodyFatPct = r.BodyFatPct;
        e.MuscleMassKg = r.MuscleMassKg;
        e.VisceralFat = r.VisceralFat;
        e.BodyWaterPct = r.BodyWaterPct;
        e.BoneMassKg = r.BoneMassKg;
        e.BasalMetabolismKcal = r.BasalMetabolismKcal;
        e.NeckCm = r.NeckCm;
        e.ChestCm = r.ChestCm;
        e.WaistCm = r.WaistCm;
        e.AbdomenCm = r.AbdomenCm;
        e.HipCm = r.HipCm;
        e.ArmCm = r.ArmCm;
        e.ThighCm = r.ThighCm;
        e.CalfCm = r.CalfCm;
        e.Observations = r.Observations;
    }

    private Task<BodyEvaluation?> PreviousAsync(BodyEvaluation e, CancellationToken ct) =>
        db.BodyEvaluations.AsNoTracking()
            .Where(x => x.AthleteId == e.AthleteId && x.Id != e.Id &&
                        (x.EvaluationDate < e.EvaluationDate || (x.EvaluationDate == e.EvaluationDate && x.CreatedAt < e.CreatedAt)))
            .OrderByDescending(x => x.EvaluationDate).ThenByDescending(x => x.CreatedAt)
            .FirstOrDefaultAsync(ct);

    private async Task<Dictionary<Guid, string>> NutritionistNamesAsync(IEnumerable<Guid?> ids, CancellationToken ct)
    {
        var list = ids.Where(i => i is not null).Select(i => i!.Value).Distinct().ToList();
        if (list.Count == 0) return new Dictionary<Guid, string>();
        return await db.Users.AsNoTracking().Where(u => list.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FirstName + " " + u.LastName, ct);
    }

    private static MetricDiff Diff(string key, string label, string unit, decimal? from, decimal? to, bool lowerIsBetter)
    {
        decimal? change = from is not null && to is not null ? to - from : null;
        decimal? pct = change is not null && from is not 0 ? Math.Round(change.Value / from!.Value * 100, 1) : null;
        return new MetricDiff(key, label, unit, from, to, change is null ? null : Math.Round(change.Value, 1), pct, lowerIsBetter);
    }

    private static EvaluationDto ToDto(BodyEvaluation e, BodyEvaluation? prev, IReadOnlyDictionary<Guid, string> names) => new(
        e.Id, e.AthleteId, e.EvaluationDate, e.WeightKg, e.HeightCm, e.Bmi, BmiCategory(e.Bmi), e.BodyFatPct, e.MuscleMassKg,
        e.VisceralFat, e.BodyWaterPct, e.BoneMassKg, e.BasalMetabolismKcal, e.NeckCm, e.ChestCm, e.WaistCm, e.AbdomenCm,
        e.HipCm, e.ArmCm, e.ThighCm, e.CalfCm, e.Observations,
        e.NutritionistId is { } n && names.TryGetValue(n, out var name) ? name : null,
        prev is null ? null : e.WeightKg - prev.WeightKg,
        prev is null ? null : e.BodyFatPct - prev.BodyFatPct,
        prev is null ? null : e.MuscleMassKg - prev.MuscleMassKg);

    private DietDto ToDto(DietPlan d, IReadOnlyDictionary<Guid, string> names) => new(
        d.Id, d.AthleteId, d.Title, d.Description, d.FileName, d.FileKey is null ? null : storage.GetReadUrl(d.FileKey),
        d.ContentType, d.StartDate, d.EndDate, d.IsActive,
        d.NutritionistId is { } n && names.TryGetValue(n, out var name) ? name : null, d.CreatedAt);
}

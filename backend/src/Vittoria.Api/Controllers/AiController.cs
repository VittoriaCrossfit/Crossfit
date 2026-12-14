using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;
using Vittoria.Api.Services.Ai;

namespace Vittoria.Api.Controllers;

/// <summary>Módulo de IA: alertas inteligentes, análisis de rendimiento/nutrición y asistente de WODs.</summary>
[ApiController]
[Route("api/ai")]
[Authorize]
public sealed class AiController(AppDbContext db, AiService ai, AlertEngine alertEngine) : ControllerBase
{
    public sealed record AlertDto(Guid Id, Guid? AthleteId, string? AthleteName, AlertType Type, AlertSeverity Severity,
        AlertAudience Audience, string Title, string Message, bool IsRead, DateTime? ResolvedAt, DateTime CreatedAt);

    public sealed record RunResult(int Created);
    public sealed record AiStatus(bool AzureOpenAi, string Engine);
    public sealed record GenerateWodResponse(GeneratedWod Wod, int? ExerciseId);

    // ------------------------------------------------------------------ Alertas
    /// <summary>Alertas visibles para el rol actual. status: open (por defecto) | resolved | all.</summary>
    [HttpGet("alerts")]
    public async Task<List<AlertDto>> Alerts([FromQuery] string? status, [FromQuery] Guid? athleteId, [FromQuery] AlertType? type,
        [FromQuery] int take = 100, CancellationToken ct = default)
    {
        var q = VisibleAlerts();
        if (athleteId is not null) q = q.Where(a => a.AthleteId == athleteId);
        if (type is not null) q = q.Where(a => a.Type == type);
        q = status switch
        {
            "resolved" => q.Where(a => a.ResolvedAt != null),
            "all" => q,
            _ => q.Where(a => a.ResolvedAt == null)
        };
        var rows = await q.Include(a => a.Athlete).ThenInclude(x => x!.User)
            .OrderBy(a => a.ResolvedAt != null).ThenBy(a => a.IsRead)
            .ThenByDescending(a => a.Severity == AlertSeverity.Critical ? 3 : a.Severity == AlertSeverity.Warning ? 2 : a.Severity == AlertSeverity.Info ? 1 : 0)
            .ThenByDescending(a => a.CreatedAt)
            .Take(Math.Clamp(take, 1, 500)).ToListAsync(ct);
        return rows.Select(a => new AlertDto(a.Id, a.AthleteId, a.Athlete?.User?.FullName, a.Type, a.Severity, a.Audience,
            a.Title, a.Message, a.IsRead, a.ResolvedAt, a.CreatedAt)).ToList();
    }

    /// <summary>Ejecuta el motor de alertas en este momento (también corre automáticamente cada 6 horas).</summary>
    [HttpPost("alerts/run"), Authorize(Roles = Roles.Staff)]
    public async Task<RunResult> Run(CancellationToken ct) => new(await alertEngine.RunAsync(ct));

    [HttpPost("alerts/{id:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken ct)
    {
        var updated = await VisibleAlerts().Where(a => a.Id == id).ExecuteUpdateAsync(s => s.SetProperty(a => a.IsRead, true), ct);
        return updated == 0 ? throw new AppException(404, "Alerta no encontrada.") : NoContent();
    }

    [HttpPost("alerts/read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken ct)
    {
        await VisibleAlerts().Where(a => !a.IsRead).ExecuteUpdateAsync(s => s.SetProperty(a => a.IsRead, true), ct);
        return NoContent();
    }

    [HttpPost("alerts/{id:guid}/resolve"), Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> Resolve(Guid id, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var updated = await VisibleAlerts().Where(a => a.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(a => a.ResolvedAt, now).SetProperty(a => a.IsRead, true), ct);
        return updated == 0 ? throw new AppException(404, "Alerta no encontrada.") : NoContent();
    }

    // ------------------------------------------------------------------ Análisis
    /// <summary>Análisis de rendimiento (PRs, asistencia, frecuencia) o de nutrición (peso, grasa, músculo).</summary>
    [HttpGet("analysis")]
    public async Task<AiAnalysisDto> Analysis([FromQuery] Guid? athleteId, [FromQuery] InsightKind kind = InsightKind.Performance,
        [FromQuery] bool refresh = false, CancellationToken ct = default)
    {
        var id = User.ResolveAthleteId(athleteId);
        if (!await db.Athletes.AnyAsync(a => a.Id == id, ct)) throw new AppException(404, "Atleta no encontrado.");
        return await ai.AnalyzeAsync(id, kind, refresh, ct);
    }

    // ------------------------------------------------------------------ Asistente de WODs
    [HttpPost("wod-generator"), Authorize(Roles = Roles.AdminCoach)]
    public async Task<GenerateWodResponse> GenerateWod(GenerateWodRequest request, CancellationToken ct)
    {
        var wod = await ai.GenerateWodAsync(request, ct);
        int? exerciseId = null;
        if (!string.IsNullOrWhiteSpace(wod.ExerciseName))
        {
            var name = wod.ExerciseName.Trim().ToLower();
            exerciseId = await db.Exercises.Where(e => e.Name.ToLower() == name).Select(e => (int?)e.Id).FirstOrDefaultAsync(ct);
        }
        return new GenerateWodResponse(wod, exerciseId);
    }

    [HttpGet("status")]
    public AiStatus Status() => new(ai.AzureConfigured, ai.AzureConfigured ? "Azure OpenAI" : "Motor de reglas local");

    /// <summary>Filtra las alertas según el rol: cada quien ve las de su área; el atleta solo sus logros.</summary>
    private IQueryable<AiAlert> VisibleAlerts()
    {
        var q = db.AiAlerts.AsQueryable();
        if (User.IsInRole(Roles.Admin)) return q;
        if (User.IsInRole(Roles.Coach)) return q.Where(a => a.Audience == AlertAudience.Coach || a.Audience == AlertAudience.All);
        if (User.IsInRole(Roles.Nutritionist)) return q.Where(a => a.Audience == AlertAudience.Nutritionist || a.Audience == AlertAudience.All);
        var me = User.UserId();
        return q.Where(a => a.AthleteId == me && a.Audience == AlertAudience.All);
    }
}

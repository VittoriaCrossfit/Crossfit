using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services.Ai;

/// <summary>Cliente mínimo de Azure OpenAI (Chat Completions REST) con respuesta en JSON.</summary>
public sealed class AzureOpenAiClient(IHttpClientFactory httpFactory, IOptions<AzureOpenAiOptions> options)
{
    public bool IsConfigured => options.Value.IsConfigured;
    public string Deployment => options.Value.Deployment;

    public async Task<string> ChatJsonAsync(string systemPrompt, string userPrompt, CancellationToken ct)
    {
        var o = options.Value;
        if (!o.IsConfigured) throw new InvalidOperationException("Azure OpenAI no está configurado.");

        var url = $"{o.Endpoint!.TrimEnd('/')}/openai/deployments/{Uri.EscapeDataString(o.Deployment)}/chat/completions?api-version={o.ApiVersion}";
        var payload = new Dictionary<string, object>
        {
            ["messages"] = new object[]
            {
                new { role = "system", content = systemPrompt },
                new { role = "user", content = userPrompt }
            },
            ["response_format"] = new { type = "json_object" }
        };
        if (o.Temperature is not null) payload["temperature"] = o.Temperature.Value;

        using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(payload) };
        request.Headers.Add("api-key", o.ApiKey);
        var client = httpFactory.CreateClient("azure-openai");
        using var response = await client.SendAsync(request, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException($"Azure OpenAI respondió {(int)response.StatusCode}: {body[..Math.Min(400, body.Length)]}");

        using var doc = JsonDocument.Parse(body);
        return doc.RootElement.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString() ?? "{}";
    }
}

public sealed record AiAnalysisDto(
    InsightKind Kind, string Source, string Summary, IReadOnlyList<string> Highlights,
    IReadOnlyList<string> Recommendations, string RiskLevel, DateTime GeneratedAt);

// Nota: en records, las validaciones van sobre el parámetro (sin "property:") para que ASP.NET Core las aplique.
public sealed record GenerateWodRequest(
    WodLevel Level,
    [Range(5, 90)] int DurationMinutes,
    WodGoal Goal,
    WodType? Type,
    [MaxLength(300)] string? Equipment,
    DateOnly? Date);

public sealed record GeneratedWod(
    string Name, WodType Type, string Description, int? TimeCapMinutes, WodLevel Level, ScoreType ScoreType,
    string? ExerciseName, int? RepScheme, string CoachNotes, string Source);

/// <summary>
/// Análisis de rendimiento/nutrición y asistente de WODs. Usa Azure OpenAI si está configurado;
/// si no (o si falla), usa un motor de reglas local para que la función nunca quede vacía.
/// </summary>
public sealed class AiService(AppDbContext db, AthleteMetricsService metrics, AzureOpenAiClient openAi,
    WodGenerator generator, ILogger<AiService> logger)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    public bool AzureConfigured => openAi.IsConfigured;

    public async Task<AiAnalysisDto> AnalyzeAsync(Guid athleteId, InsightKind kind, bool refresh, CancellationToken ct)
    {
        if (!refresh)
        {
            var since = DateTime.UtcNow.AddHours(-24);
            var cached = await db.AiInsights.AsNoTracking()
                .Where(i => i.AthleteId == athleteId && i.Kind == kind && i.CreatedAt >= since)
                .OrderByDescending(i => i.CreatedAt).FirstOrDefaultAsync(ct);
            if (cached is not null)
            {
                try
                {
                    var parsed = JsonSerializer.Deserialize<AiAnalysisDto>(cached.Content, Json);
                    if (parsed is not null) return parsed;
                }
                catch (JsonException) { /* se regenera */ }
            }
        }

        var context = await metrics.BuildAiContextAsync(athleteId, ct);
        AiAnalysisDto result;
        if (openAi.IsConfigured)
        {
            try
            {
                result = await AnalyzeWithAzureAsync(kind, context, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Falló Azure OpenAI; se usa el análisis por reglas");
                result = RuleBasedAnalysis(kind, context);
            }
        }
        else
        {
            result = RuleBasedAnalysis(kind, context);
        }

        db.AiInsights.Add(new AiInsight
        {
            AthleteId = athleteId,
            Kind = kind,
            Source = result.Source,
            Content = JsonSerializer.Serialize(result, Json)
        });
        await db.SaveChangesAsync(ct);
        return result;
    }

    private async Task<AiAnalysisDto> AnalyzeWithAzureAsync(InsightKind kind, AiAthleteContext context, CancellationToken ct)
    {
        var focus = kind == InsightKind.Performance
            ? "RENDIMIENTO: evolución de PRs, asistencia, frecuencia de entrenamiento y capacidad aeróbica (test de Harvard)."
            : "NUTRICIÓN: cambios de peso, porcentaje de grasa corporal, masa muscular y cintura, en relación con su objetivo.";
        var system = $$"""
            Eres el analista deportivo de un box de CrossFit en México. Analiza los datos del atleta con enfoque en {{focus}}
            Responde SIEMPRE en español neutro, claro y motivador, sin inventar datos que no estén en el JSON.
            No des diagnósticos médicos. Devuelve exclusivamente un objeto JSON con esta forma:
            {"summary": "2-3 oraciones", "highlights": ["hallazgo con números", "..."], "recommendations": ["acción concreta", "..."], "riskLevel": "bajo|medio|alto"}
            Máximo 4 highlights y 4 recomendaciones.
            """;
        var user = JsonSerializer.Serialize(context, Json);
        var raw = await openAi.ChatJsonAsync(system, user, ct);

        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;
        static List<string> ReadList(JsonElement root, string name) =>
            root.TryGetProperty(name, out var arr) && arr.ValueKind == JsonValueKind.Array
                ? arr.EnumerateArray().Select(x => x.GetString()).Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s!).Take(4).ToList()
                : [];

        return new AiAnalysisDto(
            kind,
            $"Azure OpenAI ({openAi.Deployment})",
            root.TryGetProperty("summary", out var s) ? s.GetString() ?? "" : "",
            ReadList(root, "highlights"),
            ReadList(root, "recommendations"),
            root.TryGetProperty("riskLevel", out var r) ? r.GetString() ?? "bajo" : "bajo",
            DateTime.UtcNow);
    }

    // ------------------------------------------------------------------
    // Motor de reglas (respaldo sin IA externa)
    // ------------------------------------------------------------------
    internal static AiAnalysisDto RuleBasedAnalysis(InsightKind kind, AiAthleteContext c) =>
        kind == InsightKind.Performance ? PerformanceRules(c) : NutritionRules(c);

    private static AiAnalysisDto PerformanceRules(AiAthleteContext c)
    {
        var highlights = new List<string>();
        var recs = new List<string>();
        var att = c.Attendance;
        var risk = "bajo";

        var summary = $"{c.FirstName} lleva {att.Month} asistencias este mes y un promedio de {att.AveragePerWeek:0.#} sesiones por semana en los últimos 3 meses.";

        foreach (var group in c.PrHistory.Where(p => p.Reps is 1 or null).GroupBy(p => (p.Exercise, p.Reps)))
        {
            var first = group.First();
            var last = group.Last();
            var baseline = first.PreviousValue ?? first.Value;
            if (last.Value > baseline && baseline > 0)
            {
                var pct = (last.Value - baseline) / baseline * 100;
                var unit = group.Key.Reps is null ? "reps" : "kg";
                highlights.Add($"{group.Key.Exercise}: {baseline:0.#} → {last.Value:0.#} {unit} (+{pct:0}%).");
            }
        }
        if (highlights.Count > 3) highlights = highlights.OrderByDescending(h => h).Take(3).ToList();

        var recentPrs = c.Monthly.TakeLast(2).Sum(m => m.Prs);
        if (recentPrs >= 3) highlights.Add($"{recentPrs} PRs en los últimos 2 meses: mejora constante de fuerza.");

        if (c.Harvard.Count >= 2)
        {
            var h0 = c.Harvard[0];
            var h1 = c.Harvard[^1];
            highlights.Add($"Test de Harvard: {h0.Result:0.#} → {h1.Result:0.#} ({h1.Classification}).");
            if (h1.Result < 65) recs.Add("Agregar 2 sesiones de trabajo aeróbico (remo/bici zona 2, 30-40 min) para mejorar la recuperación cardiaca.");
        }
        else if (c.Harvard.Count == 1 && c.Harvard[0].Result < 65)
        {
            recs.Add("Incluir trabajo aeróbico de baja intensidad 2 veces por semana.");
        }
        else if (c.Harvard.Count == 0)
        {
            recs.Add("Programar un test de Harvard para medir su capacidad aeróbica.");
        }

        // Nota: la variable de patrón de un if vive en todo el método; se usa otro nombre que el "last" del foreach.
        if (att.LastAttendance is { } lastDay && c.Today.DayNumber - lastDay.DayNumber >= 14)
        {
            risk = "alto";
            recs.Insert(0, $"Contactar al atleta: no asiste desde hace {c.Today.DayNumber - lastDay.DayNumber} días.");
        }
        else if (att.AveragePerWeek < 2)
        {
            risk = "medio";
            recs.Add("Subir la frecuencia a 3-4 sesiones por semana para consolidar adaptaciones.");
        }
        else if (att.AveragePerWeek >= 4)
        {
            highlights.Add($"Excelente constancia: racha de {att.StreakWeeks} semanas seguidas entrenando.");
        }

        if (c.PrHistory.Count == 0 || c.Monthly.TakeLast(3).Sum(m => m.Prs) == 0)
            recs.Add("Planear un bloque de fuerza de 6 semanas (Back Squat / Deadlift) con re-test de 1RM al final.");
        if (recs.Count == 0)
            recs.Add("Mantener el plan actual y re-evaluar PRs y Harvard en 6-8 semanas.");

        return new AiAnalysisDto(InsightKind.Performance, "Motor de reglas Vittoria", summary,
            highlights.Take(4).ToList(), recs.Take(4).ToList(), risk, DateTime.UtcNow);
    }

    private static AiAnalysisDto NutritionRules(AiAthleteContext c)
    {
        var highlights = new List<string>();
        var recs = new List<string>();
        var risk = "bajo";
        var body = c.BodyHistory;

        if (body.Count == 0)
        {
            return new AiAnalysisDto(InsightKind.Nutrition, "Motor de reglas Vittoria",
                $"{c.FirstName} aún no tiene evaluaciones corporales registradas.",
                [], ["Agendar la primera evaluación corporal (peso, % grasa, masa muscular y medidas)."], "medio", DateTime.UtcNow);
        }

        var first = body[0];
        var last = body[^1];
        var months = Math.Max(1, (last.Date.DayNumber - first.Date.DayNumber) / 30);
        var dw = last.WeightKg - first.WeightKg;
        var summary = body.Count == 1
            ? $"Evaluación más reciente: {last.WeightKg:0.#} kg" + (last.BodyFatPct is null ? "." : $", {last.BodyFatPct:0.#}% de grasa.")
            : $"En {months} {(months == 1 ? "mes" : "meses")} el peso cambió {dw:+0.#;-0.#;0} kg ({first.WeightKg:0.#} → {last.WeightKg:0.#} kg).";

        if (body.Count >= 2)
        {
            if (first.BodyFatPct is decimal f0 && last.BodyFatPct is decimal f1)
            {
                highlights.Add($"Grasa corporal: {f0:0.#}% → {f1:0.#}% ({f1 - f0:+0.#;-0.#;0} puntos).");
                if (f1 - f0 >= 3) { risk = "alto"; recs.Add("Revisar adherencia al plan y hábitos de sueño/estrés; ajustar calorías."); }
            }
            if (first.MuscleMassKg is decimal m0 && last.MuscleMassKg is decimal m1)
            {
                highlights.Add($"Masa muscular: {m0:0.#} → {m1:0.#} kg ({m1 - m0:+0.#;-0.#;0} kg).");
                if (m1 < m0 - 1) { if (risk == "bajo") risk = "medio"; recs.Add("Aumentar proteína a 1.8-2.2 g/kg y priorizar trabajo de fuerza."); }
            }
            if (first.WaistCm is decimal w0 && last.WaistCm is decimal w1)
                highlights.Add($"Cintura: {w0:0.#} → {w1:0.#} cm.");
        }

        // Objetivo de peso escrito en texto libre, p. ej. "Bajar a 78 kg"
        var match = c.Goal is null ? null : Regex.Match(c.Goal, @"(\d{2,3}(?:[\.,]\d)?)\s*kg", RegexOptions.IgnoreCase);
        if (match is { Success: true } &&
            decimal.TryParse(match.Groups[1].Value.Replace(',', '.'), NumberStyles.Number, CultureInfo.InvariantCulture, out var target))
        {
            var remaining = last.WeightKg - target;
            if (Math.Abs(remaining) < 0.5m)
                highlights.Add($"¡Objetivo de {target:0.#} kg alcanzado!");
            else
                highlights.Add($"Faltan {Math.Abs(remaining):0.#} kg para el objetivo de {target:0.#} kg.");
        }

        if (recs.Count == 0)
            recs.Add("Mantener el plan actual; próxima evaluación en 4 semanas.");
        recs.Add("Hidratación mínima: 35 ml por kg de peso al día.");

        return new AiAnalysisDto(InsightKind.Nutrition, "Motor de reglas Vittoria", summary,
            highlights.Take(4).ToList(), recs.Take(4).ToList(), risk, DateTime.UtcNow);
    }

    // ------------------------------------------------------------------
    // Asistente de WODs
    // ------------------------------------------------------------------
    public async Task<GeneratedWod> GenerateWodAsync(GenerateWodRequest request, CancellationToken ct)
    {
        if (openAi.IsConfigured)
        {
            try
            {
                return await GenerateWithAzureAsync(request, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Falló Azure OpenAI al generar WOD; se usa el generador local");
            }
        }
        return generator.Generate(request);
    }

    private async Task<GeneratedWod> GenerateWithAzureAsync(GenerateWodRequest r, CancellationToken ct)
    {
        var system = """
            Eres head coach certificado (CF-L3) de un box de CrossFit en México. Diseñas WODs seguros, efectivos y escalables.
            Usa nombres de movimientos en inglés (como se usan en el box) y explicaciones en español.
            Cargas en kg con formato hombre/mujer, p. ej. (43/30 kg). Incluye calentamiento breve dentro de la descripción si cabe en la duración.
            Devuelve SOLO un JSON con esta forma:
            {"name": "nombre corto y épico", "type": "Strength|Metcon|Gymnastics|Weightlifting|Endurance|Mobility",
             "description": "texto con saltos de línea \n", "timeCapMinutes": 20, "scoreType": "ForTime|Amrap|Reps|Load|None",
             "exerciseName": "Back Squat o null si no aplica", "repScheme": 1, "coachNotes": "estímulo buscado y opciones de escalamiento"}
            """;
        var user = JsonSerializer.Serialize(new
        {
            nivel = r.Level.ToString(),
            duracionMinutos = r.DurationMinutes,
            objetivo = r.Goal.ToString(),
            tipoPreferido = r.Type?.ToString(),
            equipoDisponible = r.Equipment
        }, Json);
        var raw = await openAi.ChatJsonAsync(system, user, ct);
        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;

        string Str(string name) => root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
        int? Int(string name) => root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : null;

        var type = Enum.TryParse<WodType>(Str("type"), true, out var t) ? t : r.Type ?? WodType.Metcon;
        var score = Enum.TryParse<ScoreType>(Str("scoreType"), true, out var sc) ? sc : ScoreType.ForTime;
        var description = Str("description");
        if (string.IsNullOrWhiteSpace(description)) throw new InvalidOperationException("Respuesta de IA sin descripción");
        var exerciseName = Str("exerciseName");
        var cap = Int("timeCapMinutes");

        return new GeneratedWod(
            string.IsNullOrWhiteSpace(Str("name")) ? "WOD IA" : Str("name"),
            type, description, cap is > 0 and <= 240 ? cap : r.DurationMinutes, r.Level, score,
            string.IsNullOrWhiteSpace(exerciseName) || exerciseName == "null" ? null : exerciseName,
            Int("repScheme"), Str("coachNotes"), $"Azure OpenAI ({openAi.Deployment})");
    }
}

using Microsoft.EntityFrameworkCore;
using Vittoria.Api.Data;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services;

public sealed record NewPrInfo(Guid Id, string Exercise, int? Reps, decimal Value, decimal? PreviousValue, string Unit);

/// <summary>
/// Detección automática de PRs. Se invoca al registrar levantamientos, resultados de WOD
/// ligados a un ejercicio y pruebas de repeticiones máximas.
/// </summary>
public sealed class PrService(AppDbContext db)
{
    /// <summary>Equivalencia entre pruebas físicas y ejercicios gimnásticos con PR.</summary>
    public static readonly IReadOnlyDictionary<MaxRepExercise, string> MaxRepToExercise = new Dictionary<MaxRepExercise, string>
    {
        [MaxRepExercise.PullUps] = "Pull-Ups",
        [MaxRepExercise.PushUps] = "Push-Ups",
        [MaxRepExercise.Dips] = "Dips"
    };

    /// <summary>
    /// Evalúa si el valor supera el PR vigente. Si es así agrega el registro al contexto
    /// (el llamador hace SaveChanges) y devuelve la información del nuevo PR.
    /// </summary>
    public async Task<NewPrInfo?> EvaluateAsync(Guid athleteId, Exercise exercise, int? reps, decimal value,
        DateOnly achievedOn, PrSource source, Guid? sourceId, CancellationToken ct)
    {
        if (value <= 0) return null;
        // Gimnásticos: el "esquema" no aplica, se compara el máximo de repeticiones.
        int? scheme = exercise.Category == ExerciseCategory.Gymnastics ? null : (reps ?? 1);

        var current = await db.PersonalRecords
            .Where(p => p.AthleteId == athleteId && p.ExerciseId == exercise.Id && p.Reps == scheme)
            .MaxAsync(p => (decimal?)p.Value, ct);

        // También considera PRs agregados en esta misma unidad de trabajo (aún sin guardar).
        var pending = db.ChangeTracker.Entries<PersonalRecord>()
            .Where(e => e.State == EntityState.Added && e.Entity.AthleteId == athleteId && e.Entity.ExerciseId == exercise.Id && e.Entity.Reps == scheme)
            .Select(e => (decimal?)e.Entity.Value)
            .DefaultIfEmpty()
            .Max();
        if (pending > current || current is null) current = pending ?? current;

        if (current is not null && value <= current) return null;

        var pr = new PersonalRecord
        {
            AthleteId = athleteId,
            ExerciseId = exercise.Id,
            Reps = scheme,
            Value = value,
            PreviousValue = current,
            AchievedOn = achievedOn,
            Source = source,
            SourceId = sourceId
        };
        db.PersonalRecords.Add(pr);
        return new NewPrInfo(pr.Id, exercise.Name, scheme, value, current, exercise.Unit == ExerciseUnit.Kg ? "kg" : "reps");
    }

    public static string Describe(NewPrInfo pr) =>
        pr.Reps is null
            ? $"{pr.Exercise}: {pr.Value:0.##} reps"
            : $"{pr.Exercise} {pr.Reps}RM: {pr.Value:0.##} kg";

    /// <summary>1RM estimado (fórmula de Epley).</summary>
    public static decimal EstimateOneRepMax(decimal weight, int reps) =>
        reps <= 1 ? weight : Math.Round(weight * (1 + reps / 30m), 1);
}

/// <summary>
/// Test de escalón de Harvard (5 minutos).
///  - Forma larga (3 conteos de pulso de 30 s):  índice = (segundos × 100) / (2 × (p1 + p2 + p3))
///  - Forma corta (1 conteo, 1:00-1:30):          índice = (segundos × 100) / (5.5 × p1)
/// Clasificación: ≥90 Excelente · 80-89 Buena · 65-79 Promedio · 55-64 Bajo promedio · &lt;55 Mala
/// </summary>
public static class HarvardCalculator
{
    public static (decimal Result, HarvardClassification Classification) Compute(int durationSeconds, int heartRate, int? second, int? third)
    {
        if (durationSeconds <= 0 || heartRate <= 0) throw new ArgumentOutOfRangeException(nameof(heartRate));
        decimal index = second is > 0 && third is > 0
            ? durationSeconds * 100m / (2m * (heartRate + second.Value + third.Value))
            : durationSeconds * 100m / (5.5m * heartRate);
        index = Math.Round(index, 1, MidpointRounding.AwayFromZero);
        return (index, Classify(index));
    }

    public static HarvardClassification Classify(decimal index) => index switch
    {
        >= 90 => HarvardClassification.Excellent,
        >= 80 => HarvardClassification.Good,
        >= 65 => HarvardClassification.Average,
        >= 55 => HarvardClassification.LowAverage,
        _ => HarvardClassification.Poor
    };
}

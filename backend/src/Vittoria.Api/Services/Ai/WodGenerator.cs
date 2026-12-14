using System.Text;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Services.Ai;

/// <summary>
/// Generador local de WODs (sin conexión a IA externa). Construye entrenamientos coherentes
/// a partir de nivel, duración y objetivo, con cargas y movimientos escalados por nivel.
/// </summary>
public sealed class WodGenerator(Random random)
{
    public WodGenerator() : this(Random.Shared) { }

    /// <summary>Movimiento con su versión por nivel (principiante / intermedio / avanzado).</summary>
    private sealed record Move(string Beginner, string Intermediate, string Advanced)
    {
        public string For(WodLevel level) => level switch
        {
            WodLevel.Beginner => Beginner,
            WodLevel.Advanced => Advanced,
            _ => Intermediate
        };
    }

    private static readonly Move PullUp = new("Ring Rows", "Pull-ups (banda si es necesario)", "Chest-to-Bar Pull-ups");
    private static readonly Move PushUp = new("Push-ups (rodillas o inclinadas)", "Push-ups", "Handstand Push-ups");
    private static readonly Move ToesToBar = new("Knee Raises colgado", "Toes to Bar", "Toes to Bar");
    private static readonly Move Jumps = new("Single Unders x2", "Double Unders (o 3x singles)", "Double Unders");
    private static readonly Move Thruster = new("Thrusters (20/15 kg)", "Thrusters (35/25 kg)", "Thrusters (43/30 kg)");
    private static readonly Move WallBall = new("Wall Balls (6/4 kg)", "Wall Balls (9/6 kg)", "Wall Balls (9/6 kg, target 3/2.7 m)");
    private static readonly Move KbSwing = new("KB Swings rusos (16/8 kg)", "KB Swings (20/12 kg)", "KB Swings americanos (24/16 kg)");
    private static readonly Move Deadlift = new("Deadlift (60/40 kg)", "Deadlift (100/70 kg)", "Deadlift (140/100 kg)");
    private static readonly Move PowerClean = new("Hang Power Clean (30/20 kg)", "Power Clean (60/40 kg)", "Power Clean (84/57 kg)");
    private static readonly Move PowerSnatch = new("DB Snatch alterno (15/10 kg)", "Power Snatch (40/30 kg)", "Power Snatch (61/43 kg)");
    private static readonly Move BoxJump = new("Step-ups (50 cm)", "Box Jumps (60/50 cm)", "Box Jump Overs (60/50 cm)");
    private static readonly Move Burpee = new("Burpees sin salto", "Burpees", "Bar-facing Burpees");
    private static readonly Move Squat = new("Air Squats", "Air Squats", "Pistols alternadas");
    private static readonly Move MuscleUp = new("Ring Rows + Box Dips", "Jumping Bar Muscle-ups", "Bar Muscle-ups");
    private static readonly Move Lunge = new("Walking Lunges", "DB Walking Lunges (2x15/10 kg)", "Front Rack Lunges (60/40 kg)");

    private static readonly string[] Names =
    [
        "Fuego Vittoria", "Hierro Fresnos", "Tormenta Dorada", "Sin Excusas", "Corazón de León",
        "Muro Amarillo", "Ruta 462", "Último Round", "Respira y Empuja", "La Prueba del Box"
    ];

    private static readonly string[] StrengthLifts = ["Back Squat", "Front Squat", "Deadlift", "Strict Press", "Push Press", "Bench Press"];
    private static readonly string[] OlympicLifts = ["Snatch", "Clean & Jerk", "Power Clean", "Power Snatch", "Clean"];

    public GeneratedWod Generate(GenerateWodRequest r)
    {
        var level = r.Level == WodLevel.All ? WodLevel.Intermediate : r.Level;
        var minutes = Math.Clamp(r.DurationMinutes, 5, 90);
        var goal = r.Type switch
        {
            WodType.Strength when r.Goal == WodGoal.General => WodGoal.Strength,
            WodType.Weightlifting when r.Goal == WodGoal.General => WodGoal.Weightlifting,
            WodType.Gymnastics when r.Goal == WodGoal.General => WodGoal.Gymnastics,
            WodType.Endurance when r.Goal == WodGoal.General => WodGoal.Endurance,
            WodType.Mobility when r.Goal == WodGoal.General => WodGoal.Mobility,
            _ => r.Goal
        };

        var wod = goal switch
        {
            WodGoal.Strength => StrengthWod(level, minutes),
            WodGoal.Weightlifting => WeightliftingWod(level, minutes),
            WodGoal.Gymnastics => GymnasticsWod(level, minutes),
            WodGoal.Endurance => EnduranceWod(level, minutes),
            WodGoal.FatLoss => FatLossWod(level, minutes),
            WodGoal.Mobility => MobilityWod(minutes),
            _ => MetconWod(level, minutes)
        };

        var scaling = level switch
        {
            WodLevel.Beginner => "Prioriza técnica y rango completo; descansa lo necesario.",
            WodLevel.Advanced => "Busca cargas y movimientos RX; ritmo agresivo pero sostenible.",
            _ => "Escala cargas para mantener series grandes sin fallar repeticiones."
        };
        if (!string.IsNullOrWhiteSpace(r.Equipment))
            scaling += $" Equipo disponible indicado: {r.Equipment}. Sustituye movimientos si falta algún implemento.";

        return wod with
        {
            Name = $"{Pick(Names)}",
            Level = r.Level,
            CoachNotes = $"{wod.CoachNotes} {scaling}".Trim(),
            Source = "Generador local Vittoria"
        };
    }

    private GeneratedWod StrengthWod(WodLevel level, int minutes)
    {
        var lift = Pick(StrengthLifts);
        var (scheme, reps) = level switch
        {
            WodLevel.Beginner => ("5 x 5 @ 60-70% (técnica perfecta)", 5),
            WodLevel.Advanced => ("Construye a un 2RM, luego 3 x 2 @ 90% del 2RM", 2),
            _ => ("5 x 3 @ 80-85%", 3)
        };
        var sb = new StringBuilder();
        sb.AppendLine($"A) {lift}: {scheme}");
        sb.AppendLine("   Descanso 2:00-3:00 entre series. Registra tu mejor serie.");
        var finisher = Math.Min(10, minutes - 20);
        if (finisher >= 5)
        {
            sb.AppendLine();
            sb.AppendLine($"B) Finisher AMRAP {finisher} min:");
            sb.AppendLine($"   10 {KbSwing.For(level)}");
            sb.AppendLine($"   10 {PushUp.For(level)}");
            sb.AppendLine($"   200 m Run");
        }
        return new GeneratedWod("", WodType.Strength, sb.ToString().TrimEnd(), minutes, level, ScoreType.Load, lift, reps,
            "Estímulo: fuerza máxima/submáxima con técnica sólida.", "");
    }

    private GeneratedWod WeightliftingWod(WodLevel level, int minutes)
    {
        var lift = Pick(OlympicLifts);
        var emom = Math.Clamp(minutes / 2, 8, 16);
        var sb = new StringBuilder();
        sb.AppendLine($"A) EMOM {emom} min: {lift}");
        sb.AppendLine(level switch
        {
            WodLevel.Beginner => "   2 repeticiones con barra ligera/técnica (PVC si es necesario).",
            WodLevel.Advanced => "   1 repetición; sube carga cada 2 min hasta un pesado del día.",
            _ => "   2 repeticiones @ 65-75%."
        });
        var rest = minutes - emom - 3;
        if (rest >= 6)
        {
            sb.AppendLine();
            sb.AppendLine($"B) {Math.Min(rest, 12)} min AMRAP:");
            sb.AppendLine($"   5 {PowerClean.For(level)}");
            sb.AppendLine($"   10 {BoxJump.For(level)}");
            sb.AppendLine($"   15 {WallBall.For(level)}");
        }
        return new GeneratedWod("", WodType.Weightlifting, sb.ToString().TrimEnd(), minutes, level, ScoreType.Load, lift, 1,
            "Estímulo: velocidad y posiciones en halterofilia; calidad sobre cantidad.", "");
    }

    private GeneratedWod GymnasticsWod(WodLevel level, int minutes)
    {
        var skill = Math.Clamp(minutes / 2, 6, 12);
        var amrap = Math.Max(5, minutes - skill - 2);
        var sb = new StringBuilder();
        sb.AppendLine($"A) Skill EMOM {skill} min (alternando):");
        sb.AppendLine($"   Min 1: 3-5 {MuscleUp.For(level)}");
        sb.AppendLine($"   Min 2: 20 s Hollow Hold + 20 s Arch Hold");
        sb.AppendLine();
        sb.AppendLine($"B) AMRAP {amrap} min:");
        sb.AppendLine($"   8 {PullUp.For(level)}");
        sb.AppendLine($"   12 {PushUp.For(level)}");
        sb.AppendLine($"   16 {Squat.For(level)}");
        sb.AppendLine($"   8 {ToesToBar.For(level)}");
        return new GeneratedWod("", WodType.Gymnastics, sb.ToString().TrimEnd(), minutes, level, ScoreType.Amrap, null, null,
            "Estímulo: control corporal y volumen gimnástico sin llegar al fallo.", "");
    }

    private GeneratedWod EnduranceWod(WodLevel level, int minutes)
    {
        var rounds = Math.Clamp(minutes / 5, 3, 8);
        var (row, run) = level switch
        {
            WodLevel.Beginner => (300, 200),
            WodLevel.Advanced => (600, 400),
            _ => (500, 400)
        };
        var description = $"{rounds} rondas por tiempo:\n{row} m Row\n{run} m Run\n" +
                          $"Descanso 1:00 entre rondas.\nRitmo: conversacional en la primera mitad, negativo al final.";
        return new GeneratedWod("", WodType.Endurance, description, minutes, level, ScoreType.ForTime, null, null,
            "Estímulo: capacidad aeróbica (zona 3-4), splits parejos.", "");
    }

    private GeneratedWod FatLossWod(WodLevel level, int minutes)
    {
        var total = Math.Clamp(minutes - minutes % 4, 8, 40);
        var cal = level switch { WodLevel.Beginner => 8, WodLevel.Advanced => 15, _ => 12 };
        var description = $"EMOM {total} min (4 estaciones):\n" +
                          $"Min 1: {cal} cal Row\n" +
                          $"Min 2: 12 {Burpee.For(level)}\n" +
                          $"Min 3: 15 {WallBall.For(level)}\n" +
                          $"Min 4: 40 {Jumps.For(level)}\n" +
                          "Puntuación: repeticiones totales.";
        return new GeneratedWod("", WodType.Metcon, description, total, level, ScoreType.Reps, null, null,
            "Estímulo: alta densidad metabólica con descansos cortos dentro de cada minuto.", "");
    }

    private GeneratedWod MobilityWod(int minutes)
    {
        var block = Math.Max(3, minutes / 4);
        var description = $"Flujo de movilidad ({minutes} min):\n" +
                          $"{block} min Cadera: 90/90 + Couch Stretch\n" +
                          $"{block} min Tobillo: Knee to Wall + Calf Stretch\n" +
                          $"{block} min Columna torácica: Open Books + Cat-Cow\n" +
                          $"{block} min Hombro: PVC Pass Through + Banded Distraction";
        return new GeneratedWod("", WodType.Mobility, description, minutes, WodLevel.All, ScoreType.None, null, null,
            "Estímulo: recuperación y rango de movimiento; respiración nasal y controlada.", "");
    }

    private GeneratedWod MetconWod(WodLevel level, int minutes)
    {
        if (minutes <= 12)
        {
            var description = $"21-15-9 por tiempo:\n{Thruster.For(level)}\n{PullUp.For(level)}";
            return new GeneratedWod("", WodType.Metcon, description, minutes, level, ScoreType.ForTime, null, null,
                "Estímulo: sprint corto, series rotas mínimas.", "");
        }
        if (minutes <= 22)
        {
            var description = $"AMRAP {minutes} min:\n" +
                              $"10 {KbSwing.For(level)}\n" +
                              $"10 {BoxJump.For(level)}\n" +
                              $"10 {PushUp.For(level)}\n" +
                              "200 m Run";
            return new GeneratedWod("", WodType.Metcon, description, minutes, level, ScoreType.Amrap, null, null,
                "Estímulo: ritmo constante; transiciones rápidas.", "");
        }
        var chipper = "Por tiempo (chipper):\n" +
                      $"50 {Jumps.For(level)}\n" +
                      $"40 {WallBall.For(level)}\n" +
                      $"30 {KbSwing.For(level)}\n" +
                      $"20 {Lunge.For(level)}\n" +
                      $"10 {Deadlift.For(level)}\n" +
                      $"20 {Lunge.For(level)}\n" +
                      $"30 {KbSwing.For(level)}\n" +
                      $"40 {WallBall.For(level)}\n" +
                      $"50 {Jumps.For(level)}";
        return new GeneratedWod("", WodType.Metcon, chipper, minutes, level, ScoreType.ForTime, null, null,
            "Estímulo: resistencia muscular; divide las series desde el inicio.", "");
    }

    private T Pick<T>(IReadOnlyList<T> items) => items[random.Next(items.Count)];
}

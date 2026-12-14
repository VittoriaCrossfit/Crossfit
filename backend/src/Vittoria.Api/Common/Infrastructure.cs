using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Common;

/// <summary>Error de negocio con código HTTP y mensaje en español para el usuario.</summary>
public class AppException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public static class Roles
{
    public const string Admin = nameof(UserRole.Admin);
    public const string Coach = nameof(UserRole.Coach);
    public const string Nutritionist = nameof(UserRole.Nutritionist);
    public const string Athlete = nameof(UserRole.Athlete);

    public const string Staff = "Admin,Coach,Nutritionist";
    public const string AdminCoach = "Admin,Coach";
    public const string AdminNutritionist = "Admin,Nutritionist";
}

public sealed record Paged<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public static class ClaimsExtensions
{
    public static Guid UserId(this ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirst("sub")?.Value, out var id) ? id : throw new AppException(401, "Sesión inválida.");

    public static bool IsStaff(this ClaimsPrincipal p) =>
        p.IsInRole(Roles.Admin) || p.IsInRole(Roles.Coach) || p.IsInRole(Roles.Nutritionist);

    public static bool IsAthlete(this ClaimsPrincipal p) => p.IsInRole(Roles.Athlete);

    /// <summary>El personal ve a cualquier atleta; un atleta solo a sí mismo.</summary>
    public static void EnsureAthleteAccess(this ClaimsPrincipal p, Guid athleteId)
    {
        if (!p.IsStaff() && p.UserId() != athleteId)
            throw new AppException(403, "No tienes acceso a la información de este atleta.");
    }

    /// <summary>Para atletas devuelve su propio Id; para el personal exige el athleteId solicitado.</summary>
    public static Guid ResolveAthleteId(this ClaimsPrincipal p, Guid? requested)
    {
        if (p.IsAthlete())
        {
            var me = p.UserId();
            if (requested.HasValue && requested.Value != me)
                throw new AppException(403, "No tienes acceso a la información de este atleta.");
            return me;
        }
        return requested ?? throw new AppException(400, "Debes indicar el atleta (athleteId).");
    }
}

public sealed class GlobalExceptionHandler(IProblemDetailsService problemDetails, ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        var (status, message) = exception switch
        {
            AppException app => (app.StatusCode, app.Message),
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } } =>
                (StatusCodes.Status409Conflict, "El registro ya existe (dato duplicado)."),
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation } } =>
                (StatusCodes.Status409Conflict, "El registro está relacionado con otra información y no puede modificarse así."),
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.CheckViolation } } =>
                (StatusCodes.Status400BadRequest, "Algún valor está fuera del rango permitido."),
            BadHttpRequestException bad => (bad.StatusCode, "Solicitud inválida."),
            OperationCanceledException => (499, "Solicitud cancelada."),
            _ => (StatusCodes.Status500InternalServerError, "Ocurrió un error inesperado. Intenta de nuevo.")
        };

        if (status >= 500) logger.LogError(exception, "Error no controlado en {Path}", context.Request.Path);

        context.Response.StatusCode = status;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            Exception = exception,
            ProblemDetails = new ProblemDetails { Status = status, Title = message, Detail = message }
        });
    }
}

/// <summary>Reloj con la zona horaria del box (las clases y asistencias son en hora local).</summary>
public interface IGymClock
{
    DateTime LocalNow { get; }
    DateOnly Today { get; }
    TimeOnly TimeOfDay { get; }
    DateTime ToLocal(DateTime utc);
    DateOnly WeekStart(DateOnly date);
}

public sealed class GymClock : IGymClock
{
    private readonly TimeZoneInfo _tz;

    public GymClock(IOptions<AppOptions> options)
    {
        try { _tz = TimeZoneInfo.FindSystemTimeZoneById(options.Value.TimeZone); }
        catch (Exception) { _tz = TimeZoneInfo.Local; }
    }

    public DateTime LocalNow => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _tz);
    public DateOnly Today => DateOnly.FromDateTime(LocalNow);
    public TimeOnly TimeOfDay => TimeOnly.FromDateTime(LocalNow);
    public DateTime ToLocal(DateTime utc) => TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), _tz);

    /// <summary>Lunes de la semana de la fecha dada.</summary>
    public DateOnly WeekStart(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));
}

public static class ScoreFormatter
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    public static string FormatTime(int seconds) =>
        seconds >= 3600
            ? $"{seconds / 3600}:{seconds % 3600 / 60:00}:{seconds % 60:00}"
            : $"{seconds / 60}:{seconds % 60:00}";

    public static string Format(ScoreType type, int? timeSeconds, int? rounds, int? reps, decimal? weightKg)
    {
        switch (type)
        {
            case ScoreType.ForTime when timeSeconds is > 0:
                return FormatTime(timeSeconds.Value);
            case ScoreType.ForTime when reps is > 0:
                return $"CAP + {reps} reps";
            case ScoreType.Amrap when rounds is not null:
                return reps is > 0 ? $"{rounds} rondas + {reps} reps" : $"{rounds} rondas";
            case ScoreType.Load when weightKg is > 0:
                return $"{weightKg.Value.ToString("0.##", Inv)} kg";
            case ScoreType.Reps when reps is not null:
                return $"{reps} reps";
        }
        // Formato libre para WODs sin tipo de puntuación
        var parts = new List<string>();
        if (timeSeconds is > 0) parts.Add(FormatTime(timeSeconds.Value));
        if (rounds is not null) parts.Add($"{rounds} rondas");
        if (reps is not null) parts.Add($"{reps} reps");
        if (weightKg is > 0) parts.Add($"{weightKg.Value.ToString("0.##", Inv)} kg");
        return parts.Count > 0 ? string.Join(" · ", parts) : "Completado";
    }
}

public static class PasswordPolicy
{
    public static void Validate(string password)
    {
        if (string.IsNullOrWhiteSpace(password) || password.Length < 8)
            throw new AppException(400, "La contraseña debe tener al menos 8 caracteres.");
        if (!password.Any(char.IsLetter) || !password.Any(char.IsDigit))
            throw new AppException(400, "La contraseña debe incluir letras y números.");
        if (password.Length > 128)
            throw new AppException(400, "La contraseña es demasiado larga.");
    }

    /// <summary>Contraseña temporal legible (sin caracteres ambiguos).</summary>
    public static string Generate()
    {
        const string letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
        const string digits = "23456789";
        var chars = new char[10];
        for (var i = 0; i < chars.Length; i++)
        {
            var source = i % 3 == 2 ? digits : letters;
            chars[i] = source[RandomNumberGenerator.GetInt32(source.Length)];
        }
        return new string(chars) + "!";
    }
}

public static class UploadRules
{
    private static readonly string[] ImageTypes = ["image/jpeg", "image/png", "image/webp"];
    private static readonly string[] DocumentTypes = ["application/pdf", "image/jpeg", "image/png",
        "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

    public static void EnsureImage(IFormFile? file, int maxMb) => Ensure(file, maxMb, ImageTypes, "Solo se permiten imágenes JPG, PNG o WEBP.");

    public static void EnsureDocument(IFormFile? file, int maxMb) => Ensure(file, maxMb, DocumentTypes, "Solo se permiten archivos PDF, Word o imágenes.");

    private static void Ensure(IFormFile? file, int maxMb, string[] allowed, string typeMessage)
    {
        if (file is null || file.Length == 0) throw new AppException(400, "Adjunta un archivo.");
        if (file.Length > maxMb * 1024L * 1024L) throw new AppException(400, $"El archivo supera el límite de {maxMb} MB.");
        if (!allowed.Contains(file.ContentType, StringComparer.OrdinalIgnoreCase)) throw new AppException(400, typeMessage);
    }
}

public static class Labels
{
    public static string Level(AthleteLevel level) => level switch
    {
        AthleteLevel.Beginner => "Principiante",
        AthleteLevel.Intermediate => "Intermedio",
        AthleteLevel.Advanced => "Avanzado",
        AthleteLevel.Competitor => "Competidor",
        _ => level.ToString()
    };

    public static string Harvard(HarvardClassification c) => c switch
    {
        HarvardClassification.Excellent => "Excelente",
        HarvardClassification.Good => "Buena",
        HarvardClassification.Average => "Promedio",
        HarvardClassification.LowAverage => "Bajo promedio",
        _ => "Mala"
    };

    public static string Method(PaymentMethod m) => m switch
    {
        PaymentMethod.Cash => "Efectivo",
        PaymentMethod.Transfer => "Transferencia",
        PaymentMethod.Card => "Tarjeta",
        PaymentMethod.Stripe => "Stripe",
        PaymentMethod.MercadoPago => "Mercado Pago",
        _ => m.ToString()
    };
}

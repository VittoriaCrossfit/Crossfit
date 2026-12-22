namespace Vittoria.Api.Common;

// Clases de configuración enlazadas a appsettings.json / variables de entorno (ej. Jwt__Key).

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "vittoria-api";
    public string Audience { get; set; } = "vittoria-clients";
    /// <summary>Mínimo 32 caracteres. En producción defínelo con la variable de entorno Jwt__Key.</summary>
    public string Key { get; set; } = "";
    public int AccessTokenMinutes { get; set; } = 60;
    public int RefreshTokenDays { get; set; } = 14;
}

public sealed class AppOptions
{
    public string Name { get; set; } = "Vittoria CrossFit";
    /// <summary>URL pública del frontend web (enlaces de correo y retorno de pagos).</summary>
    public string WebUrl { get; set; } = "http://localhost:3000";
    /// <summary>URL pública de esta API (webhooks).</summary>
    public string PublicApiUrl { get; set; } = "http://localhost:5080";
    public string TimeZone { get; set; } = "America/Mexico_City";
    public string Currency { get; set; } = "MXN";
    public string[] CorsOrigins { get; set; } = ["http://localhost:3000"];
    public bool EnableSwagger { get; set; } = true;
    /// <summary>Si es true, un atleta necesita membresía activa para reservar.</summary>
    public bool RequireMembershipToBook { get; set; } = true;
    /// <summary>Días sin evaluación física para considerarla pendiente (coach).</summary>
    public int PhysicalEvaluationEveryDays { get; set; } = 90;
    /// <summary>Días sin evaluación corporal para considerarla pendiente (nutrióloga).</summary>
    public int BodyEvaluationEveryDays { get; set; } = 30;
}

public sealed class DatabaseOptions
{
    public bool AutoCreateSchema { get; set; } = true;
    public bool SeedDemoData { get; set; }
}

public sealed class BootstrapAdminOptions
{
    public string? Email { get; set; }
    public string? Password { get; set; }
    public string FirstName { get; set; } = "Administrador";
    public string LastName { get; set; } = "Vittoria";
}

public sealed class StorageOptions
{
    /// <summary>"Local" (disco), "Database" (tabla stored_files en PostgreSQL) o "Azure" (Azure Blob Storage).</summary>
    public string Provider { get; set; } = "Local";
    public string LocalRootPath { get; set; } = "App_Data/uploads";
    public string? SigningKey { get; set; }
    public string? AzureConnectionString { get; set; }
    public string AzureContainer { get; set; } = "vittoria";
    public int MaxUploadMb { get; set; } = 10;
}

public sealed class SmtpOptions
{
    public string? Host { get; set; }
    public int Port { get; set; } = 587;
    public string? User { get; set; }
    public string? Password { get; set; }
    public string From { get; set; } = "no-reply@vittoria.test";
    public bool EnableSsl { get; set; } = true;
}

public sealed class FirebaseSettings
{
    /// <summary>Ruta al JSON de la cuenta de servicio de Firebase (FCM HTTP v1).</summary>
    public string? CredentialsPath { get; set; }
}

public sealed class AzureOpenAiOptions
{
    public string? Endpoint { get; set; }
    public string? ApiKey { get; set; }
    public string Deployment { get; set; } = "gpt-4o-mini";
    public string ApiVersion { get; set; } = "2024-10-21";
    public double? Temperature { get; set; } = 0.6;

    public bool IsConfigured => !string.IsNullOrWhiteSpace(Endpoint) && !string.IsNullOrWhiteSpace(ApiKey) && !string.IsNullOrWhiteSpace(Deployment);
}

public sealed class StripeOptions
{
    public string? SecretKey { get; set; }
    public string? WebhookSecret { get; set; }
}

public sealed class MercadoPagoOptions
{
    public string? AccessToken { get; set; }
    public string? WebhookSecret { get; set; }
}

/// <summary>Umbrales del motor de alertas inteligentes.</summary>
public sealed class AlertOptions
{
    public int AbsenceDays { get; set; } = 14;
    public decimal BodyFatIncreasePoints { get; set; } = 3m;
    public decimal BodyFatDecreasePoints { get; set; } = 2m;
    public decimal WeightChangePercent { get; set; } = 5m;
    public decimal MuscleLossKg { get; set; } = 1.5m;
    public int StrengthPrThreshold { get; set; } = 3;
    public int MembershipExpiringDays { get; set; } = 5;
}

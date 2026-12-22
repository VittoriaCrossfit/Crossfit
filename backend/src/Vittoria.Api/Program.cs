using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Data;
using Vittoria.Api.Jobs;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Ai;
using Vittoria.Api.Services.Payments;
using Vittoria.Api.Services.Storage;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ---------------------------------------------------------------- Configuración
builder.Services.Configure<JwtOptions>(config.GetSection("Jwt"));
builder.Services.Configure<AppOptions>(config.GetSection("App"));
builder.Services.Configure<DatabaseOptions>(config.GetSection("Database"));
builder.Services.Configure<BootstrapAdminOptions>(config.GetSection("BootstrapAdmin"));
builder.Services.Configure<StorageOptions>(config.GetSection("Storage"));
builder.Services.Configure<SmtpOptions>(config.GetSection("Smtp"));
builder.Services.Configure<FirebaseSettings>(config.GetSection("Firebase"));
builder.Services.Configure<AzureOpenAiOptions>(config.GetSection("AzureOpenAI"));
builder.Services.Configure<StripeOptions>(config.GetSection("Payments:Stripe"));
builder.Services.Configure<MercadoPagoOptions>(config.GetSection("Payments:MercadoPago"));
builder.Services.Configure<AlertOptions>(config.GetSection("Alerts"));

var jwt = config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (Encoding.UTF8.GetByteCount(jwt.Key) < 32)
    throw new InvalidOperationException("Configura Jwt:Key con al menos 32 caracteres (variable de entorno Jwt__Key).");
var appOptions = config.GetSection("App").Get<AppOptions>() ?? new AppOptions();
var storageOptions = config.GetSection("Storage").Get<StorageOptions>() ?? new StorageOptions();
var smtpOptions = config.GetSection("Smtp").Get<SmtpOptions>() ?? new SmtpOptions();

// ---------------------------------------------------------------- Base de datos
var connectionString = PostgresConnection.Normalize(config.GetConnectionString("Default")
                       ?? throw new InvalidOperationException("Falta ConnectionStrings:Default."));
builder.Services.AddDbContext<AppDbContext>(o => o
    .UseNpgsql(connectionString)
    .UseSnakeCaseNamingConvention());

// ---------------------------------------------------------------- Autenticación (JWT) y autorización por roles
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = "name",
            RoleClaimType = "role"
        };
    });
builder.Services.AddAuthorization();

// Límite de intentos para login / recuperación de contraseña (fuerza bruta).
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});

builder.Services.AddCors(o => o.AddPolicy("web", p => p
    .WithOrigins(appOptions.CorsOrigins)
    .AllowAnyHeader()
    .AllowAnyMethod()));

builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = (storageOptions.MaxUploadMb + 2) * 1024L * 1024L);

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Vittoria CrossFit API", Version = "v1", Description = "API de gestión para boxes de CrossFit." });
    c.CustomSchemaIds(t => t.FullName?.Replace("+", "."));
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Pega aquí el accessToken obtenido en /api/auth/login"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            Array.Empty<string>()
        }
    });
});

// ---------------------------------------------------------------- Servicios de la aplicación
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient();
builder.Services.AddHttpClient("azure-openai", c => c.Timeout = TimeSpan.FromSeconds(60));

builder.Services.AddSingleton<IGymClock, GymClock>();
builder.Services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
builder.Services.AddSingleton<FirstAdminSetup>();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<AuditService>();
builder.Services.AddScoped<NotificationService>();
builder.Services.AddSingleton<IPushSender, FcmPushSender>();
builder.Services.AddScoped<PrService>();
builder.Services.AddScoped<MembershipService>();
builder.Services.AddScoped<ClassService>();
builder.Services.AddScoped<AthleteMetricsService>();
builder.Services.AddScoped<AlertEngine>();
builder.Services.AddScoped<AzureOpenAiClient>();
builder.Services.AddSingleton(new WodGenerator());
builder.Services.AddScoped<AiService>();
builder.Services.AddScoped<StripeGateway>();
builder.Services.AddScoped<MercadoPagoGateway>();

if (string.Equals(storageOptions.Provider, "Azure", StringComparison.OrdinalIgnoreCase))
    builder.Services.AddSingleton<IFileStorage, AzureBlobFileStorage>();
else if (string.Equals(storageOptions.Provider, "Database", StringComparison.OrdinalIgnoreCase))
    builder.Services.AddSingleton<IFileStorage, DatabaseFileStorage>();
else
    builder.Services.AddSingleton<IFileStorage, LocalFileStorage>();

if (!string.IsNullOrWhiteSpace(smtpOptions.Host))
    builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
else
    builder.Services.AddSingleton<IEmailSender, LogEmailSender>();

builder.Services.AddHostedService<DailyJobs>();

// ---------------------------------------------------------------- Pipeline HTTP
var app = builder.Build();

app.UseExceptionHandler();
if (appOptions.EnableSwagger)
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.DocumentTitle = "Vittoria CrossFit API");
}
if (!app.Environment.IsDevelopment())
    app.UseHsts();

app.UseStaticFiles();   // wwwroot/promos (flyer de Vittoria)
app.UseCors("web");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapGet("/health", () => Results.Ok(new { status = "ok", time = DateTime.UtcNow })).AllowAnonymous();
// Misma revisión bajo /api: llega a la API a través de la web cuando la web reenvía /api (servicio único).
app.MapGet("/api/health", () => Results.Ok(new { status = "ok", time = DateTime.UtcNow })).AllowAnonymous();

await DatabaseBootstrapper.InitializeAsync(app.Services, app.Logger);

app.Run();

/// <summary>Expuesto para pruebas de integración (WebApplicationFactory).</summary>
public partial class Program { }

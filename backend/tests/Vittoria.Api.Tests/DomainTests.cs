using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Controllers;
using Vittoria.Api.Domain;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Ai;
using Vittoria.Api.Services.Payments;
using Vittoria.Api.Services.Storage;

namespace Vittoria.Api.Tests;

public class PasswordHasherTests
{
    // Mismo hash que database/seed.sql para la contraseña demo "Vittoria2026!".
    private const string SeedHash = "PBKDF2-SHA256$100000$Wh88nnstSm+ODBs9X3qcLg==$e1AeIX8R718Hewt8wC38+3fKzPyiQXZLn93JRgk4WMo=";
    private readonly Pbkdf2PasswordHasher _hasher = new();

    [Fact]
    public void Verifica_el_hash_de_los_usuarios_demo() => Assert.True(_hasher.Verify("Vittoria2026!", SeedHash));

    [Fact]
    public void Rechaza_contrasena_incorrecta() => Assert.False(_hasher.Verify("vittoria2026!", SeedHash));

    [Fact]
    public void Hash_y_verificacion_ida_y_vuelta()
    {
        var hash = _hasher.Hash("Box2026segura");
        Assert.StartsWith("PBKDF2-SHA256$100000$", hash);
        Assert.True(_hasher.Verify("Box2026segura", hash));
        Assert.NotEqual(hash, _hasher.Hash("Box2026segura")); // sal aleatoria
    }

    [Theory]
    [InlineData("")]
    [InlineData("no-es-un-hash")]
    [InlineData("PBKDF2-SHA256$abc$xx$yy")]
    public void Hash_mal_formado_no_lanza_excepcion(string stored) => Assert.False(_hasher.Verify("x", stored));

    [Theory]
    [InlineData("corta1")]
    [InlineData("sinnumeros")]
    [InlineData("12345678")]
    public void Politica_de_contrasena_rechaza_debiles(string password) =>
        Assert.Throws<AppException>(() => PasswordPolicy.Validate(password));

    [Fact]
    public void Contrasena_temporal_cumple_la_politica()
    {
        for (var i = 0; i < 50; i++) PasswordPolicy.Validate(PasswordPolicy.Generate());
    }
}

public class FirstAdminSetupTests
{
    [Fact]
    public void Sin_codigo_generado_no_acepta_nada()
    {
        var setup = new FirstAdminSetup();
        Assert.False(setup.Matches("ABCD-EFGH"));
        Assert.False(setup.Matches(""));
    }

    [Fact]
    public void Acepta_el_codigo_sin_importar_mayusculas_espacios_ni_guion()
    {
        var setup = new FirstAdminSetup();
        var code = setup.NewCode();
        Assert.Matches("^[A-Z2-9]{4}-[A-Z2-9]{4}$", code);
        Assert.True(setup.Matches(code));
        Assert.True(setup.Matches($"  {code.Replace("-", "").ToLowerInvariant()} "));
        Assert.False(setup.Matches(code[..^1] + (code[^1] == 'A' ? 'B' : 'A')));
    }

    [Fact]
    public void Codigo_nuevo_reemplaza_al_anterior_y_Clear_lo_invalida()
    {
        var setup = new FirstAdminSetup();
        var first = setup.NewCode();
        var second = setup.NewCode();
        if (first != second) Assert.False(setup.Matches(first));
        Assert.True(setup.Matches(second));
        setup.Clear();
        Assert.False(setup.Matches(second));
    }
}

public class HarvardCalculatorTests
{
    [Fact]
    public void Forma_larga_con_tres_pulsos()
    {
        var (result, cls) = HarvardCalculator.Compute(300, 60, 55, 50); // 30000 / (2 × 165)
        Assert.Equal(90.9m, result);
        Assert.Equal(HarvardClassification.Excellent, cls);
    }

    [Fact]
    public void Forma_corta_con_un_pulso()
    {
        var (result, cls) = HarvardCalculator.Compute(300, 120, null, null); // 30000 / (5.5 × 120)
        Assert.Equal(45.5m, result);
        Assert.Equal(HarvardClassification.Poor, cls);
    }

    [Theory]
    [InlineData(95, HarvardClassification.Excellent)]
    [InlineData(80, HarvardClassification.Good)]
    [InlineData(72.7, HarvardClassification.Average)]
    [InlineData(55, HarvardClassification.LowAverage)]
    [InlineData(54.9, HarvardClassification.Poor)]
    public void Clasificacion(double index, HarvardClassification expected) =>
        Assert.Equal(expected, HarvardCalculator.Classify((decimal)index));
}

public class ScoreAndMetricsTests
{
    [Theory]
    [InlineData(185, "3:05")]
    [InlineData(59, "0:59")]
    [InlineData(3725, "1:02:05")]
    public void Formato_de_tiempo(int seconds, string expected) => Assert.Equal(expected, ScoreFormatter.FormatTime(seconds));

    [Fact]
    public void Formato_por_tipo_de_puntuacion()
    {
        Assert.Equal("5 rondas + 12 reps", ScoreFormatter.Format(ScoreType.Amrap, null, 5, 12, null));
        Assert.Equal("102.5 kg", ScoreFormatter.Format(ScoreType.Load, null, null, null, 102.5m));
        Assert.Equal("CAP + 30 reps", ScoreFormatter.Format(ScoreType.ForTime, null, null, 30, null));
        Assert.Equal("Completado", ScoreFormatter.Format(ScoreType.None, null, null, null, null));
    }

    [Fact]
    public void Uno_rm_estimado_con_epley()
    {
        Assert.Equal(116.7m, PrService.EstimateOneRepMax(100m, 5));
        Assert.Equal(100m, PrService.EstimateOneRepMax(100m, 1));
    }

    [Fact]
    public void Imc_y_categoria()
    {
        var bmi = NutritionController.ComputeBmi(80m, 180m);
        Assert.Equal(24.7m, bmi);
        Assert.Equal("Normal", NutritionController.BmiCategory(bmi));
        Assert.Null(NutritionController.ComputeBmi(80m, null));
        Assert.Equal("Obesidad I", NutritionController.BmiCategory(31m));
    }

    [Fact]
    public void Edad_considera_si_ya_paso_el_cumpleanos()
    {
        var today = new DateOnly(2026, 12, 8);
        Assert.Equal(30, AthleteMetricsService.Age(new DateOnly(1996, 12, 8), today));
        Assert.Equal(29, AthleteMetricsService.Age(new DateOnly(1996, 12, 9), today));
        Assert.Null(AthleteMetricsService.Age(null, today));
    }

    [Fact]
    public void Codigo_qr_de_check_in()
    {
        var code = UsersController.NewCheckInCode();
        Assert.StartsWith("VCF-", code);
        Assert.Equal(16, code.Length);
    }
}

public class WodGeneratorTests
{
    public static IEnumerable<object[]> Cases() =>
        from goal in Enum.GetValues<WodGoal>()
        from level in new[] { WodLevel.Beginner, WodLevel.Intermediate, WodLevel.Advanced, WodLevel.All }
        from minutes in new[] { 5, 12, 20, 35, 60 }
        select new object[] { goal, level, minutes };

    [Theory]
    [MemberData(nameof(Cases))]
    public void Genera_un_wod_valido(WodGoal goal, WodLevel level, int minutes)
    {
        var generator = new WodGenerator(new Random(42));
        var wod = generator.Generate(new GenerateWodRequest(level, minutes, goal, null, null, null));
        Assert.False(string.IsNullOrWhiteSpace(wod.Name));
        Assert.False(string.IsNullOrWhiteSpace(wod.Description));
        Assert.Equal("Generador local Vittoria", wod.Source);
        Assert.Equal(level, wod.Level);
        Assert.True(wod.TimeCapMinutes is > 0 and <= 90);
    }

    [Fact]
    public void Fuerza_incluye_ejercicio_para_detectar_pr()
    {
        var wod = new WodGenerator(new Random(1)).Generate(new GenerateWodRequest(WodLevel.Intermediate, 45, WodGoal.Strength, null, null, null));
        Assert.Equal(WodType.Strength, wod.Type);
        Assert.Equal(ScoreType.Load, wod.ScoreType);
        Assert.NotNull(wod.ExerciseName);
        Assert.Equal(3, wod.RepScheme);
    }

    [Fact]
    public void El_tipo_preferido_define_el_objetivo_general()
    {
        var wod = new WodGenerator(new Random(7)).Generate(new GenerateWodRequest(WodLevel.Advanced, 30, WodGoal.General, WodType.Gymnastics, null, null));
        Assert.Equal(WodType.Gymnastics, wod.Type);
    }
}

public class RuleBasedAiTests
{
    private static readonly DateOnly Today = new(2026, 12, 8);

    private static AiAthleteContext Context(DateOnly? lastAttendance, double avgPerWeek, IReadOnlyList<AiBodyPoint> body, string? goal = null) =>
        new("Sofía", 29, "Female", "Intermedio", goal, 165m, Today,
            new AttendanceStatsDto(0, 2, 40, 0, avgPerWeek, lastAttendance, []),
            [], [], body, []);

    [Fact]
    public void Detecta_inasistencia_prolongada()
    {
        var analysis = AiService.RuleBasedAnalysis(InsightKind.Performance, Context(Today.AddDays(-20), 1, []));
        Assert.Equal("alto", analysis.RiskLevel);
        Assert.Contains("20 días", analysis.Recommendations[0]);
    }

    [Fact]
    public void Detecta_aumento_de_grasa_y_objetivo_de_peso()
    {
        var body = new List<AiBodyPoint>
        {
            new(Today.AddMonths(-2), 76m, 18m, 30m, 72m),
            new(Today, 80m, 22m, 29m, 76m)
        };
        var analysis = AiService.RuleBasedAnalysis(InsightKind.Nutrition, Context(Today, 3, body, "Bajar a 78 kg"));
        Assert.Equal("alto", analysis.RiskLevel);
        Assert.Contains(analysis.Highlights, h => h.StartsWith("Grasa corporal"));
        Assert.Contains(analysis.Highlights, h => h.Contains("78"));
    }

    [Fact]
    public void Sin_evaluaciones_recomienda_la_primera()
    {
        var analysis = AiService.RuleBasedAnalysis(InsightKind.Nutrition, Context(Today, 3, []));
        Assert.Single(analysis.Recommendations);
        Assert.Empty(analysis.Highlights);
    }
}

public class SignatureTests
{
    [Fact]
    public void Firma_de_webhook_de_stripe()
    {
        const string secret = "whsec_prueba_local";
        var gateway = new StripeGateway(null!, Options.Create(new StripeOptions { SecretKey = "sk_test_x", WebhookSecret = secret }),
            Options.Create(new AppOptions()));
        const string payload = "{\"type\":\"checkout.session.completed\"}";
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();

        Assert.True(gateway.VerifySignature(payload, $"t={ts},v1={sig}"));
        Assert.False(gateway.VerifySignature(payload + " ", $"t={ts},v1={sig}"));
        Assert.False(gateway.VerifySignature(payload, $"t=1000,v1={sig}")); // fuera de tolerancia
        Assert.False(gateway.VerifySignature(payload, null));
    }

    [Fact]
    public void Url_firmada_del_almacenamiento_local()
    {
        var root = Path.Combine(Path.GetTempPath(), "vittoria-tests", Guid.NewGuid().ToString("N"));
        var storage = new LocalFileStorage(
            Options.Create(new StorageOptions { LocalRootPath = root, SigningKey = "clave-de-prueba-de-al-menos-32-caracteres" }),
            Options.Create(new JwtOptions()), null!);

        var key = "photos/abc/2026/12/foto.jpg";
        var url = storage.GetReadUrl(key);
        var query = url[(url.IndexOf('?') + 1)..].Split('&').Select(p => p.Split('=')).ToDictionary(p => p[0], p => p[1]);
        var exp = long.Parse(query["exp"]);

        Assert.StartsWith($"/api/files/{key}?", url);
        Assert.True(storage.IsValidSignature(key, exp, query["sig"]));
        Assert.False(storage.IsValidSignature("photos/otro.jpg", exp, query["sig"]));
        Assert.False(storage.IsValidSignature(key, exp + 3600, query["sig"]));
        Assert.Throws<AppException>(() => storage.ResolvePath("../../secreto.txt"));
    }

    [Fact]
    public void Tipo_de_archivo_sale_de_la_extension()
    {
        Assert.Equal("image/jpeg", FileContentTypes.FromKey("photos/2026/12/abc.JPG"));
        Assert.Equal("application/pdf", FileContentTypes.FromKey("plans/x.pdf"));
        Assert.Equal("application/octet-stream", FileContentTypes.FromKey("otros/pagina.html"));
    }
}

public class ClientIpTests
{
    private static Microsoft.AspNetCore.Http.DefaultHttpContext Ctx(string remote, string? xff)
    {
        var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        ctx.Connection.RemoteIpAddress = System.Net.IPAddress.Parse(remote);
        if (xff is not null) ctx.Request.Headers["X-Forwarded-For"] = xff;
        return ctx;
    }

    [Fact]
    public void Detras_de_la_web_usa_la_ultima_ip_reenviada()
    {
        Assert.Equal("201.150.10.7", ClientIp.ForRateLimit(Ctx("127.0.0.1", "201.150.10.7")));
        // El cliente intenta falsear agregando otra IP antes: se ignora.
        Assert.Equal("201.150.10.7", ClientIp.ForRateLimit(Ctx("::1", "1.2.3.4, 201.150.10.7")));
    }

    [Fact]
    public void Conexion_directa_ignora_el_encabezado()
    {
        Assert.Equal("189.200.1.1", ClientIp.ForRateLimit(Ctx("189.200.1.1", "1.2.3.4")));
        Assert.Equal("127.0.0.1", ClientIp.ForRateLimit(Ctx("127.0.0.1", null)));
        Assert.Equal("127.0.0.1", ClientIp.ForRateLimit(Ctx("127.0.0.1", "basura")));
    }
}

public class PostgresConnectionTests
{
    [Fact]
    public void Formato_npgsql_queda_igual()
    {
        const string cs = "Host=localhost;Port=5432;Database=vittoria;Username=postgres;Password=postgres";
        Assert.Equal(cs, PostgresConnection.Normalize(cs));
    }

    [Fact]
    public void Convierte_la_url_de_neon()
    {
        var cs = PostgresConnection.Normalize(
            "postgresql://vittoria_owner:p%40ss%3Aword@ep-cool-name-123456.us-east-2.aws.neon.tech/vittoria?sslmode=require&channel_binding=require");
        var b = new Npgsql.NpgsqlConnectionStringBuilder(cs);
        Assert.Equal("ep-cool-name-123456.us-east-2.aws.neon.tech", b.Host);
        Assert.Equal(5432, b.Port);
        Assert.Equal("vittoria", b.Database);
        Assert.Equal("vittoria_owner", b.Username);
        Assert.Equal("p@ss:word", b.Password);
        Assert.Equal(Npgsql.SslMode.Require, b.SslMode);
    }

    [Fact]
    public void Url_con_puerto_y_sin_ssl()
    {
        var b = new Npgsql.NpgsqlConnectionStringBuilder(
            PostgresConnection.Normalize("postgres://postgres:postgres@127.0.0.1:55432/vittoria_box?sslmode=disable"));
        Assert.Equal(55432, b.Port);
        Assert.Equal(Npgsql.SslMode.Disable, b.SslMode);
    }
}

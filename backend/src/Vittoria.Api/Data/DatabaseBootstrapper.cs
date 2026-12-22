using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using Vittoria.Api.Auth;
using Vittoria.Api.Common;
using Vittoria.Api.Domain;

namespace Vittoria.Api.Data;

/// <summary>
/// Al iniciar: si la base está vacía ejecuta schema.sql (y seed.sql si SeedDemoData = true),
/// y crea el administrador inicial definido en BootstrapAdmin si no existe ningún Admin.
/// Si aun así no hay administrador, genera el código de primer uso para crearlo desde la web.
/// </summary>
public static class DatabaseBootstrapper
{
    public static async Task InitializeAsync(IServiceProvider services, ILogger logger)
    {
        using var scope = services.CreateScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var options = sp.GetRequiredService<IOptions<DatabaseOptions>>().Value;

        var connection = (NpgsqlConnection)db.Database.GetDbConnection();
        await connection.OpenAsync();
        try
        {
            bool hasSchema;
            await using (var check = new NpgsqlCommand("SELECT to_regclass('public.users') IS NOT NULL", connection))
                hasSchema = (bool)(await check.ExecuteScalarAsync() ?? false);

            if (!hasSchema)
            {
                if (!options.AutoCreateSchema)
                {
                    logger.LogWarning("La base de datos no tiene el esquema. Ejecuta database/schema.sql o activa Database:AutoCreateSchema.");
                    return;
                }
                await ExecuteEmbeddedScriptAsync(connection, "schema.sql");
                logger.LogInformation("Esquema de base de datos creado.");
                if (options.SeedDemoData)
                {
                    await ExecuteEmbeddedScriptAsync(connection, "seed.sql");
                    logger.LogInformation("Datos de demostración cargados (contraseña demo: Vittoria2026!).");
                }
            }
        }
        finally
        {
            await connection.CloseAsync();
        }

        await EnsureBootstrapAdminAsync(sp, db, logger);

        // Sin administrador: código de un solo uso para crearlo desde la web (/setup).
        if (!await db.Users.AnyAsync(u => u.Role == UserRole.Admin && u.DeletedAt == null))
        {
            var code = sp.GetRequiredService<FirstAdminSetup>().NewCode();
            logger.LogWarning("PRIMER USO: no hay administrador. Abre la web en /setup y escribe este codigo: {Code}", code);
        }
    }

    private static async Task ExecuteEmbeddedScriptAsync(NpgsqlConnection connection, string resourceName)
    {
        var assembly = typeof(DatabaseBootstrapper).Assembly;
        await using var stream = assembly.GetManifestResourceStream(resourceName)
                                 ?? throw new InvalidOperationException($"No se encontró el recurso embebido {resourceName}.");
        using var reader = new StreamReader(stream);
        var sql = await reader.ReadToEndAsync();

        await using var tx = await connection.BeginTransactionAsync();
        await using var command = new NpgsqlCommand(sql, connection, tx) { CommandTimeout = 300 };
        await command.ExecuteNonQueryAsync();
        await tx.CommitAsync();
    }

    private static async Task EnsureBootstrapAdminAsync(IServiceProvider sp, AppDbContext db, ILogger logger)
    {
        var admin = sp.GetRequiredService<IOptions<BootstrapAdminOptions>>().Value;
        if (string.IsNullOrWhiteSpace(admin.Email) || string.IsNullOrWhiteSpace(admin.Password)) return;
        if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin && u.DeletedAt == null)) return;

        var email = admin.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email == email && u.DeletedAt == null))
        {
            logger.LogWarning("BootstrapAdmin: ya existe un usuario con el correo {Email} y no es administrador.", email);
            return;
        }
        PasswordPolicy.Validate(admin.Password);
        var hasher = sp.GetRequiredService<IPasswordHasher>();
        db.Users.Add(new User
        {
            Email = email,
            PasswordHash = hasher.Hash(admin.Password),
            FirstName = admin.FirstName,
            LastName = admin.LastName,
            Role = UserRole.Admin
        });
        await db.SaveChangesAsync();
        logger.LogInformation("Administrador inicial creado: {Email}", email);
    }
}

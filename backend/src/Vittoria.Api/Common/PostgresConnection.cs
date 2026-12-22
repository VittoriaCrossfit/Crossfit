using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace Vittoria.Api.Common;

/// <summary>
/// Acepta la cadena de conexión en formato Npgsql (Host=...;Database=...) o como URL
/// (postgresql://usuario:contraseña@host:puerto/base?sslmode=require), que es la que dan Neon, Render o Supabase.
/// </summary>
public static class PostgresConnection
{
    public static string Normalize(string value)
    {
        var v = value.Trim();
        if (!v.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !v.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            return v;

        var uri = new Uri(v);
        var b = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            // Las bases que se apagan solas (Neon) tardan unos segundos en despertar.
            Timeout = 30,
            MaxPoolSize = 10
        };
        var user = uri.UserInfo.Split(':', 2);
        if (user[0].Length > 0) b.Username = Uri.UnescapeDataString(user[0]);
        if (user.Length > 1) b.Password = Uri.UnescapeDataString(user[1]);

        var query = QueryHelpers.ParseQuery(uri.Query);
        var sslMode = query.TryGetValue("sslmode", out var s) ? s.ToString().ToLowerInvariant() : "";
        b.SslMode = sslMode switch
        {
            "disable" => SslMode.Disable,
            "allow" => SslMode.Allow,
            "require" => SslMode.Require,
            "verify-ca" => SslMode.VerifyCA,
            "verify-full" => SslMode.VerifyFull,
            _ => SslMode.Prefer
        };
        return b.ConnectionString;
    }
}

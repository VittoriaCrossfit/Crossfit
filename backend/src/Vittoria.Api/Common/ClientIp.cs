using System.Net;

namespace Vittoria.Api.Common;

public static class ClientIp
{
    /// <summary>
    /// IP del cliente para el límite de intentos. Cuando la API va detrás de la web (Next) en el mismo equipo,
    /// todas las peticiones llegan desde 127.0.0.1; ahí se usa la ÚLTIMA IP de X-Forwarded-For, la que puso el
    /// proxy de entrada (Caddy, Render, Cloudflare). El cliente solo puede agregar IPs antes, no cambiar esa.
    /// Sin esto, todo el gimnasio compartiría un solo límite de 10 intentos por minuto.
    /// </summary>
    public static string ForRateLimit(HttpContext ctx)
    {
        var remote = ctx.Connection.RemoteIpAddress;
        if (remote is not null && IPAddress.IsLoopback(remote))
        {
            var header = ctx.Request.Headers["X-Forwarded-For"].ToString();
            var last = header.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).LastOrDefault();
            if (last is not null && IPAddress.TryParse(last, out var forwarded)) return forwarded.ToString();
        }
        return remote?.ToString() ?? "anon";
    }
}

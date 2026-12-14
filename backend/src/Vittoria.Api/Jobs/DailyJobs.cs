using Vittoria.Api.Common;
using Vittoria.Api.Services;
using Vittoria.Api.Services.Ai;

namespace Vittoria.Api.Jobs;

/// <summary>
/// Tareas periódicas (cada 6 horas y al arrancar):
///  1. Pagos pendientes → vencidos y membresías → vencidas.
///  2. Genera las clases de los próximos 14 días.
///  3. Ejecuta el motor de alertas de IA.
/// </summary>
public sealed class DailyJobs(IServiceScopeFactory scopes, ILogger<DailyJobs> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(6);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
            using var timer = new PeriodicTimer(Interval);
            do
            {
                await RunOnceAsync(stoppingToken);
            } while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException)
        {
            // Apagado normal de la aplicación.
        }
    }

    public async Task RunOnceAsync(CancellationToken ct)
    {
        try
        {
            using var scope = scopes.CreateScope();
            var sp = scope.ServiceProvider;
            var clock = sp.GetRequiredService<IGymClock>();

            var (overdue, expired) = await sp.GetRequiredService<MembershipService>().RefreshStatusesAsync(ct);
            var today = clock.Today;
            await sp.GetRequiredService<ClassService>().EnsureSessionsAsync(today, today.AddDays(14), ct);
            var alerts = await sp.GetRequiredService<AlertEngine>().RunAsync(ct);

            logger.LogInformation("Tareas periódicas: {Overdue} pagos vencidos, {Expired} membresías vencidas, {Alerts} alertas nuevas",
                overdue, expired, alerts);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Error en las tareas periódicas");
        }
    }
}

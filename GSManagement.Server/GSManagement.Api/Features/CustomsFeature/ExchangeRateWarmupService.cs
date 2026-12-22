using GSManagement.Api.Shared.Utils;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// Keeps today's official NBC rate cached, so no page waits on the (slow) NBC site: fetched
/// shortly after the API starts, then checked every half hour (a new day, or a rate the NBC
/// published later in the day). Failures are quiet: pages fall back to the Customs Setup rates.
/// </summary>
public class ExchangeRateWarmupService(ILogger<ExchangeRateWarmupService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Let the API finish starting (and migrating) first.
        try { await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken); }
        catch (OperationCanceledException) { return; }

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(30));
        do
        {
            try
            {
                var rate = await OfficialExchangeRateHelper.GetRateAsync(AppClock.Today);
                if (rate is null) logger.LogInformation("NBC exchange rate not available right now; using Customs Setup rates.");
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Could not fetch the NBC exchange rate.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
    }
}

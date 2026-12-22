using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public sealed class SessionCleanup(IServiceScopeFactory scopes, ILogger<SessionCleanup> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(30));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<RosterDb>();
                await db.Sessions.Where(session => session.ExpiresAt <= DateTime.UtcNow).ExecuteDeleteAsync(stoppingToken);
                var now = DateTime.UtcNow;
                await db.EmailChallenges.Where(challenge => challenge.ExpiresAt <= now && challenge.SendWindowStartedAt <= now.AddMinutes(-15)).ExecuteDeleteAsync(stoppingToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogWarning("Expired session cleanup will retry on its next interval.");
            }
        }
    }
}

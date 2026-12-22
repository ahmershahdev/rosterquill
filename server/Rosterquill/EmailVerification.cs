using System.Data;
using System.Globalization;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public sealed record EmailCodeInput(Guid ChallengeId, string? Code);
public sealed record EmailResendInput(Guid ChallengeId);

public sealed class EmailVerification(RosterDb db, IDataProtectionProvider protection, LocalMailDelivery mail, ILogger<EmailVerification> logger)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan ResendDelay = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan SendWindow = TimeSpan.FromMinutes(15);
    private const int MaxAttempts = 5;
    private const int MaxSends = 5;
    private readonly IDataProtector protector = protection.CreateProtector("Rosterquill.EmailCode.v1");

    public sealed record Issue(EmailCodeChallenge? Challenge, string Email, string? PlainCode, IResult? Failure = null);

    // Called within the credential or resend transaction. Delivery happens after the committed challenge.
    public async Task<Issue> PrepareAsync(Account account, bool resend, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var existing = await db.EmailChallenges.FindAsync([account.Id], ct);
        var sameIdentity = existing?.SecurityStamp == account.SecurityStamp;
        if (!resend && sameIdentity && existing!.ExpiresAt > now)
            return new Issue(existing, account.Email, null);
        if (sameIdentity && existing!.IssuedAt.Add(ResendDelay) > now)
            return new Issue(null, account.Email, null, Limited(existing.IssuedAt.Add(ResendDelay), now));

        var windowStart = existing is not null && existing.SendWindowStartedAt.Add(SendWindow) > now
            ? existing.SendWindowStartedAt : now;
        var count = existing is not null && windowStart == existing.SendWindowStartedAt ? existing.SendCount : 0;
        if (count >= MaxSends)
            return new Issue(null, account.Email, null, Limited(windowStart.Add(SendWindow), now));

        string code;
        do
        {
            code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
        } while (existing is not null && IsMatch(existing, code));
        var challenge = existing ?? new EmailCodeChallenge { AccountId = account.Id };
        challenge.ChallengeId = Guid.NewGuid();
        challenge.SecurityStamp = account.SecurityStamp;
        challenge.IssuedAt = now;
        challenge.ExpiresAt = now.Add(Lifetime);
        challenge.SendWindowStartedAt = windowStart;
        challenge.SendCount = count + 1;
        challenge.FailedAttempts = 0;
        challenge.Version = Guid.NewGuid();
        challenge.ProtectedDigest = protector.Protect(Convert.ToHexString(Digest(challenge, code)));
        if (existing is null) db.EmailChallenges.Add(challenge);
        return new Issue(challenge, account.Email, code);
    }

    public async Task<IResult> DeliverAsync(Issue issue)
    {
        if (issue.Failure is not null) return issue.Failure;
        var challenge = issue.Challenge!;
        if (issue.PlainCode is not null)
        {
            try { await mail.SendCodeAsync(issue.Email, issue.PlainCode); }
            catch (Exception error) when (error is SmtpException or IOException or UnauthorizedAccessException or InvalidOperationException or OperationCanceledException or FormatException)
            {
                logger.LogWarning("Local email delivery failed. The undelivered verification code is invalidated.");
                // Only invalidate this specific issue; a concurrently replaced challenge must remain valid.
                await db.EmailChallenges.Where(item => item.ChallengeId == challenge.ChallengeId)
                    .ExecuteUpdateAsync(update => update
                        .SetProperty(item => item.ExpiresAt, DateTime.UtcNow)
                        .SetProperty(item => item.Version, Guid.NewGuid()));
                return Results.Json(new { title = "The verification email could not be delivered. Sign in again after a minute.", code = "email_delivery_unavailable" }, statusCode: 503);
            }
        }
        return Results.Json(new
        {
            code = "email_verification_required",
            challenge.ChallengeId,
            email = issue.Email,
            expiresAt = DateTime.SpecifyKind(challenge.ExpiresAt, DateTimeKind.Utc),
            resendAvailableAt = DateTime.SpecifyKind(challenge.IssuedAt.Add(ResendDelay), DateTimeKind.Utc),
            attemptsRemaining = MaxAttempts - challenge.FailedAttempts,
            inboxUrl = mail.InboxUrl,
        }, statusCode: 202);
    }

    public async Task<IResult> ResendAsync(EmailResendInput input, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var (challenge, account) = await FindCurrentAsync(input.ChallengeId, ct);
        if (challenge is null || account is null) return Invalid();
        var issue = await PrepareAsync(account, true, ct);
        if (issue.Failure is not null) return issue.Failure;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return await DeliverAsync(issue);
    }

    public async Task<IResult> CompleteAsync(EmailCodeInput input, HttpContext context, CancellationToken ct)
    {
        if (input.Code is not { Length: 6 } || !input.Code.All(char.IsAsciiDigit))
            return Results.BadRequest(new { title = "Enter the six-digit verification code." });
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var (challenge, account) = await FindCurrentAsync(input.ChallengeId, ct);
        if (challenge is null || account is null || challenge.FailedAttempts >= MaxAttempts) return Invalid();

        if (!IsMatch(challenge, input.Code))
        {
            challenge.FailedAttempts++;
            challenge.Version = Guid.NewGuid();
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Invalid();
        }

        account.EmailVerifiedAt = DateTime.UtcNow;
        account.Version = Guid.NewGuid();
        account.SecurityStamp = Guid.NewGuid();
        db.EmailChallenges.Remove(challenge); // Consume the challenge in the same transaction as verification and session creation.
        var audit = new AuditEvent { ActorId = account.Id, Actor = account.Name, Action = "Email verified", Resource = "Accounts", ResourceId = account.Id };
        DomainService.Stamp(audit, true);
        db.Audit.Add(audit);
        var session = AuthEndpoints.CreateSession(account, db);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await AuthEndpoints.IssueCookieAsync(context, account, session);
        return Results.Ok(AuthEndpoints.Profile(account));
    }

    private async Task<(EmailCodeChallenge? Challenge, Account? Account)> FindCurrentAsync(Guid id, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var challenge = await db.EmailChallenges.SingleOrDefaultAsync(item => item.ChallengeId == id && item.ExpiresAt > now, ct);
        if (challenge is null) return (null, null);
        var account = await db.Accounts.SingleOrDefaultAsync(item =>
            item.Id == challenge.AccountId && item.Active && item.EmailVerifiedAt == null &&
            item.SecurityStamp == challenge.SecurityStamp && (item.LockedUntil == null || item.LockedUntil <= now), ct);
        return (challenge, account);
    }

    private static byte[] Digest(EmailCodeChallenge challenge, string code) =>
        SHA256.HashData(Encoding.UTF8.GetBytes($"{challenge.ChallengeId:N}:{challenge.SecurityStamp:N}:{code}"));

    private bool IsMatch(EmailCodeChallenge challenge, string code)
    {
        try
        {
            var expected = Convert.FromHexString(protector.Unprotect(challenge.ProtectedDigest));
            return CryptographicOperations.FixedTimeEquals(expected, Digest(challenge, code));
        }
        catch (Exception error) when (error is CryptographicException or FormatException) { return false; }
    }

    private static IResult Invalid() => Results.BadRequest(new
    {
        title = "This verification code is invalid, expired or already used. Request a new code or sign in again.",
        code = "email_code_invalid",
    });

    private static IResult Limited(DateTime availableAt, DateTime now) =>
        Results.Json(new
        {
            title = "Wait before requesting another verification code.",
            code = "email_resend_limited",
            retryAfterSeconds = Math.Max(1, (int)Math.Ceiling((availableAt - now).TotalSeconds)),
        }, statusCode: 429);
}

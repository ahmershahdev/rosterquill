using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public sealed record LoginInput(string Email, string Password, BotProof? Bot = null);
public sealed record AccountInput(string Name, string Email, string Role, Guid? StudentId, string? Password, bool Active, Guid Version);
public sealed record PasswordInput(string CurrentPassword, string NewPassword);

public static class AuthEndpoints
{
    private static readonly string DummyHash = new PasswordHasher<Account>().HashPassword(new Account(), Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)));
    public static Guid UserId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static Guid? StudentId(ClaimsPrincipal user) => Guid.TryParse(user.FindFirstValue("student"), out var id) ? id : null;
    public static string Role(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.Role) ?? "";
    public static object Profile(Account a) => new { a.Id, a.Name, a.Email, a.Role, a.StudentId, a.Active, a.Version, EmailVerified = a.EmailVerifiedAt != null };

    public static async Task<bool> IsCurrentSessionAsync(ClaimsPrincipal? user, RosterDb db, CancellationToken ct)
    {
        if (!Guid.TryParse(user?.FindFirstValue(ClaimTypes.NameIdentifier), out var accountId) ||
            !Guid.TryParse(user?.FindFirstValue("stamp"), out var stamp) ||
            !Guid.TryParse(user?.FindFirstValue("session"), out var sessionId))
            return false;
        return await (from account in db.Accounts
                      join session in db.Sessions on account.Id equals session.AccountId
                      where account.Id == accountId && account.Active && account.EmailVerifiedAt != null && account.SecurityStamp == stamp &&
                          session.Id == sessionId && session.ExpiresAt > DateTime.UtcNow
                      select session.Id).AnyAsync(ct);
    }

    public static void Map(WebApplication app)
    {
        var auth = app.MapGroup("/api/auth");
        auth.MapGet("/csrf", (HttpContext context, IAntiforgery csrf) => Results.Ok(new { token = csrf.GetAndStoreTokens(context).RequestToken }));
        auth.MapGet("/bot-protection", (CaptchaSettings settings) => Results.Ok(new { settings.Enabled, settings.V3SiteKey, settings.V2SiteKey }));
        auth.MapPost("/login", async (LoginInput input, HttpContext context, RosterDb db, IPasswordHasher<Account> hasher, BotProtection bot, EmailVerification verification, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 || string.IsNullOrEmpty(input.Password) || input.Password.Length > 256)
                return Results.BadRequest(new { title = "Enter a valid email and password." });
            if (await bot.ValidateAsync(input.Bot, "login", ct) is { } rejected) return rejected;
            var email = input.Email.Trim().ToUpperInvariant();
            var account = await db.Accounts.SingleOrDefaultAsync(a => a.NormalizedEmail == email, ct);
            // Verify a dummy hash for unknown accounts so the password hashing cost is comparable.
            var candidate = account ?? new Account();
            var hash = account?.PasswordHash ?? DummyHash;
            var verified = hasher.VerifyHashedPassword(candidate, hash, input.Password);
            var now = DateTime.UtcNow;
            if (account is null || !account.Active || account.LockedUntil > now || verified == PasswordVerificationResult.Failed)
            {
                if (account is { Active: true } && (account.LockedUntil is null || account.LockedUntil <= now))
                    await db.Accounts.Where(a => a.Id == account.Id && a.SecurityStamp == account.SecurityStamp && (a.LockedUntil == null || a.LockedUntil <= now))
                        .ExecuteUpdateAsync(update => update.SetProperty(a => a.FailedLogins, a => a.LockedUntil != null ? 1 : a.FailedLogins + 1)
                            .SetProperty(a => a.LockedUntil, a => a.LockedUntil == null && a.FailedLogins >= 4 ? now.AddMinutes(15) : (DateTime?)null), ct);
                return Results.Json(new { title = "Email or password is incorrect." }, statusCode: 401);
            }
            var updatedHash = verified == PasswordVerificationResult.SuccessRehashNeeded ? hasher.HashPassword(account, input.Password) : account.PasswordHash;
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var changed = await db.Accounts.Where(a => a.Id == account.Id && a.Active && a.SecurityStamp == account.SecurityStamp && (a.LockedUntil == null || a.LockedUntil <= now))
                .ExecuteUpdateAsync(update => update.SetProperty(a => a.FailedLogins, 0).SetProperty(a => a.LockedUntil, (DateTime?)null).SetProperty(a => a.PasswordHash, updatedHash), ct);
            if (changed != 1) return Results.Json(new { title = "Email or password is incorrect." }, statusCode: 401);
            if (account.EmailVerifiedAt is null)
            {
                var issue = await verification.PrepareAsync(account, false, ct);
                if (issue.Failure is not null) return issue.Failure;
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return await verification.DeliverAsync(issue);
            }
            var session = CreateSession(account, db);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            await IssueCookieAsync(context, account, session);
            return Results.Ok(Profile(account));
        }).RequireRateLimiting("login");
        auth.MapPost("/verify-email", (EmailCodeInput input, EmailVerification verification, HttpContext context, CancellationToken ct) =>
            verification.CompleteAsync(input, context, ct)).RequireRateLimiting("email-code");
        auth.MapPost("/resend-email-code", (EmailResendInput input, EmailVerification verification, CancellationToken ct) =>
            verification.ResendAsync(input, ct)).RequireRateLimiting("email-resend");
        auth.MapGet("/me", async (ClaimsPrincipal user, RosterDb db) =>
        {
            var a = await db.Accounts.AsNoTracking().SingleAsync(x => x.Id == UserId(user));
            return Results.Ok(Profile(a));
        }).RequireAuthorization();
        auth.MapPost("/logout", async (HttpContext context, RosterDb db) =>
        {
            if (Guid.TryParse(context.User.FindFirstValue("session"), out var sessionId))
                await db.Sessions.Where(s => s.Id == sessionId && s.AccountId == UserId(context.User)).ExecuteDeleteAsync();
            await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        }).RequireAuthorization();
        auth.MapPost("/password", async (PasswordInput input, ClaimsPrincipal user, HttpContext context, RosterDb db, IPasswordHasher<Account> hasher, CancellationToken ct) =>
        {
            var a = await db.Accounts.SingleAsync(x => x.Id == UserId(user), ct);
            if (string.IsNullOrEmpty(input.CurrentPassword) || input.CurrentPassword.Length > 256 || hasher.VerifyHashedPassword(a, a.PasswordHash, input.CurrentPassword) == PasswordVerificationResult.Failed)
                return Results.BadRequest(new { title = "Current password is incorrect." });
            if (!ValidPassword(input.NewPassword)) return Results.BadRequest(new { title = "Use at least 12 characters and at most 128." });
            a.PasswordHash = hasher.HashPassword(a, input.NewPassword);
            a.SecurityStamp = Guid.NewGuid(); a.Version = Guid.NewGuid();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (!await IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
            DomainService.Audit(db, user, "Password changed", "Accounts", a.Id);
            var session = CreateSession(a, db);
            try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
            catch (DbUpdateConcurrencyException) { return Results.Conflict(new { title = "Account changed. Sign in again." }); }
            await IssueCookieAsync(context, a, session);
            return Results.NoContent();
        }).RequireAuthorization().RequireRateLimiting("password");

        var accounts = app.MapGroup("/api/accounts").RequireAuthorization(p => p.RequireRole(Roles.Administrator));
        accounts.MapGet("/", async (RosterDb db) => Results.Ok((await db.Accounts.AsNoTracking().OrderBy(a => a.Name).Take(500).ToListAsync()).Select(Profile)));
        accounts.MapPost("/", (AccountInput input, ClaimsPrincipal user, RosterDb db, IPasswordHasher<Account> hasher, CancellationToken ct) => SaveAccount(null, input, user, db, hasher, ct));
        accounts.MapPut("/{id:guid}", (Guid id, AccountInput input, ClaimsPrincipal user, RosterDb db, IPasswordHasher<Account> hasher, CancellationToken ct) => SaveAccount(id, input, user, db, hasher, ct));
    }

    private static bool ValidPassword(string? password) => password is { Length: >= 12 and <= 128 };

    private static async Task<IResult> SaveAccount(Guid? id, AccountInput input, ClaimsPrincipal user, RosterDb db, IPasswordHasher<Account> hasher, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 120 || string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 || !new EmailAddressAttribute().IsValid(input.Email) || !Roles.All.Contains(input.Role))
            return Results.BadRequest(new { title = "Enter a valid name, email and role." });
        if ((id is null || !string.IsNullOrEmpty(input.Password)) && !ValidPassword(input.Password))
            return Results.BadRequest(new { title = "Use a password between 12 and 128 characters." });
        if (input.Role == Roles.Student && (input.StudentId is null || !await db.Students.AnyAsync(s => s.Id == input.StudentId)))
            return Results.BadRequest(new { title = "Select an existing student for this account." });
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (!await IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
        var account = id is null ? new Account { Id = Guid.NewGuid() } : await db.Accounts.FindAsync([id.Value], ct);
        if (account is null) return Results.NotFound();
        if (id is not null && account.Version != input.Version) return Results.Conflict(new { title = "This account has changed. Reload and try again." });
        if (account.Id == UserId(user) && (!input.Active || input.Role != Roles.Administrator || input.Email.Trim().ToUpperInvariant() != account.NormalizedEmail))
            return Results.BadRequest(new { title = "Your own administrator access must remain active. Change your password in settings." });
        if (account.Role == Roles.Faculty && input.Role != Roles.Faculty && await db.Courses.AnyAsync(c => c.FacultyId == account.Id))
            return Results.BadRequest(new { title = "Reassign this faculty member's courses first." });
        var address = input.Email.Trim();
        if (!System.Net.Mail.MailAddress.TryCreate(address, out var parsedAddress) ||
            !string.Equals(parsedAddress.Address, address, StringComparison.OrdinalIgnoreCase))
            return Results.BadRequest(new { title = "Enter a valid individual email address." });
        if (account.NormalizedEmail != address.ToUpperInvariant()) account.EmailVerifiedAt = null;
        account.Name = input.Name.Trim(); account.Email = address; account.NormalizedEmail = account.Email.ToUpperInvariant();
        account.Role = input.Role; account.StudentId = input.Role == Roles.Student ? input.StudentId : null;
        account.Active = input.Active; account.Version = Guid.NewGuid(); account.SecurityStamp = Guid.NewGuid();
        if (!string.IsNullOrEmpty(input.Password)) { account.PasswordHash = hasher.HashPassword(account, input.Password); account.FailedLogins = 0; account.LockedUntil = null; }
        if (id is null) db.Accounts.Add(account);
        DomainService.Audit(db, user, id is null ? "Created" : "Updated", "Accounts", account.Id);
        try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
        catch (DbUpdateException) { return Results.Conflict(new { title = "An email or student account already exists, or the record changed." }); }
        return Results.Ok(Profile(account));
    }

    internal static AccountSession CreateSession(Account account, RosterDb db)
    {
        var expires = DateTime.UtcNow.AddHours(8);
        var session = new AccountSession { Id = Guid.NewGuid(), AccountId = account.Id, ExpiresAt = expires };
        db.Sessions.Add(session);
        return session;
    }

    internal static async Task IssueCookieAsync(HttpContext context, Account account, AccountSession session)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, account.Id.ToString()), new(ClaimTypes.Name, account.Name),
            new(ClaimTypes.Role, account.Role), new("stamp", account.SecurityStamp.ToString()), new("session", session.Id.ToString())
        };
        if (account.StudentId is Guid id) claims.Add(new Claim("student", id.ToString()));
        await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
            new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme)), new AuthenticationProperties { ExpiresUtc = session.ExpiresAt });
    }
}

using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Rosterquill;

public sealed record BotProof(string? Version, string? Token, string? Website);

public sealed class CaptchaSettings
{
    public bool Enabled { get; }
    public string V3SiteKey { get; }
    public string V2SiteKey { get; }
    internal string V3Secret { get; }
    internal string V2Secret { get; }
    internal string Hostname { get; }
    internal double MinimumScore { get; }
    internal Uri VerificationEndpoint { get; }

    public CaptchaSettings(IConfiguration configuration, bool development)
    {
        V3SiteKey = configuration["Recaptcha:V3SiteKey"]?.Trim() ?? "";
        V2SiteKey = configuration["Recaptcha:V2SiteKey"]?.Trim() ?? "";
        V3Secret = configuration["Recaptcha:V3SecretKey"]?.Trim() ?? "";
        V2Secret = configuration["Recaptcha:V2SecretKey"]?.Trim() ?? "";
        var keys = new[] { V3SiteKey, V3Secret, V2SiteKey, V2Secret };
        Enabled = keys.Any(key => key.Length > 0);
        if ((!development || Enabled) && (keys.Any(string.IsNullOrWhiteSpace) || V2SiteKey == V3SiteKey || V2Secret == V3Secret))
            throw new InvalidOperationException("Configure distinct reCAPTCHA v3 and v2 site and secret keys.");
        var configuredHost = configuration["Recaptcha:Hostname"]?.Trim();
        Hostname = !string.IsNullOrEmpty(configuredHost) ? configuredHost :
            new Uri(configuration["Site:Origin"] ?? "https://rosterquill.ahmershah.dev").Host;
        if (Uri.CheckHostName(Hostname) == UriHostNameType.Unknown)
            throw new InvalidOperationException("Configure a valid reCAPTCHA hostname.");
        MinimumScore = configuration.GetValue("Recaptcha:MinimumScore", 0.5);
        if (!double.IsFinite(MinimumScore) || MinimumScore is < 0.1 or > 1)
            throw new InvalidOperationException("Recaptcha:MinimumScore must be between 0.1 and 1.");
        VerificationEndpoint = new Uri("https://www.google.com/recaptcha/api/siteverify");
        // Only isolated Development API tests can use a loopback verification service.
        if (configuration["Recaptcha:DevelopmentVerificationEndpoint"] is { Length: > 0 } endpoint)
        {
            if (!development || !Uri.TryCreate(endpoint, UriKind.Absolute, out var uri) ||
                !uri.IsLoopback || uri.Scheme != "http" || uri.UserInfo.Length != 0)
                throw new InvalidOperationException("A CAPTCHA verification override is only allowed on an HTTP loopback Development service.");
            VerificationEndpoint = uri;
        }
    }
}

public sealed class BotProtection(HttpClient client, CaptchaSettings settings)
{
    public async Task<IResult?> ValidateAsync(BotProof? proof, string action, CancellationToken ct)
    {
        if (!string.IsNullOrEmpty(proof?.Website))
            return Rejected();
        if (!settings.Enabled) return null;
        if (proof?.Token is not { Length: > 0 and <= 8192 } || proof.Version is not ("v2" or "v3"))
            return Rejected();

        var v3 = proof.Version == "v3";
        using var payload = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["secret"] = v3 ? settings.V3Secret : settings.V2Secret,
            ["response"] = proof.Token,
        });
        try
        {
            using var response = await client.PostAsync(settings.VerificationEndpoint, payload, ct);
            if (!response.IsSuccessStatusCode) return Unavailable();
            var verdict = await response.Content.ReadFromJsonAsync<Verification>(cancellationToken: ct);
            if (verdict is null) return Unavailable();
            if (verdict.Errors is { Length: > 0 })
            {
                // Treat provider/configuration/quota failures as unavailable, even with a success flag.
                if (verdict.Errors.Any(error => error is not ("invalid-input-response" or "missing-input-response" or "timeout-or-duplicate")))
                    return Unavailable();
                return Rejected();
            }
            if (!verdict.Success || !string.Equals(verdict.Hostname, settings.Hostname, StringComparison.OrdinalIgnoreCase) ||
                verdict.ChallengeTime is null || verdict.ChallengeTime > DateTimeOffset.UtcNow.AddSeconds(15))
                return Rejected();
            if (!v3) return null; // Google verifies the v2 token's two-minute lifetime and one-time use.
            if (!string.Equals(verdict.Action, action, StringComparison.Ordinal) ||
                verdict.ChallengeTime < DateTimeOffset.UtcNow.AddMinutes(-2) ||
                verdict.Score is not (>= 0 and <= 1))
                return Rejected();
            if (verdict.Score < settings.MinimumScore)
                return Results.Json(new { title = "Complete the security check and try again.", code = "captcha_challenge" }, statusCode: 422);
            return null;
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException or IOException ||
            exception is OperationCanceledException && !ct.IsCancellationRequested)
        {
            return Unavailable();
        }
    }

    private static IResult Rejected() =>
        Results.BadRequest(new { title = "Security verification failed. Please try again.", code = "captcha_invalid" });

    private static IResult Unavailable() =>
        Results.Json(new { title = "Security verification is temporarily unavailable. Please try again shortly.", code = "captcha_unavailable" }, statusCode: 503);

    private sealed record Verification(
        [property: JsonPropertyName("success")] bool Success,
        [property: JsonPropertyName("hostname")] string? Hostname,
        [property: JsonPropertyName("challenge_ts")] DateTimeOffset? ChallengeTime,
        [property: JsonPropertyName("action")] string? Action,
        [property: JsonPropertyName("score")] double? Score,
        [property: JsonPropertyName("error-codes")] string[]? Errors);
}

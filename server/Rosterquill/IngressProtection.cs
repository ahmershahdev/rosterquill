using System.Threading.RateLimiting;
using System.Net;
using System.Net.Sockets;
using Microsoft.AspNetCore.Http.Features;

namespace Rosterquill;

// Apply inexpensive per-network and process limits before database-backed authentication and body parsing.
public sealed class IngressProtection : IDisposable
{
    private readonly ConcurrencyLimiter apiSlots = new(new ConcurrencyLimiterOptions
    {
        PermitLimit = 32,
        QueueLimit = 0,
    });
    private readonly ConcurrencyLimiter credentials;

    public IngressProtection(IWebHostEnvironment environment)
    {
        credentials = new ConcurrencyLimiter(new ConcurrencyLimiterOptions
        {
            PermitLimit = environment.IsDevelopment() ? 16 : 8,
            QueueLimit = 0,
        });
    }
    private readonly PartitionedRateLimiter<HttpContext> networks = PartitionedRateLimiter.Create<HttpContext, string>(context =>
    {
        var address = NetworkKey(context);
        var path = context.Request.Path;
        var api = path.StartsWithSegments("/api");
        var staticAsset = path.StartsWithSegments("/assets") ||
            (path.StartsWithSegments("/workspace") && Path.HasExtension(path.Value));
        var capacity = api ? 360 : staticAsset ? 1200 : 240;
        var partition = api ? "api:" : staticAsset ? "asset:" : "page:";
        return RateLimitPartition.GetTokenBucketLimiter(partition + address, _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = capacity,
            TokensPerPeriod = capacity / 2,
            ReplenishmentPeriod = TimeSpan.FromMinutes(1),
            AutoReplenishment = true,
            QueueLimit = 0,
        });
    });

    public async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        using var networkLease = networks.AttemptAcquire(context);
        if (!networkLease.IsAcquired)
        {
            await RejectAsync(context, networkLease);
            return;
        }
        if (!context.Request.Path.StartsWithSegments("/api"))
        {
            await next(context);
            return;
        }
        var endpoint = context.Request.Path.Value?.TrimEnd('/');
        var upload = string.Equals(endpoint, "/api/documents/upload", StringComparison.OrdinalIgnoreCase);
        var maximumBody = upload ? 6L * 1024 * 1024 : 64L * 1024;
        if (context.Request.ContentLength > maximumBody)
        {
            context.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
            await context.Response.WriteAsJsonAsync(new { title = "The request exceeds the permitted size." }, context.RequestAborted);
            return;
        }
        if (context.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } feature)
            feature.MaxRequestBodySize = maximumBody;
        using var apiLease = apiSlots.AttemptAcquire();
        if (!apiLease.IsAcquired)
        {
            await RejectAsync(context, apiLease);
            return;
        }
        var credentialPath = string.Equals(endpoint, "/api/auth/login", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(endpoint, "/api/auth/password", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(endpoint, "/api/auth/verify-email", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(endpoint, "/api/auth/resend-email-code", StringComparison.OrdinalIgnoreCase);
        using var credentialLease = credentialPath ? credentials.AttemptAcquire() : null;
        if (credentialLease is { IsAcquired: false })
        {
            await RejectAsync(context, credentialLease);
            return;
        }
        await next(context);
    }

    public static bool HasTrustedOrigin(HttpRequest request)
    {
        if (string.Equals(request.Headers["Sec-Fetch-Site"], "cross-site", StringComparison.OrdinalIgnoreCase))
            return false;
        if (!request.Headers.TryGetValue("Origin", out var origin)) return true;
        return origin.Count == 1 && Uri.TryCreate(origin[0], UriKind.Absolute, out var supplied) &&
            Uri.TryCreate($"{request.Scheme}://{request.Host}", UriKind.Absolute, out var expected) &&
            supplied.UserInfo.Length == 0 && supplied.AbsolutePath == "/" &&
            supplied.Query.Length == 0 && supplied.Fragment.Length == 0 &&
            supplied.Scheme == expected.Scheme && supplied.Port == expected.Port &&
            supplied.Host.Equals(expected.Host, StringComparison.OrdinalIgnoreCase);
    }

    public static string NetworkKey(HttpContext context)
    {
        var ip = context.Connection.RemoteIpAddress;
        if (ip?.IsIPv4MappedToIPv6 == true) ip = ip.MapToIPv4();
        if (ip?.AddressFamily == AddressFamily.InterNetworkV6)
        {
            // Prevent an individual IPv6 network from evading quotas by rotating interface addresses.
            var bytes = ip.GetAddressBytes();
            Array.Clear(bytes, 8, 8);
            ip = new IPAddress(bytes);
        }
        return ip?.ToString() ?? "unknown";
    }

    private static async Task RejectAsync(HttpContext context, RateLimitLease lease)
    {
        context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        context.Response.Headers.CacheControl = "no-store";
        var seconds = lease.TryGetMetadata(MetadataName.RetryAfter, out var retry)
            ? Math.Max(1, Math.Ceiling(retry.TotalSeconds)) : 1;
        context.Response.Headers.RetryAfter = seconds.ToString(System.Globalization.CultureInfo.InvariantCulture);
        await context.Response.WriteAsJsonAsync(new { title = "Too many requests. Please try again shortly." }, context.RequestAborted);
    }

    public void Dispose()
    {
        networks.Dispose();
        apiSlots.Dispose();
        credentials.Dispose();
    }
}

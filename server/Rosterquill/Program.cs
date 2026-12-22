using System.Security.Claims;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Http.Timeouts;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.EntityFrameworkCore;
using Rosterquill;

var builder = WebApplication.CreateBuilder(args);
var development = builder.Environment.IsDevelopment();
var captcha = new CaptchaSettings(builder.Configuration, development);
builder.Services.AddSingleton(captcha);
builder.Services.AddHttpClient<BotProtection>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(8);
    client.MaxResponseContentBufferSize = 64 * 1024;
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddSingleton<IngressProtection>();
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 6 * 1024 * 1024;
    options.ValueCountLimit = 16;
    options.MultipartHeadersCountLimit = 12;
    options.MultipartHeadersLengthLimit = 8 * 1024;
});
builder.Services.AddRequestTimeouts(options =>
{
    options.DefaultPolicy = new RequestTimeoutPolicy { Timeout = TimeSpan.FromSeconds(30) };
    options.AddPolicy("document-upload", TimeSpan.FromSeconds(45));
});
if (!development)
{
    builder.Services.AddHttpsRedirection(options => options.HttpsPort = 443);
    builder.Services.AddHsts(options => options.MaxAge = TimeSpan.FromDays(365));
}
var connection = builder.Configuration.GetConnectionString("Rosterquill")
    ?? throw new InvalidOperationException("Configure ConnectionStrings__Rosterquill.");
var sqlite = builder.Configuration["Database:Provider"] == "Sqlite";
if (sqlite && !development) throw new InvalidOperationException("Production requires SQL Server.");
builder.Services.AddDbContext<RosterDb>(options =>
{
    if (sqlite) options.UseSqlite(connection);
    else options.UseSqlServer(connection);
});
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DatabaseConflictHandler>();
builder.Services.AddScoped<DomainService>();
builder.Services.AddScoped<EmailVerification>();
builder.Services.AddScoped<LocalMailDelivery>();
builder.Services.AddHostedService<SessionCleanup>();
builder.Services.AddScoped<IPasswordHasher<Account>, PasswordHasher<Account>>();
var protection = builder.Services.AddDataProtection().SetApplicationName("Rosterquill").PersistKeysToFileSystem(
    new DirectoryInfo(builder.Configuration["Security:KeyDirectory"] ?? Path.Combine(builder.Environment.ContentRootPath, "../../.local/keys")));
var certificatePath = builder.Configuration["Security:KeyCertificatePath"];
if (!string.IsNullOrWhiteSpace(certificatePath))
    protection.ProtectKeysWithCertificate(System.Security.Cryptography.X509Certificates.X509CertificateLoader.LoadPkcs12FromFile(certificatePath, builder.Configuration["Security:KeyCertificatePassword"]));
else if (OperatingSystem.IsWindows()) protection.ProtectKeysWithDpapi();
if (System.Net.IPAddress.TryParse(builder.Configuration["Security:TrustedProxy"], out var proxy))
    builder.Services.Configure<ForwardedHeadersOptions>(options => { options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto; options.KnownProxies.Add(proxy); options.ForwardLimit = 1; });
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.Cookie.Name = development ? "rq.session" : "__Host-rq.session";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = development ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    options.Cookie.Path = "/";
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.SlidingExpiration = false;
    options.Events.OnRedirectToLogin = context => { context.Response.StatusCode = 401; return Task.CompletedTask; };
    options.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = 403; return Task.CompletedTask; };
    options.Events.OnValidatePrincipal = async context =>
    {
        var db = context.HttpContext.RequestServices.GetRequiredService<RosterDb>();
        if (!await AuthEndpoints.IsCurrentSessionAsync(context.Principal, db, context.HttpContext.RequestAborted))
            context.RejectPrincipal();
    };
});
builder.Services.AddAuthorization();
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-Token";
    options.Cookie.Name = development ? "rq.csrf" : "__Host-rq.csrf";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = development ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    options.Cookie.Path = "/";
});
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = 429;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
    {
        if (!context.Request.Path.StartsWithSegments("/api")) return RateLimitPartition.GetNoLimiter("public");
        var identity = context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? IngressProtection.NetworkKey(context);
        return RateLimitPartition.GetTokenBucketLimiter(identity, _ => new TokenBucketRateLimiterOptions
        { TokenLimit = 120, TokensPerPeriod = 60, ReplenishmentPeriod = TimeSpan.FromMinutes(1), AutoReplenishment = true, QueueLimit = 0 });
    });
    var loginLimit = development ? Math.Clamp(builder.Configuration.GetValue("Security:LoginPermitLimit", 8), 8, 100) : 8;
    options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
        IngressProtection.NetworkKey(context), _ => new FixedWindowRateLimiterOptions { PermitLimit = loginLimit, Window = TimeSpan.FromMinutes(2), QueueLimit = 0 }));
    options.AddPolicy("verify", context => RateLimitPartition.GetFixedWindowLimiter(
        IngressProtection.NetworkKey(context), _ => new FixedWindowRateLimiterOptions { PermitLimit = development ? 60 : 15, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    options.AddPolicy("password", context => RateLimitPartition.GetFixedWindowLimiter(
        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? IngressProtection.NetworkKey(context),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(5), QueueLimit = 0 }));
    options.AddPolicy("email-code", context => RateLimitPartition.GetFixedWindowLimiter(
        IngressProtection.NetworkKey(context), _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(2), QueueLimit = 0 }));
    options.AddPolicy("email-resend", context => RateLimitPartition.GetFixedWindowLimiter(
        IngressProtection.NetworkKey(context), _ => new FixedWindowRateLimiterOptions { PermitLimit = 15, Window = TimeSpan.FromMinutes(5), QueueLimit = 0 }));
    options.AddPolicy("upload", _ => RateLimitPartition.GetConcurrencyLimiter("document-validation", _ => new ConcurrencyLimiterOptions { PermitLimit = 2, QueueLimit = 0 }));
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.Headers.RetryAfter = (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry)
            ? Math.Max(1, Math.Ceiling(retry.TotalSeconds)) : 1).ToString(System.Globalization.CultureInfo.InvariantCulture);
        await context.HttpContext.Response.WriteAsJsonAsync(new { title = "Too many requests. Please try again shortly." }, token);
    };
});
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 6 * 1024 * 1024;
    options.Limits.MaxConcurrentConnections = 256;
    options.Limits.MaxRequestHeadersTotalSize = 16 * 1024;
    options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(10);
    options.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(30);
    options.Limits.MinRequestBodyDataRate = new MinDataRate(240, TimeSpan.FromSeconds(5));
    options.Limits.MinResponseDataRate = new MinDataRate(240, TimeSpan.FromSeconds(5));
});

var app = builder.Build();
if (proxy is not null) app.UseForwardedHeaders();
app.UseExceptionHandler();
if (!development) { app.UseHsts(); app.UseHttpsRedirection(); }
app.Use(async (context, next) =>
{
    var nonce = Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(24));
    context.Items["nonce"] = nonce;
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;
        var challengePage = captcha.Enabled && (context.Request.Path.StartsWithSegments("/workspace") ||
            string.Equals(context.Request.Path.Value?.TrimEnd('/'), "/verify", StringComparison.OrdinalIgnoreCase));
        var captchaScripts = challengePage ? " https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/" : "";
        var captchaConnect = challengePage ? " https://www.google.com/recaptcha/" : "";
        var captchaImages = challengePage ? " https://www.gstatic.com/recaptcha/" : "";
        var captchaFrames = challengePage ? "frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/;" : "frame-src 'none';";
        headers.ContentSecurityPolicy = $"default-src 'none'; script-src 'self' 'nonce-{nonce}'{captchaScripts}; style-src 'self' 'nonce-{nonce}'; style-src-attr 'none'; img-src 'self' data:{captchaImages}; font-src 'self'; connect-src 'self'{captchaConnect}; {captchaFrames} base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; manifest-src 'self'";
        headers.XContentTypeOptions = "nosniff";
        headers.XFrameOptions = "DENY";
        headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()";
        if (context.Request.Path.StartsWithSegments("/api")) headers.CacheControl = "no-store";
        if (context.Request.Path.StartsWithSegments("/api") || context.Request.Path.StartsWithSegments("/workspace")) headers["X-Robots-Tag"] = "noindex, nofollow";
        return Task.CompletedTask;
    });
    await next();
});
app.Use((context, next) => context.RequestServices.GetRequiredService<IngressProtection>().InvokeAsync(context, next));
// Public resources and the workspace's immutable scripts/styles can be compressed. Sensitive API responses and workspace HTML remain uncompressed.
app.UseWhen(context =>
{
    var path = context.Request.Path;
    var value = path.Value ?? "";
    return !path.StartsWithSegments("/api") && (!path.StartsWithSegments("/workspace") ||
        value.EndsWith(".js", StringComparison.OrdinalIgnoreCase) || value.EndsWith(".css", StringComparison.OrdinalIgnoreCase));
}, branch => branch.UseResponseCompression());
app.UseWhen(context => !context.Request.Path.StartsWithSegments("/public-pages") && !context.Request.Path.Value!.EndsWith(".html", StringComparison.OrdinalIgnoreCase), branch => branch.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context =>
    {
        var name = context.File.Name;
        context.Context.Response.Headers.CacheControl = name is "theme.js" or "bot-protection.js" or "verify.js"
            ? "public, no-cache, must-revalidate"
            : System.Text.RegularExpressions.Regex.IsMatch(name, @"-[A-Z0-9]{8,}\.")
            ? "public, max-age=31536000, immutable" : "public, max-age=300, must-revalidate";
    }
}));
app.UseRouting();
app.UseWhen(context => context.Request.Path.StartsWithSegments("/api"), branch => branch.UseRequestTimeouts());
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api") && !HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method) && !HttpMethods.IsOptions(context.Request.Method))
    {
        if (!IngressProtection.HasTrustedOrigin(context.Request))
        {
            context.Response.StatusCode = 403;
            await context.Response.WriteAsJsonAsync(new { title = "The request origin is not authorized." }, context.RequestAborted);
            return;
        }
        try { await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context); }
        catch (AntiforgeryValidationException)
        {
            context.Response.StatusCode = 400;
            await context.Response.WriteAsJsonAsync(new { title = "Your session security token expired. Refresh and try again." });
            return;
        }
    }
    await next();
});

AuthEndpoints.Map(app);
DataEndpoints.Map(app);
WorkflowEndpoints.Map(app);
PublicPages.Map(app);

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<RosterDb>();
    if (builder.Configuration.GetValue<bool>("Database:Migrate"))
    {
        if (sqlite)
        {
            await db.Database.EnsureCreatedAsync();
            await SqliteSchemaUpgrade.EnsureEmailVerificationAsync(db);
        }
        else await db.Database.MigrateAsync();
    }
    if (development && builder.Configuration.GetValue<bool>("Demo:Enabled"))
        await DemoData.SeedAsync(db, scope.ServiceProvider.GetRequiredService<IPasswordHasher<Account>>(), builder.Configuration);
    else await DemoData.BootstrapAdminAsync(db, scope.ServiceProvider.GetRequiredService<IPasswordHasher<Account>>(), builder.Configuration);
}
await app.RunAsync();

public partial class Program;

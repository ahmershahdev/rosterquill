using System.Text.Encodings.Web;
using System.Text.Json;
using System.Xml.Linq;
using System.Security.Cryptography;

namespace Rosterquill;

public static class PublicPages
{
    private sealed record PublicPage(string Path, string Template, string Name, string Title, string Description, bool IsModule = false);

    private static readonly PublicPage[] Pages =
    [
        new("/", "home", "Home", "Rosterquill — A clearer way to run your institute", "Manage admissions, academic records, attendance, assessments and fees in one considered institute workspace."),
        new("/platform", "platform", "Platform", "Institute management platform | Rosterquill", "Explore the connected institute workspace, its academic and administrative workflows, and the six account roles."),
        new("/admissions", "admissions", "Admissions", "Admissions and student records | Rosterquill", "Review applications, admit students to batches, maintain student profiles and securely manage academic documents.", true),
        new("/academics", "academics", "Academics", "Academic planning and enrollment | Rosterquill", "Organize departments, programs, courses, prerequisites, class schedules, faculty assignments and enrollments.", true),
        new("/attendance", "attendance", "Attendance", "Student attendance management | Rosterquill", "Record attendance by enrollment and date, review participation trends and manage authorized attendance corrections.", true),
        new("/assessments", "assessments", "Assessments", "Assessments, results and transcripts | Rosterquill", "Plan assessments, moderate grade submissions, publish results and generate verifiable academic transcripts.", true),
        new("/finance", "finance", "Finance", "Institute fee and invoice management | Rosterquill", "Define fee structures, issue invoices, record sandbox receipts and maintain accurate balances and refund records.", true),
        new("/student-services", "student-services", "Student services", "Student portal and support | Rosterquill", "Give learners access to their academic records, fees, institute notices and support requests.", true),
        new("/security", "security", "Security", "Security and data integrity | Rosterquill", "Understand the role permissions, session safeguards, document checks and transactional integrity built into Rosterquill."),
        new("/help", "help", "Help", "Help and workspace guide | Rosterquill", "Find guidance on signing in, using your role-based workspace, student requests, fee records and transcript verification."),
        new("/verify", "verify", "Verify transcript", "Verify a transcript | Rosterquill", "Verify a published Rosterquill transcript and check whether its results are current."),
        new("/privacy", "privacy", "Privacy", "Privacy | Rosterquill", "Learn how Rosterquill handles institute data, access permissions, and transcript verification.")
    ];
    private static readonly PublicPage NotFound = new("/", "not-found", "Page not found", "Page not found | Rosterquill", "The requested page could not be found.");

    public static void Map(WebApplication app)
    {
        var origin = app.Configuration["Site:Origin"]?.TrimEnd('/') ?? "https://rosterquill.ahmershah.dev";
        if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || uri.PathAndQuery != "/" || !string.IsNullOrEmpty(uri.Fragment) || !string.IsNullOrEmpty(uri.UserInfo))
            throw new InvalidOperationException("Site:Origin must be an HTTPS origin without a path.");
        var root = app.Environment.WebRootPath;
        var cssVersion = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(Path.Combine(root, "assets", "public.css"))))[..12];
        string[] readMethods = ["GET", "HEAD"];
        foreach (var page in Pages)
            app.MapMethods(page.Path, readMethods, (Delegate)((HttpContext context) => Page(context, root, origin, cssVersion, page)));
        var robots = File.ReadAllText(Path.Combine(root, "public-pages", "robots.txt")).Replace("https://rosterquill.ahmershah.dev", origin, StringComparison.Ordinal);
        XNamespace sitemapNamespace = "http://www.sitemaps.org/schemas/sitemap/0.9";
        var sitemap = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + new XElement(sitemapNamespace + "urlset",
            Pages.Select(page => new XElement(sitemapNamespace + "url", new XElement(sitemapNamespace + "loc", origin + page.Path))));
        app.MapMethods("/robots.txt", readMethods, () => Results.Text(robots, "text/plain"));
        app.MapMethods("/sitemap.xml", readMethods, () => Results.Text(sitemap, "application/xml"));
        app.MapGet("/workspace", () => Results.Redirect("/workspace/"));
        app.MapGet("/workspace/{**route}", (Delegate)(async Task<IResult> (HttpContext context) =>
        {
            var route = context.Request.RouteValues["route"]?.ToString() ?? "";
            var valid = new HashSet<string>(StringComparer.Ordinal) { "", "sign-in", "overview", "departments", "programs", "batches", "applicants", "students", "courses", "enrollments", "timetable", "attendance", "assessments", "grades", "fee-structures", "invoices", "receipts", "requests", "notices", "documents", "accounts", "audit", "transcripts", "settings" };
            if (!valid.Contains(route.TrimEnd('/'))) return await Page(context, root, origin, cssVersion, NotFound, 404);
            context.Response.Headers.CacheControl = "no-store";
            context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
            var path = Path.Combine(root, "workspace", "index.html");
            if (!File.Exists(path)) return Results.Problem("Build the Angular workspace before starting the web server.", statusCode: 503);
            var shell = await File.ReadAllTextAsync(path, context.RequestAborted);
            return Results.Content(shell.Replace("__ROSTERQUILL_NONCE__", (string)context.Items["nonce"]!), "text/html; charset=utf-8");
        }));
        app.MapFallback((Delegate)((HttpContext context) => context.Request.Path.StartsWithSegments("/api") ? Task.FromResult<IResult>(Results.NotFound()) : Page(context, root, origin, cssVersion, NotFound, 404)));
    }

    private static async Task<IResult> Page(HttpContext context, string root, string origin, string cssVersion, PublicPage page, int status = 200)
    {
        var encode = HtmlEncoder.Default;
        var template = await File.ReadAllTextAsync(Path.Combine(root, "public-pages", "layout.html"), context.RequestAborted);
        var body = await File.ReadAllTextAsync(Path.Combine(root, "public-pages", page.Template + ".html"), context.RequestAborted);
        var breadcrumbs = new List<(string Name, string Path)> { ("Home", "/") };
        if (page.IsModule) breadcrumbs.Add(("Platform", "/platform"));
        if (page.Template != "home") breadcrumbs.Add((page.Name, page.Path));

        var schema = new Dictionary<string, object>
        {
            ["@type"] = "WebPage", ["name"] = page.Title, ["url"] = origin + page.Path, ["description"] = page.Description,
            ["isPartOf"] = new Dictionary<string, object> { ["@type"] = "WebSite", ["name"] = "Rosterquill", ["url"] = origin + "/" }
        };
        var graph = new List<Dictionary<string, object>> { schema };
        if (page.Template == "home") graph.Add(new Dictionary<string, object>
        {
            ["@type"] = "WebApplication", ["name"] = "Rosterquill", ["url"] = origin + "/", ["description"] = page.Description,
            ["applicationCategory"] = "EducationalApplication", ["operatingSystem"] = "Web browser", ["image"] = origin + "/assets/campus-solo.webp"
        });
        else graph.Add(new Dictionary<string, object>
        {
            ["@type"] = "BreadcrumbList", ["itemListElement"] = breadcrumbs.Select((crumb, index) => new Dictionary<string, object>
            {
                ["@type"] = "ListItem", ["position"] = index + 1, ["name"] = crumb.Name, ["item"] = origin + crumb.Path
            })
        });
        var breadcrumbHtml = "<nav class=\"breadcrumbs\" aria-label=\"Breadcrumb\">" + string.Join("<span aria-hidden=\"true\">/</span>",
            breadcrumbs.Select((crumb, index) => index == breadcrumbs.Count - 1
                ? $"<span aria-current=\"page\">{encode.Encode(crumb.Name)}</span>"
                : $"<a href=\"{encode.Encode(crumb.Path)}\">{encode.Encode(crumb.Name)}</a>")) + "</nav>";
        var structuredData = status == 404 ? "" : JsonSerializer.Serialize(new Dictionary<string, object> { ["@context"] = "https://schema.org", ["@graph"] = graph });
        var nonce = encode.Encode((string)context.Items["nonce"]!);
        context.Response.Headers.CacheControl = "no-cache, must-revalidate";
        var html = template.Replace("{{TITLE}}", encode.Encode(page.Title)).Replace("{{DESCRIPTION}}", encode.Encode(page.Description))
            .Replace("{{CANONICAL}}", encode.Encode(origin + page.Path)).Replace("{{ORIGIN}}", encode.Encode(origin))
            .Replace("{{STYLE_VERSION}}", cssVersion)
            .Replace("{{ROBOTS}}", status == 404 ? "noindex, nofollow" : "index, follow")
            .Replace("{{SCHEMA}}", status == 404 ? "" : $"<script type=\"application/ld+json\" nonce=\"{nonce}\">{structuredData}</script>")
            .Replace("{{BODY}}", body.Replace("{{BREADCRUMBS}}", breadcrumbHtml))
            .Replace("{{NAV_PLATFORM}}", page.Path == "/platform" ? "aria-current=\"page\"" : page.IsModule ? "class=\"active-section\"" : "")
            .Replace("{{NAV_SECURITY}}", page.Path == "/security" ? "aria-current=\"page\"" : "")
            .Replace("{{NAV_HELP}}", page.Path == "/help" ? "aria-current=\"page\"" : "")
            .Replace("{{NAV_VERIFY}}", page.Path == "/verify" ? "aria-current=\"page\"" : "");
        return Results.Content(html, "text/html; charset=utf-8", statusCode: status);
    }
}

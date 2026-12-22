using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public static class DataEndpoints
{
    private const string Admin = Roles.Administrator;
    private const string Admissions = Roles.Admissions;
    private const string Faculty = Roles.Faculty;
    private const string Student = Roles.Student;
    private const string Finance = Roles.Finance;
    private const string Auditor = Roles.Auditor;

    public static void Map(WebApplication app)
    {
        MapRecord<Department>(app, "departments", Roles.All, [Admin]);
        MapRecord<ProgramRecord>(app, "programs", Roles.All, [Admin]);
        MapRecord<Batch>(app, "batches", Roles.All, [Admin, Admissions]);
        MapRecord<Applicant>(app, "applicants", [Admin, Admissions, Auditor], [Admin, Admissions]);
        MapRecord<StudentRecord>(app, "students", Roles.All, [Admin, Admissions], [Admin, Admissions]);
        MapRecord<Course>(app, "courses", Roles.All, [Admin]);
        MapRecord<Enrollment>(app, "enrollments", [Admin, Admissions, Faculty, Student, Auditor], [Admin, Admissions]);
        MapRecord<Timetable>(app, "timetable", [Admin, Admissions, Faculty, Student, Auditor], [Admin]);
        MapRecord<Attendance>(app, "attendance", [Admin, Admissions, Faculty, Student, Auditor], [Admin, Faculty], [Admin]);
        MapRecord<Assessment>(app, "assessments", [Admin, Faculty, Student, Auditor], [Admin, Faculty], [Admin]);
        MapRecord<Grade>(app, "grades", [Admin, Faculty, Student, Auditor], [Admin, Faculty], [Admin]);
        MapRecord<FeeStructure>(app, "fee-structures", [Admin, Finance, Auditor], [Admin, Finance]);
        MapRecord<Invoice>(app, "invoices", [Admin, Finance, Student, Auditor], [Admin, Finance], []);
        MapRecord<Receipt>(app, "receipts", [Admin, Finance, Student, Auditor], [], []);
        MapRecord<StudentRequest>(app, "requests", [Admin, Admissions, Student, Auditor], [Admin, Admissions, Student], []);
        MapRecord<Notice>(app, "notices", Roles.All, [Admin, Admissions]);
        MapRecord<AuditEvent>(app, "audit", [Admin, Auditor], [], []);
        MapRecord<StudentDocument>(app, "documents", [Admin, Admissions, Student, Auditor], [], [Admin, Admissions]);

        app.MapGet("/api/lookups", async (ClaimsPrincipal user, DomainService service, RosterDb db, CancellationToken ct) =>
        {
            var role = AuthEndpoints.Role(user);
            var students = await service.Scope<StudentRecord>(user).AsNoTracking().OrderBy(s => s.Name).Select(s => new Lookup(s.Id, s.Name + " · " + s.StudentNumber)).Take(1000).ToListAsync(ct);
            var courses = await service.Scope<Course>(user).AsNoTracking().OrderBy(c => c.Code).Select(c => new Lookup(c.Id, c.Code + " · " + c.Name)).Take(1000).ToListAsync(ct);
            var enrollments = role == Finance ? [] : await (from e in service.Scope<Enrollment>(user).AsNoTracking() join s in db.Students on e.StudentId equals s.Id join c in db.Courses on e.CourseId equals c.Id orderby s.Name select new Lookup(e.Id, s.Name + " · " + c.Code)).Take(1000).ToListAsync(ct);
            var assessments = role is Finance or Admissions ? [] : await service.Scope<Assessment>(user).AsNoTracking().OrderBy(a => a.Name).Select(a => new Lookup(a.Id, a.Name)).Take(1000).ToListAsync(ct);
            var invoices = role is Admin or Finance or Student or Auditor ? await (from i in service.Scope<Invoice>(user).AsNoTracking() join s in db.Students on i.StudentId equals s.Id orderby i.DueOn select new Lookup(i.Id, s.Name + " · " + i.Description)).Take(1000).ToListAsync(ct) : [];
            return Results.Ok(new Dictionary<string, object>
            {
                ["students"] = students, ["courses"] = courses, ["enrollments"] = enrollments,
                ["assessments"] = assessments, ["invoices"] = invoices,
                ["departments"] = await db.Departments.OrderBy(d => d.Name).Select(d => new Lookup(d.Id, d.Name)).Take(1000).ToListAsync(ct),
                ["programs"] = await db.Programs.OrderBy(p => p.Name).Select(p => new Lookup(p.Id, p.Name)).Take(1000).ToListAsync(ct),
                ["batches"] = await db.Batches.OrderBy(b => b.Name).Select(b => new Lookup(b.Id, b.Name)).Take(1000).ToListAsync(ct),
                ["faculty"] = role is Admin or Admissions or Auditor ? await db.Accounts.Where(a => a.Role == Faculty && a.Active).OrderBy(a => a.Name).Select(a => new Lookup(a.Id, a.Name)).Take(1000).ToListAsync(ct) : [],
                ["fee-structures"] = role is Admin or Finance or Auditor ? await db.FeeStructures.OrderBy(f => f.Name).Select(f => new Lookup(f.Id, f.Name)).Take(1000).ToListAsync(ct) : []
            });
        }).RequireAuthorization();

        app.MapGet("/api/dashboard", async (ClaimsPrincipal user, DomainService service, RosterDb db, CancellationToken ct) =>
        {
            var role = AuthEndpoints.Role(user);
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var cards = new List<Metric>();
            if (role is Admin or Admissions or Auditor)
            {
                cards.Add(new("Active students", await db.Students.CountAsync(s => s.Status == "Active", ct), "students", "users"));
                cards.Add(new("Applications to review", await db.Applicants.CountAsync(a => a.Status == "Pending" || a.Status == "Review", ct), "applicants", "inbox"));
            }
            if (role is Admin or Finance or Auditor or Student)
            {
                var invoiceTotals = await service.Scope<Invoice>(user).AsNoTracking()
                    .GroupBy(_ => 1).Select(group => new { Amount = group.Sum(i => i.Amount), Paid = group.Sum(i => i.Paid) })
                    .SingleOrDefaultAsync(ct);
                cards.Add(new("Outstanding fees", (invoiceTotals?.Amount ?? 0) - (invoiceTotals?.Paid ?? 0), "invoices", "wallet", true));
                if (role == Finance) cards.Add(new("Fees collected", invoiceTotals?.Paid ?? 0, "receipts", "check", true));
            }
            if (role is not Finance)
            {
                cards.Add(new("Courses", await service.Scope<Course>(user).CountAsync(ct), "courses", "book"));
                var attendance = await service.Scope<Attendance>(user).AsNoTracking()
                    .GroupBy(_ => 1).Select(group => new { Total = group.Count(), Present = group.Count(a => a.Status == "Present" || a.Status == "Late") })
                    .SingleOrDefaultAsync(ct);
                var percent = attendance is null || attendance.Total == 0 ? 0 : Math.Round(attendance.Present * 100m / attendance.Total);
                cards.Add(new("Attendance rate", percent, "attendance", "calendar", Suffix: "%"));
            }
            if (role is Faculty or Student)
                cards.Add(new("Assessments", await service.Scope<Assessment>(user).CountAsync(a => a.Day >= today, ct), "assessments", "clipboard"));
            if (role == Finance) cards.Add(new("Unpaid invoices", await db.Invoices.CountAsync(i => i.Status != "Paid", ct), "invoices", "receipt"));

            var sessions = role == Finance ? [] : await (from t in service.Scope<Timetable>(user).AsNoTracking() join c in db.Courses on t.CourseId equals c.Id where t.Day >= today orderby t.Day, t.StartsAt select new SessionSummary(c.Name, t.Room, t.Day, t.StartsAt, t.EndsAt)).Take(5).ToListAsync(ct);
            var notices = await service.Scope<Notice>(user).AsNoTracking().Where(n => n.ExpiresOn >= today).OrderByDescending(n => n.CreatedAt).Take(4).ToListAsync(ct);
            var trend = new List<AttendanceSummary>();
            if (role != Finance)
            {
                var start = today.AddDays(-6);
                var recent = await service.Scope<Attendance>(user).Where(a => a.Day >= start && a.Day <= today)
                    .GroupBy(a => a.Day).Select(group => new { Day = group.Key, Total = group.Count(), Present = group.Count(a => a.Status == "Present" || a.Status == "Late") })
                    .ToDictionaryAsync(a => a.Day, ct);
                for (var day = start; day <= today; day = day.AddDays(1))
                {
                    recent.TryGetValue(day, out var summary);
                    trend.Add(new(day, summary?.Present ?? 0, summary?.Total ?? 0));
                }
            }
            return Results.Ok(new { cards, sessions, notices, trend });
        }).RequireAuthorization();
    }

    private static void MapRecord<T>(WebApplication app, string resource, string[] readers, string[] writers, string[]? deleters = null) where T : Record
    {
        var group = app.MapGroup("/api/" + resource).RequireAuthorization();
        group.MapGet("/", (ClaimsPrincipal user, DomainService service, int? offset, int? limit, CancellationToken ct) => service.List<T>(user, offset, limit, ct))
            .RequireAuthorization(p => p.RequireRole(readers));
        if (writers.Length > 0)
        {
            Func<T, ClaimsPrincipal, DomainService, CancellationToken, Task<IResult>> create = ([FromBody] T input, ClaimsPrincipal user, DomainService service, CancellationToken ct) => service.Save(null, input, user, resource, ct);
            Func<Guid, T, ClaimsPrincipal, DomainService, CancellationToken, Task<IResult>> update = (Guid id, [FromBody] T input, ClaimsPrincipal user, DomainService service, CancellationToken ct) => service.Save(id, input, user, resource, ct);
            group.MapPost("/", create)
                .RequireAuthorization(p => p.RequireRole(writers));
            group.MapPut("/{id:guid}", update)
                .RequireAuthorization(p => p.RequireRole(writers));
        }
        var allowedDeleters = deleters ?? writers;
        if (allowedDeleters.Length > 0)
            group.MapDelete("/{id:guid}", (Guid id, Guid version, ClaimsPrincipal user, DomainService service, CancellationToken ct) => service.Delete<T>(id, version, user, resource, ct))
                .RequireAuthorization(p => p.RequireRole(allowedDeleters));
    }

    private sealed record Lookup(Guid Id, string Label);
    private sealed record Metric(string Label, decimal Value, string Resource, string Icon, bool Currency = false, string Suffix = "");
    private sealed record SessionSummary(string Name, string Room, DateOnly Day, TimeOnly StartsAt, TimeOnly EndsAt);
    private sealed record AttendanceSummary(DateOnly Day, int Present, int Total);
}

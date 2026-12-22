using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public sealed class DomainService(RosterDb db)
{
    public static void Audit(RosterDb db, ClaimsPrincipal actor, string action, string resource, Guid resourceId)
    {
        var entry = new AuditEvent { ActorId = AuthEndpoints.UserId(actor), Actor = actor.Identity?.Name ?? "Account", Action = action, Resource = resource, ResourceId = resourceId };
        Stamp(entry, true);
        db.Audit.Add(entry);
    }

    public static void Stamp(Record record, bool create)
    {
        if (create) { record.Id = Guid.NewGuid(); record.CreatedAt = DateTime.UtcNow; }
        record.Version = Guid.NewGuid(); record.UpdatedAt = DateTime.UtcNow;
    }

    public IQueryable<T> Scope<T>(ClaimsPrincipal user) where T : Record
    {
        var role = AuthEndpoints.Role(user);
        var student = AuthEndpoints.StudentId(user);
        var actor = AuthEndpoints.UserId(user);
        var courseIds = role == Roles.Faculty ? db.Courses.Where(c => c.FacultyId == actor).Select(c => c.Id)
            : db.Enrollments.Where(e => e.StudentId == student).Select(e => e.CourseId);
        var enrollmentIds = db.Enrollments.Where(e => role == Roles.Faculty ? courseIds.Contains(e.CourseId) : e.StudentId == student).Select(e => e.Id);
        var studentIds = db.Enrollments.Where(e => courseIds.Contains(e.CourseId)).Select(e => e.StudentId);
        var invoiceIds = db.Invoices.Where(i => i.StudentId == student).Select(i => i.Id);
        if (typeof(T) == typeof(Notice))
        {
            var notices = role is Roles.Administrator or Roles.Auditor ? db.Notices : db.Notices.Where(n => n.ExpiresOn >= DateOnly.FromDateTime(DateTime.UtcNow) && (n.Audience == "Everyone" || n.Audience == role));
            return (IQueryable<T>)notices;
        }
        if (role != Roles.Student && role != Roles.Faculty) return db.Set<T>();
        IQueryable records = typeof(T) == typeof(StudentRecord) ? db.Students.Where(s => role == Roles.Student ? s.Id == student : studentIds.Contains(s.Id))
            : typeof(T) == typeof(Course) ? db.Courses.Where(c => courseIds.Contains(c.Id))
            : typeof(T) == typeof(Enrollment) ? db.Enrollments.Where(e => enrollmentIds.Contains(e.Id))
            : typeof(T) == typeof(Timetable) ? db.Timetables.Where(t => courseIds.Contains(t.CourseId))
            : typeof(T) == typeof(Attendance) ? db.Attendances.Where(a => enrollmentIds.Contains(a.EnrollmentId))
            : typeof(T) == typeof(Assessment) ? db.Assessments.Where(a => courseIds.Contains(a.CourseId))
            : typeof(T) == typeof(Grade) ? db.Grades.Where(g => enrollmentIds.Contains(g.EnrollmentId) && (role == Roles.Faculty || g.Status == "Published"))
            : typeof(T) == typeof(Invoice) ? db.Invoices.Where(i => i.StudentId == student)
            : typeof(T) == typeof(Receipt) ? db.Receipts.Where(r => invoiceIds.Contains(r.InvoiceId))
            : typeof(T) == typeof(StudentRequest) ? db.Requests.Where(r => r.StudentId == student)
            : typeof(T) == typeof(StudentDocument) ? db.Documents.Where(d => d.StudentId == student)
            : db.Set<T>();
        return (IQueryable<T>)records;
    }

    public async Task<IResult> List<T>(ClaimsPrincipal user, int? offset, int? limit, CancellationToken ct) where T : Record
    {
        if (typeof(T) == typeof(StudentDocument))
        {
            var documents = await Scope<StudentDocument>(user).AsNoTracking().OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id)
                .Skip(Math.Clamp(offset ?? 0, 0, 100000)).Take(Math.Clamp(limit ?? 200, 1, 500))
                .Select(d => new { d.Id, d.Version, d.StudentId, d.Name, d.Length, d.CreatedAt, d.UpdatedAt }).ToListAsync(ct);
            return Results.Ok(documents);
        }
        var rows = await Scope<T>(user).AsNoTracking().OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id)
            .Skip(Math.Clamp(offset ?? 0, 0, 100000)).Take(Math.Clamp(limit ?? 200, 1, 500)).ToListAsync(ct);
        if (typeof(T) == typeof(StudentRecord) && AuthEndpoints.Role(user) == Roles.Faculty)
        {
            return Results.Ok(rows.Cast<StudentRecord>().Select(s => new { s.Id, s.Version, s.StudentNumber, s.Name, s.BatchId, s.Status, s.AdmittedOn }));
        }
        return Results.Ok(rows);
    }

    public async Task<IResult> Save<T>(Guid? id, T input, ClaimsPrincipal user, string resource, CancellationToken ct) where T : Record
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
        var current = id.HasValue ? await Scope<T>(user).SingleOrDefaultAsync(x => x.Id == id, ct) : null;
        if (id.HasValue && current is null) return Results.NotFound();
        if (current is not null && current.Version != input.Version) return Conflict();
        Normalize(input);
        var errors = new List<ValidationResult>();
        if (!Validator.TryValidateObject(input, new ValidationContext(input), errors, true))
            return Results.BadRequest(new { title = errors[0].ErrorMessage });
        var invalid = await Validate(input, current, user, ct);
        if (invalid is not null) return Results.BadRequest(new { title = invalid });
        if (current is null)
        {
            Stamp(input, true);
            db.Set<T>().Add(input);
            current = input;
        }
        else
        {
            input.Id = current.Id; input.CreatedAt = current.CreatedAt;
            Stamp(input, false);
            db.Entry(current).CurrentValues.SetValues(input);
        }
        Audit(db, user, id.HasValue ? "Updated" : "Created", resource, current.Id);
        try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
        catch (DbUpdateException) { return Conflict(); }
        return Results.Ok(current);
    }

    public async Task<IResult> Delete<T>(Guid id, Guid version, ClaimsPrincipal user, string resource, CancellationToken ct) where T : Record
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
        var record = await Scope<T>(user).SingleOrDefaultAsync(x => x.Id == id, ct);
        if (record is null) return Results.NotFound();
        if (record.Version != version) return Conflict();
        if (record is Grade { Status: "Published" } or Applicant { StudentId: not null } or Invoice { Paid: > 0 })
            return Results.BadRequest(new { title = "This record has a completed workflow and cannot be removed." });
        db.Remove(record);
        Audit(db, user, "Removed", resource, id);
        try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
        catch (DbUpdateException) { return Conflict(); }
        return Results.NoContent();
    }

    private static IResult Conflict() => Results.Conflict(new { title = "The record changed, has related records, or duplicates an existing value. Refresh and try again." });

    private static void Normalize(Record input)
    {
        foreach (var property in input.GetType().GetProperties().Where(p => p.PropertyType == typeof(string) && p.CanWrite))
            property.SetValue(input, (property.GetValue(input) as string ?? "").Trim());
        switch (input)
        {
            case Department d: d.Code = d.Code.ToUpperInvariant(); break;
            case ProgramRecord p: p.Code = p.Code.ToUpperInvariant(); break;
            case Course c: c.Code = c.Code.ToUpperInvariant(); break;
            case StudentRecord s: s.StudentNumber = s.StudentNumber.ToUpperInvariant(); s.Email = s.Email.ToLowerInvariant(); break;
            case Applicant a: a.Email = a.Email.ToLowerInvariant(); break;
            case Timetable t: t.Room = t.Room.ToUpperInvariant(); break;
        }
    }

    private async Task<string?> Validate(Record item, Record? previous, ClaimsPrincipal user, CancellationToken ct)
    {
        var role = AuthEndpoints.Role(user);
        var facultyId = AuthEndpoints.UserId(user);
        switch (item)
        {
            case Department: return null;
            case ProgramRecord p:
                if (!await db.Departments.AnyAsync(d => d.Id == p.DepartmentId, ct)) return "Select an existing department.";
                break;
            case Batch b:
                if (b.StartsOn == default || b.EndsOn <= b.StartsOn || !await db.Programs.AnyAsync(p => p.Id == b.ProgramId, ct)) return "Select a program and a valid date range.";
                if (previous is Batch oldBatch && oldBatch.ProgramId != b.ProgramId && await db.Students.AnyAsync(s => s.BatchId == oldBatch.Id, ct)) return "A batch with admitted students cannot change programs.";
                break;
            case Applicant a:
                if (previous is Applicant { StudentId: not null }) return "This applicant has already been admitted.";
                if (a.StudentId is not null || !new[] { "Pending", "Review", "Accepted", "Rejected" }.Contains(a.Status) || !await db.Programs.AnyAsync(p => p.Id == a.ProgramId, ct)) return "Select a program and valid application status.";
                break;
            case StudentRecord s:
                if (s.AdmittedOn == default || !new[] { "Active", "On leave", "Graduated", "Withdrawn" }.Contains(s.Status) || !await db.Batches.AnyAsync(b => b.Id == s.BatchId, ct)) return "Select a batch, admission date and valid status.";
                if (previous is StudentRecord oldStudent && oldStudent.BatchId != s.BatchId && await db.Enrollments.AnyAsync(e => e.StudentId == oldStudent.Id, ct)) return "A student with course enrollments cannot change batches.";
                break;
            case Course c:
                if (!await db.Programs.AnyAsync(p => p.Id == c.ProgramId, ct)) return "Select a program.";
                if (c.FacultyId.HasValue && !await db.Accounts.AnyAsync(a => a.Id == c.FacultyId && a.Role == Roles.Faculty && a.Active, ct)) return "Choose an active faculty account.";
                if (c.PrerequisiteId.HasValue)
                {
                    var visited = new HashSet<Guid> { previous?.Id ?? Guid.Empty };
                    var next = c.PrerequisiteId;
                    while (next is Guid prerequisiteId)
                    {
                        if (!visited.Add(prerequisiteId)) return "Course prerequisites cannot form a cycle.";
                        var prerequisite = await db.Courses.FindAsync([prerequisiteId], ct);
                        if (prerequisite is null || prerequisite.ProgramId != c.ProgramId) return "Choose a prerequisite from the same program.";
                        next = prerequisite.PrerequisiteId;
                    }
                }
                if (previous is Course oldCourse)
                {
                    if (await db.Enrollments.CountAsync(e => e.CourseId == oldCourse.Id && e.Status == "Enrolled", ct) > c.Capacity) return "Capacity cannot be lower than current enrollment.";
                    if (oldCourse.ProgramId != c.ProgramId && await db.Enrollments.AnyAsync(e => e.CourseId == oldCourse.Id, ct)) return "A course with enrollments cannot change programs.";
                    if (oldCourse.FacultyId != c.FacultyId && await db.Timetables.AnyAsync(t => t.CourseId == oldCourse.Id, ct)) return "Remove or reschedule timetable sessions before changing faculty.";
                }
                break;
            case Enrollment e:
                var course = await db.Courses.FindAsync([e.CourseId], ct);
                var studentProgram = await (from s in db.Students join b in db.Batches on s.BatchId equals b.Id where s.Id == e.StudentId && s.Status == "Active" select (Guid?)b.ProgramId).SingleOrDefaultAsync(ct);
                if (course is null || course.ProgramId != studentProgram || !new[] { "Enrolled", "Completed", "Withdrawn" }.Contains(e.Status)) return "Choose an active student and a course in their program.";
                if (previous is Enrollment oldEnrollment && (oldEnrollment.CourseId != e.CourseId || oldEnrollment.StudentId != e.StudentId)) return "Enrollment student and course cannot be changed.";
                if (e.Status == "Enrolled" && await db.Enrollments.CountAsync(x => x.CourseId == e.CourseId && x.Status == "Enrolled" && x.Id != (previous == null ? Guid.Empty : previous.Id), ct) >= course.Capacity) return "This course is full.";
                if (e.Status == "Enrolled" && course.PrerequisiteId is Guid required && !await db.Enrollments.AnyAsync(x => x.StudentId == e.StudentId && x.CourseId == required && x.Status == "Completed", ct)) return "The student must complete the prerequisite first.";
                break;
            case Timetable t:
                var scheduled = await db.Courses.FindAsync([t.CourseId], ct);
                if (scheduled is null || t.Day == default || t.EndsAt <= t.StartsAt) return "Select a course, date and valid time range.";
                var ignored = previous?.Id ?? Guid.Empty;
                if (await (from existing in db.Timetables join sc in db.Courses on existing.CourseId equals sc.Id where existing.Id != ignored && existing.Day == t.Day && existing.StartsAt < t.EndsAt && existing.EndsAt > t.StartsAt && (existing.Room == t.Room || sc.Id == scheduled.Id || (scheduled.FacultyId != null && sc.FacultyId == scheduled.FacultyId)) select existing.Id).AnyAsync(ct)) return "This room, course or faculty member has a conflicting session.";
                break;
            case Attendance a:
                var attendanceCourse = await db.Enrollments.Where(e => e.Id == a.EnrollmentId && e.Status != "Withdrawn").Join(db.Courses, e => e.CourseId, c => c.Id, (e, c) => c).SingleOrDefaultAsync(ct);
                if (attendanceCourse is null || (role == Roles.Faculty && attendanceCourse.FacultyId != facultyId) || a.Day == default || a.Day > DateOnly.FromDateTime(DateTime.UtcNow) || !new[] { "Present", "Absent", "Late", "Excused" }.Contains(a.Status)) return "Choose an authorized enrollment, past or current date and valid attendance status.";
                if (previous is Attendance oldAttendance && (oldAttendance.EnrollmentId != a.EnrollmentId || oldAttendance.Day != a.Day)) return "Attendance enrollment and date cannot change.";
                break;
            case Assessment a:
                if (a.Day == default || !new[] { "Scheduled", "Completed", "Cancelled" }.Contains(a.Status) || !await db.Courses.AnyAsync(c => c.Id == a.CourseId && (role != Roles.Faculty || c.FacultyId == facultyId), ct)) return "Choose an authorized course, date and valid status.";
                if (previous is Assessment oldAssessment && await db.Grades.AnyAsync(g => g.AssessmentId == oldAssessment.Id && (g.Marks > a.MaximumMarks || oldAssessment.CourseId != a.CourseId), ct)) return "Existing grades prevent this assessment change.";
                break;
            case Grade g:
                var assessment = await db.Assessments.FindAsync([g.AssessmentId], ct);
                var enrolledCourse = await db.Enrollments.Where(e => e.Id == g.EnrollmentId).Join(db.Courses, e => e.CourseId, c => c.Id, (e, c) => c).SingleOrDefaultAsync(ct);
                if (assessment is null || enrolledCourse is null || assessment.CourseId != enrolledCourse.Id || assessment.Status == "Cancelled" || g.Marks > assessment.MaximumMarks || (role == Roles.Faculty && enrolledCourse.FacultyId != facultyId)) return "Assessment, enrollment or marks are invalid.";
                if (!new[] { "Draft", "Submitted", "Published" }.Contains(g.Status) || (role == Roles.Faculty && (g.Status == "Published" || previous is Grade { Status: "Published" }))) return "Faculty submit grades for administrator publication.";
                if (previous is Grade oldGrade && (oldGrade.AssessmentId != g.AssessmentId || oldGrade.EnrollmentId != g.EnrollmentId)) return "The grade assessment and student cannot change.";
                break;
            case FeeStructure fee:
                if (decimal.Round(fee.Amount, 2) != fee.Amount || !await db.Programs.AnyAsync(p => p.Id == fee.ProgramId, ct)) return "Choose a program and enter a valid amount with up to two decimal places.";
                break;
            case Invoice invoice:
                var feeStructure = await db.FeeStructures.FindAsync([invoice.FeeStructureId], ct);
                var programId = await (from s in db.Students join b in db.Batches on s.BatchId equals b.Id where s.Id == invoice.StudentId select (Guid?)b.ProgramId).SingleOrDefaultAsync(ct);
                if (feeStructure is null || feeStructure.ProgramId != programId || invoice.Discount > feeStructure.Amount || decimal.Round(invoice.Discount, 2) != invoice.Discount || invoice.DueOn == default) return "Choose a matching fee structure, student, due date and valid discount.";
                if (previous is Invoice oldInvoice)
                {
                    if (oldInvoice.StudentId != invoice.StudentId || oldInvoice.FeeStructureId != invoice.FeeStructureId || oldInvoice.Discount != invoice.Discount) return "An issued invoice's financial terms cannot change.";
                    invoice.Amount = oldInvoice.Amount; invoice.Paid = oldInvoice.Paid; invoice.Status = oldInvoice.Status;
                }
                else { invoice.Amount = feeStructure.Amount - invoice.Discount; invoice.Paid = 0; invoice.Status = invoice.Amount == 0 ? "Paid" : "Unpaid"; }
                break;
            case StudentRequest request:
                if (role == Roles.Student)
                {
                    if (previous is not null || AuthEndpoints.StudentId(user) is not Guid requestStudent) return "You can create requests and view their responses.";
                    request.StudentId = requestStudent; request.Status = "Open"; request.Response = "";
                }
                else if (previous is StudentRequest oldRequest)
                {
                    request.StudentId = oldRequest.StudentId; request.Subject = oldRequest.Subject; request.Message = oldRequest.Message;
                }
                if (!new[] { "Open", "In progress", "Resolved" }.Contains(request.Status) || !await db.Students.AnyAsync(s => s.Id == request.StudentId, ct)) return "Choose a student and valid request status.";
                break;
            case Notice n:
                if (n.ExpiresOn == default || (n.Audience != "Everyone" && !Roles.All.Contains(n.Audience))) return "Choose an audience and expiry date.";
                break;
            default: return "This record is managed through a dedicated workflow.";
        }
        return null;
    }
}

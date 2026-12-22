using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public static class DemoData
{
    public static async Task BootstrapAdminAsync(RosterDb db, IPasswordHasher<Account> hasher, IConfiguration config)
    {
        if (await db.Accounts.AnyAsync()) return;
        var email = config["Bootstrap:Email"];
        var password = config["Bootstrap:Password"];
        if (string.IsNullOrWhiteSpace(email) || password is not { Length: >= 12 and <= 128 })
            throw new InvalidOperationException("For an empty database configure Bootstrap__Email and Bootstrap__Password, or enable development demo seeding.");
        db.Accounts.Add(CreateAccount("Institute Administrator", email, Roles.Administrator, password, hasher));
        await db.SaveChangesAsync();
    }

    public static async Task SeedAsync(RosterDb db, IPasswordHasher<Account> hasher, IConfiguration config)
    {
        var password = config["Demo:Password"];
        if (password is not { Length: >= 12 and <= 128 }) throw new InvalidOperationException("Configure Demo__Password for the local fixture accounts.");
        if (await db.Accounts.AnyAsync())
        {
            // Existing synthetic demo accounts were deliberately trusted before email verification was introduced.
            string[] fixtureEmails = ["ADMIN@ROSTERQUILL.TEST", "ADMISSIONS@ROSTERQUILL.TEST", "FACULTY@ROSTERQUILL.TEST",
                "STUDENT@ROSTERQUILL.TEST", "FINANCE@ROSTERQUILL.TEST", "AUDITOR@ROSTERQUILL.TEST"];
            var fixtures = await db.Accounts.Where(a => fixtureEmails.Contains(a.NormalizedEmail) && a.EmailVerifiedAt == null).ToListAsync();
            foreach (var fixture in fixtures)
                if (hasher.VerifyHashedPassword(fixture, fixture.PasswordHash, password) != PasswordVerificationResult.Failed)
                    fixture.EmailVerifiedAt = DateTime.UtcNow;
            if (!await db.Accounts.AnyAsync(a => a.NormalizedEmail == "EMAIL-VERIFICATION@ROSTERQUILL.TEST"))
                db.Accounts.Add(CreateAccount("Email Verification Demo", "email-verification@rosterquill.test", Roles.Auditor, password, hasher));
            await db.SaveChangesAsync();
            return;
        }
        await using var transaction = await db.Database.BeginTransactionAsync();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var faculty = CreateAccount("Nadia Rahman", "faculty@rosterquill.test", Roles.Faculty, password, hasher, verified: true);
        var administrator = CreateAccount("Alex Morgan", "admin@rosterquill.test", Roles.Administrator, password, hasher, verified: true);
        db.Accounts.AddRange(administrator, faculty,
            CreateAccount("Sana Ellis", "admissions@rosterquill.test", Roles.Admissions, password, hasher, verified: true),
            CreateAccount("Zain Patel", "finance@rosterquill.test", Roles.Finance, password, hasher, verified: true),
            CreateAccount("Dani Noor", "auditor@rosterquill.test", Roles.Auditor, password, hasher, verified: true),
            CreateAccount("Email Verification Demo", "email-verification@rosterquill.test", Roles.Auditor, password, hasher));
        var computing = Add(db, new Department { Name = "Computing & Technology", Code = "CT", Description = "Software, data and applied technology" });
        var design = Add(db, new Department { Name = "Design & Communication", Code = "DC", Description = "Visual design and digital communication" });
        var engineering = Add(db, new ProgramRecord { Name = "Software Engineering", Code = "SE", DepartmentId = computing.Id, DurationMonths = 24 });
        var digital = Add(db, new ProgramRecord { Name = "Digital Design", Code = "DD", DepartmentId = design.Id, DurationMonths = 12 });
        var batch = Add(db, new Batch { Name = "Software Engineering · Cohort 26", ProgramId = engineering.Id, StartsOn = today.AddMonths(-3), EndsOn = today.AddMonths(21) });
        var creative = Add(db, new Batch { Name = "Digital Design · Cohort 26", ProgramId = digital.Id, StartsOn = today.AddMonths(-2), EndsOn = today.AddMonths(10) });
        var web = Add(db, new Course { Name = "Web Application Development", Code = "SE-201", ProgramId = engineering.Id, FacultyId = faculty.Id, Capacity = 30, Credits = 4 });
        var data = Add(db, new Course { Name = "Database Systems", Code = "SE-202", ProgramId = engineering.Id, FacultyId = faculty.Id, Capacity = 32, Credits = 3 });
        var programming = Add(db, new Course { Name = "Object-Oriented Programming", Code = "SE-203", ProgramId = engineering.Id, Capacity = 28, Credits = 4 });
        var typography = Add(db, new Course { Name = "Typography and Layout", Code = "DD-101", ProgramId = digital.Id, Capacity = 24, Credits = 3 });
        var engineeringFee = Add(db, new FeeStructure { Name = "Semester tuition", ProgramId = engineering.Id, Amount = 48000 });
        var designFee = Add(db, new FeeStructure { Name = "Semester tuition", ProgramId = digital.Id, Amount = 36000 });
        var midterm = Add(db, new Assessment { CourseId = web.Id, Name = "Web development midterm", Day = today.AddDays(-5), MaximumMarks = 100, Status = "Completed" });
        Add(db, new Assessment { CourseId = data.Id, Name = "Relational database lab", Day = today.AddDays(4), MaximumMarks = 50, Status = "Scheduled" });
        string[] names = ["Amina Farooq", "Omar Hassan", "Maya Shah", "Ibrahim Malik", "Leena Raza", "Yusuf Ahmed", "Nora Bukhari", "Arman Iqbal", "Sara Khan", "Bilal Rehman", "Hiba Tariq", "Ali Mirza"];
        var students = new List<StudentRecord>();
        for (var index = 0; index < names.Length; index++)
        {
            var isDesign = index >= 9;
            var student = Add(db, new StudentRecord { StudentNumber = $"RQ-26-{index + 1:000}", Name = names[index], Email = $"learner{index + 1}@example.test", BatchId = isDesign ? creative.Id : batch.Id, AdmittedOn = today.AddDays(-60 - index), Status = "Active" });
            students.Add(student);
            var enrolled = Add(db, new Enrollment { StudentId = student.Id, CourseId = isDesign ? typography.Id : web.Id });
            if (!isDesign)
            {
                Add(db, new Enrollment { StudentId = student.Id, CourseId = index % 2 == 0 ? data.Id : programming.Id });
                Add(db, new Grade { EnrollmentId = enrolled.Id, AssessmentId = midterm.Id, Marks = 72 + index * 2, Status = index < 6 ? "Published" : "Submitted", Feedback = "Demonstrates a sound understanding of the core concepts." });
            }
            for (var day = 6; day >= 0; day--)
                Add(db, new Attendance { EnrollmentId = enrolled.Id, Day = today.AddDays(-day), Status = (index + day * 3) % 11 == 0 ? "Absent" : (index + day) % 13 == 0 ? "Late" : "Present" });
            var fee = isDesign ? designFee : engineeringFee;
            var discount = index % 4 == 0 ? 3000m : 0;
            var amount = fee.Amount - discount;
            var paid = index % 3 == 0 ? amount : index % 3 == 1 ? amount / 2 : 0;
            var invoice = Add(db, new Invoice { StudentId = student.Id, FeeStructureId = fee.Id, Description = "Semester tuition", DueOn = today.AddDays(index - 3), Amount = amount, Discount = discount, Paid = paid, Status = paid == amount ? "Paid" : paid == 0 ? "Unpaid" : "Partial" });
            if (paid > 0) Add(db, new Receipt { InvoiceId = invoice.Id, Amount = paid, Reference = $"DEMO-{index + 1:000}", Kind = "Payment" });
        }
        var learner = CreateAccount(students[0].Name, "student@rosterquill.test", Roles.Student, password, hasher, verified: true);
        learner.StudentId = students[0].Id; db.Accounts.Add(learner);
        string[] applicants = ["Zara Ali", "Hamza Dean", "Mina Noor", "Rayan Ali", "Amal Javed"];
        for (var i = 0; i < applicants.Length; i++) Add(db, new Applicant { Name = applicants[i], Email = $"applicant{i + 1}@example.test", ProgramId = i % 2 == 0 ? engineering.Id : digital.Id, Status = i == 3 ? "Accepted" : i == 2 ? "Review" : "Pending", Notes = "Synthetic demonstration application." });
        Add(db, new Timetable { CourseId = web.Id, Room = "LAB 02", Day = today, StartsAt = new(9, 0), EndsAt = new(10, 30) });
        Add(db, new Timetable { CourseId = data.Id, Room = "LAB 01", Day = today, StartsAt = new(11, 0), EndsAt = new(12, 30) });
        Add(db, new Timetable { CourseId = typography.Id, Room = "STUDIO 03", Day = today.AddDays(1), StartsAt = new(10, 0), EndsAt = new(11, 30) });
        Add(db, new Timetable { CourseId = programming.Id, Room = "LAB 02", Day = today.AddDays(2), StartsAt = new(14, 0), EndsAt = new(15, 30) });
        Add(db, new Notice { Title = "Assessment schedule published", Message = "Review the upcoming assessment dates in your academic workspace.", Audience = "Everyone", ExpiresOn = today.AddDays(14) });
        Add(db, new Notice { Title = "Semester fee reminders", Message = "Review your outstanding balance and contact finance for any queries.", Audience = "Student", ExpiresOn = today.AddDays(10) });
        Add(db, new Notice { Title = "Admissions review", Message = "The next intake is open. Review pending applications this week.", Audience = "Admissions", ExpiresOn = today.AddDays(7) });
        Add(db, new StudentRequest { StudentId = students[0].Id, Subject = "Transcript request", Message = "Please make my published transcript available for review.", Status = "Open" });
        Add(db, new StudentRequest { StudentId = students[3].Id, Subject = "Timetable clarification", Message = "Can you confirm the next database lab location?", Status = "Resolved", Response = "The session is in LAB 01. Check the timetable for details." });
        Add(db, new AuditEvent { ActorId = administrator.Id, Actor = administrator.Name, Action = "Initialized", Resource = "Demo workspace", ResourceId = administrator.Id });
        await db.SaveChangesAsync(); await transaction.CommitAsync();
    }

    private static T Add<T>(RosterDb db, T record) where T : Record
    {
        DomainService.Stamp(record, true); db.Add(record); return record;
    }

    private static Account CreateAccount(string name, string email, string role, string password, IPasswordHasher<Account> hasher, bool verified = false)
    {
        var account = new Account { Id = Guid.NewGuid(), Name = name, Email = email, NormalizedEmail = email.ToUpperInvariant(), Role = role };
        if (verified) account.EmailVerifiedAt = DateTime.UtcNow;
        account.PasswordHash = hasher.HashPassword(account, password); return account;
    }
}

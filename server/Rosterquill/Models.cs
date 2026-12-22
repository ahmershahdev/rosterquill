using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public static class Roles
{
    public const string Administrator = "Administrator";
    public const string Admissions = "Admissions";
    public const string Faculty = "Faculty";
    public const string Student = "Student";
    public const string Finance = "Finance";
    public const string Auditor = "Auditor";
    public static readonly string[] All = [Administrator, Admissions, Faculty, Student, Finance, Auditor];
}

public abstract class Record
{
    public Guid Id { get; set; }
    [ConcurrencyCheck] public Guid Version { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class Account
{
    public Guid Id { get; set; }
    [MaxLength(120)] public string Name { get; set; } = "";
    [MaxLength(254)] public string Email { get; set; } = "";
    [MaxLength(254)] public string NormalizedEmail { get; set; } = "";
    [JsonIgnore] public string PasswordHash { get; set; } = "";
    [MaxLength(32)] public string Role { get; set; } = Roles.Student;
    public Guid? StudentId { get; set; }
    public bool Active { get; set; } = true;
    public DateTime? EmailVerifiedAt { get; set; }
    [JsonIgnore] public Guid SecurityStamp { get; set; } = Guid.NewGuid();
    [JsonIgnore] public int FailedLogins { get; set; }
    [JsonIgnore] public DateTime? LockedUntil { get; set; }
    [ConcurrencyCheck] public Guid Version { get; set; } = Guid.NewGuid();
}

public sealed class AccountSession
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    public DateTime ExpiresAt { get; set; }
}

public sealed class EmailCodeChallenge
{
    [Key] public Guid AccountId { get; set; }
    public Guid ChallengeId { get; set; }
    public Guid SecurityStamp { get; set; }
    [MaxLength(512)] public string ProtectedDigest { get; set; } = "";
    public DateTime IssuedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime SendWindowStartedAt { get; set; }
    public int SendCount { get; set; }
    public int FailedAttempts { get; set; }
    [ConcurrencyCheck] public Guid Version { get; set; } = Guid.NewGuid();
}

public sealed class Department : Record
{
    [Required, StringLength(100)] public string Name { get; set; } = "";
    [Required, StringLength(12)] public string Code { get; set; } = "";
    [StringLength(200)] public string Description { get; set; } = "";
}

public sealed class ProgramRecord : Record
{
    [Required, StringLength(100)] public string Name { get; set; } = "";
    [Required, StringLength(16)] public string Code { get; set; } = "";
    public Guid DepartmentId { get; set; }
    [Range(1, 36)] public int DurationMonths { get; set; }
}

public sealed class Batch : Record
{
    [Required, StringLength(80)] public string Name { get; set; } = "";
    public Guid ProgramId { get; set; }
    public DateOnly StartsOn { get; set; }
    public DateOnly EndsOn { get; set; }
}

public sealed class Applicant : Record
{
    [Required, StringLength(120)] public string Name { get; set; } = "";
    [Required, EmailAddress, StringLength(254)] public string Email { get; set; } = "";
    [StringLength(32)] public string Phone { get; set; } = "";
    public Guid ProgramId { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Pending";
    [StringLength(500)] public string Notes { get; set; } = "";
    public Guid? StudentId { get; set; }
}

public sealed class StudentRecord : Record
{
    [Required, StringLength(24)] public string StudentNumber { get; set; } = "";
    [Required, StringLength(120)] public string Name { get; set; } = "";
    [Required, EmailAddress, StringLength(254)] public string Email { get; set; } = "";
    [StringLength(32)] public string Phone { get; set; } = "";
    [StringLength(120)] public string Guardian { get; set; } = "";
    [StringLength(32)] public string GuardianPhone { get; set; } = "";
    public Guid BatchId { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Active";
    public DateOnly AdmittedOn { get; set; }
}

public sealed class Course : Record
{
    [Required, StringLength(100)] public string Name { get; set; } = "";
    [Required, StringLength(16)] public string Code { get; set; } = "";
    public Guid ProgramId { get; set; }
    public Guid? FacultyId { get; set; }
    public Guid? PrerequisiteId { get; set; }
    [Range(1, 500)] public int Capacity { get; set; } = 30;
    [Range(1, 24)] public int Credits { get; set; } = 3;
}

public sealed class Enrollment : Record
{
    public Guid StudentId { get; set; }
    public Guid CourseId { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Enrolled";
}

public sealed class Timetable : Record
{
    public Guid CourseId { get; set; }
    [Required, StringLength(60)] public string Room { get; set; } = "";
    public DateOnly Day { get; set; }
    public TimeOnly StartsAt { get; set; }
    public TimeOnly EndsAt { get; set; }
}

public sealed class Attendance : Record
{
    public Guid EnrollmentId { get; set; }
    public DateOnly Day { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Present";
    [StringLength(200)] public string Notes { get; set; } = "";
}

public sealed class Assessment : Record
{
    public Guid CourseId { get; set; }
    [Required, StringLength(100)] public string Name { get; set; } = "";
    public DateOnly Day { get; set; }
    [Range(1, 1000)] public int MaximumMarks { get; set; } = 100;
    [Required, StringLength(20)] public string Status { get; set; } = "Scheduled";
}

public sealed class Grade : Record
{
    public Guid AssessmentId { get; set; }
    public Guid EnrollmentId { get; set; }
    [Range(0, 1000)] public int Marks { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Draft";
    [StringLength(300)] public string Feedback { get; set; } = "";
}

public sealed class FeeStructure : Record
{
    public Guid ProgramId { get; set; }
    [Required, StringLength(100)] public string Name { get; set; } = "";
    [Range(typeof(decimal), "1", "100000000")] public decimal Amount { get; set; }
}

public sealed class Invoice : Record
{
    public Guid StudentId { get; set; }
    public Guid FeeStructureId { get; set; }
    [Required, StringLength(80)] public string Description { get; set; } = "";
    public DateOnly DueOn { get; set; }
    [Range(typeof(decimal), "0", "100000000")] public decimal Discount { get; set; }
    public decimal Amount { get; set; }
    public decimal Paid { get; set; }
    [Required, StringLength(20)] public string Status { get; set; } = "Unpaid";
}

public sealed class Receipt : Record
{
    public Guid InvoiceId { get; set; }
    [Range(typeof(decimal), "0.01", "100000000")] public decimal Amount { get; set; }
    [Required, StringLength(80)] public string Reference { get; set; } = "";
    [Required, StringLength(20)] public string Kind { get; set; } = "Payment";
}

public sealed class StudentRequest : Record
{
    public Guid StudentId { get; set; }
    [Required, StringLength(100)] public string Subject { get; set; } = "";
    [Required, StringLength(1500)] public string Message { get; set; } = "";
    [Required, StringLength(20)] public string Status { get; set; } = "Open";
    [StringLength(1000)] public string Response { get; set; } = "";
}

public sealed class Notice : Record
{
    [Required, StringLength(120)] public string Title { get; set; } = "";
    [Required, StringLength(2000)] public string Message { get; set; } = "";
    [Required, StringLength(32)] public string Audience { get; set; } = "Everyone";
    public DateOnly ExpiresOn { get; set; }
}

public sealed class StudentDocument : Record
{
    public Guid StudentId { get; set; }
    [MaxLength(120)] public string Name { get; set; } = "";
    public int Length { get; set; }
    [JsonIgnore] public byte[] Content { get; set; } = [];
}

public sealed class AuditEvent : Record
{
    public Guid ActorId { get; set; }
    [MaxLength(120)] public string Actor { get; set; } = "";
    [MaxLength(48)] public string Action { get; set; } = "";
    [MaxLength(48)] public string Resource { get; set; } = "";
    public Guid ResourceId { get; set; }
}

public sealed class RosterDb(DbContextOptions<RosterDb> options) : DbContext(options)
{
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<AccountSession> Sessions => Set<AccountSession>();
    public DbSet<EmailCodeChallenge> EmailChallenges => Set<EmailCodeChallenge>();
    public DbSet<Department> Departments => Set<Department>();
    public DbSet<ProgramRecord> Programs => Set<ProgramRecord>();
    public DbSet<Batch> Batches => Set<Batch>();
    public DbSet<Applicant> Applicants => Set<Applicant>();
    public DbSet<StudentRecord> Students => Set<StudentRecord>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<Timetable> Timetables => Set<Timetable>();
    public DbSet<Attendance> Attendances => Set<Attendance>();
    public DbSet<Assessment> Assessments => Set<Assessment>();
    public DbSet<Grade> Grades => Set<Grade>();
    public DbSet<FeeStructure> FeeStructures => Set<FeeStructure>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<Receipt> Receipts => Set<Receipt>();
    public DbSet<StudentRequest> Requests => Set<StudentRequest>();
    public DbSet<Notice> Notices => Set<Notice>();
    public DbSet<StudentDocument> Documents => Set<StudentDocument>();
    public DbSet<AuditEvent> Audit => Set<AuditEvent>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Account>().HasIndex(x => x.NormalizedEmail).IsUnique();
        model.Entity<Account>().HasIndex(x => x.StudentId).IsUnique().HasFilter("[StudentId] IS NOT NULL");
        model.Entity<Account>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<AccountSession>().HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<AccountSession>().HasIndex(x => x.ExpiresAt);
        model.Entity<EmailCodeChallenge>().HasOne<Account>().WithOne().HasForeignKey<EmailCodeChallenge>(x => x.AccountId).OnDelete(DeleteBehavior.Cascade);
        model.Entity<EmailCodeChallenge>().HasIndex(x => x.ChallengeId).IsUnique();
        model.Entity<EmailCodeChallenge>().HasIndex(x => x.ExpiresAt);
        model.Entity<EmailCodeChallenge>().ToTable(table =>
        {
            table.HasCheckConstraint("CK_EmailChallenge_Attempts", "[FailedAttempts] >= 0 AND [FailedAttempts] <= 5");
            table.HasCheckConstraint("CK_EmailChallenge_Sends", "[SendCount] >= 1 AND [SendCount] <= 5");
        });
        model.Entity<Department>().HasIndex(x => x.Code).IsUnique();
        model.Entity<ProgramRecord>().HasIndex(x => x.Code).IsUnique();
        model.Entity<ProgramRecord>().HasOne<Department>().WithMany().HasForeignKey(x => x.DepartmentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Batch>().HasOne<ProgramRecord>().WithMany().HasForeignKey(x => x.ProgramId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Batch>().HasIndex(x => new { x.ProgramId, x.Name }).IsUnique();
        model.Entity<Applicant>().HasOne<ProgramRecord>().WithMany().HasForeignKey(x => x.ProgramId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Applicant>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<StudentRecord>().HasIndex(x => x.StudentNumber).IsUnique();
        model.Entity<StudentRecord>().HasIndex(x => x.Email).IsUnique();
        model.Entity<StudentRecord>().HasOne<Batch>().WithMany().HasForeignKey(x => x.BatchId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Course>().HasIndex(x => x.Code).IsUnique();
        model.Entity<Course>().HasOne<ProgramRecord>().WithMany().HasForeignKey(x => x.ProgramId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Course>().HasOne<Account>().WithMany().HasForeignKey(x => x.FacultyId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Course>().HasOne<Course>().WithMany().HasForeignKey(x => x.PrerequisiteId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Enrollment>().HasIndex(x => new { x.StudentId, x.CourseId }).IsUnique();
        model.Entity<Enrollment>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Enrollment>().HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Timetable>().HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Timetable>().HasIndex(x => new { x.Day, x.Room });
        model.Entity<Attendance>().HasIndex(x => new { x.EnrollmentId, x.Day }).IsUnique();
        model.Entity<Attendance>().HasOne<Enrollment>().WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Assessment>().HasOne<Course>().WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Grade>().HasIndex(x => new { x.AssessmentId, x.EnrollmentId }).IsUnique();
        model.Entity<Grade>().HasOne<Assessment>().WithMany().HasForeignKey(x => x.AssessmentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Grade>().HasOne<Enrollment>().WithMany().HasForeignKey(x => x.EnrollmentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<FeeStructure>().HasOne<ProgramRecord>().WithMany().HasForeignKey(x => x.ProgramId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<FeeStructure>().Property(x => x.Amount).HasPrecision(18, 2);
        model.Entity<Invoice>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Invoice>().HasOne<FeeStructure>().WithMany().HasForeignKey(x => x.FeeStructureId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Invoice>().Property(x => x.Amount).HasPrecision(18, 2);
        model.Entity<Invoice>().Property(x => x.Discount).HasPrecision(18, 2);
        model.Entity<Invoice>().Property(x => x.Paid).HasPrecision(18, 2);
        model.Entity<Receipt>().HasIndex(x => x.Reference).IsUnique();
        model.Entity<Receipt>().HasOne<Invoice>().WithMany().HasForeignKey(x => x.InvoiceId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<Receipt>().Property(x => x.Amount).HasPrecision(18, 2);
        model.Entity<StudentRequest>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<StudentDocument>().HasOne<StudentRecord>().WithMany().HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
        model.Entity<AuditEvent>().HasIndex(x => x.CreatedAt);
        model.Entity<Batch>().ToTable(table => table.HasCheckConstraint("CK_Batch_Dates", "[EndsOn] > [StartsOn]"));
        model.Entity<Course>().ToTable(table => table.HasCheckConstraint("CK_Course_Capacity", "[Capacity] >= 1 AND [Capacity] <= 500 AND [Credits] >= 1 AND [Credits] <= 24"));
        model.Entity<Timetable>().ToTable(table => table.HasCheckConstraint("CK_Timetable_Times", "[EndsAt] > [StartsAt]"));
        model.Entity<Enrollment>().ToTable(table => table.HasCheckConstraint("CK_Enrollment_Status", "[Status] IN ('Enrolled','Completed','Withdrawn')"));
        model.Entity<Attendance>().ToTable(table => table.HasCheckConstraint("CK_Attendance_Status", "[Status] IN ('Present','Absent','Late','Excused')"));
        model.Entity<Assessment>().ToTable(table => table.HasCheckConstraint("CK_Assessment_Marks", "[MaximumMarks] >= 1 AND [MaximumMarks] <= 1000"));
        model.Entity<Grade>().ToTable(table => table.HasCheckConstraint("CK_Grade_Marks", "[Marks] >= 0 AND [Marks] <= 1000 AND [Status] IN ('Draft','Submitted','Published')"));
        model.Entity<FeeStructure>().ToTable(table => table.HasCheckConstraint("CK_Fee_Amount", "CAST([Amount] AS DECIMAL(18,2)) >= 1 AND CAST([Amount] AS DECIMAL(18,2)) <= 100000000"));
        model.Entity<Invoice>().ToTable(table => table.HasCheckConstraint("CK_Invoice_Balance", "CAST([Amount] AS DECIMAL(18,2)) >= 0 AND CAST([Discount] AS DECIMAL(18,2)) >= 0 AND CAST([Paid] AS DECIMAL(18,2)) >= 0 AND CAST([Paid] AS DECIMAL(18,2)) <= CAST([Amount] AS DECIMAL(18,2)) AND [Status] IN ('Unpaid','Partial','Paid')"));
        model.Entity<Receipt>().ToTable(table => table.HasCheckConstraint("CK_Receipt_Amount", "CAST([Amount] AS DECIMAL(18,2)) > 0 AND [Kind] IN ('Payment','Refund')"));
    }
}

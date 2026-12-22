using System.Data;
using System.Net.Sockets;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http.Timeouts;
using Microsoft.EntityFrameworkCore;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Tokens;

namespace Rosterquill;

public sealed record AdmissionInput(Guid BatchId, string StudentNumber, Guid Version);
public sealed record ReceiptInput(Guid InvoiceId, decimal Amount, string Reference, string Kind);
public sealed record TranscriptTicket(Guid StudentId, string Fingerprint, DateTime IssuedAt);

public static class WorkflowEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapPost("/api/applicants/{id:guid}/admit", async (Guid id, AdmissionInput input, ClaimsPrincipal user, RosterDb db, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.StudentNumber) || input.StudentNumber.Length > 24)
                return Results.BadRequest(new { title = "Enter a student number, up to 24 characters." });
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
            var applicant = await db.Applicants.FindAsync([id], ct);
            if (applicant is null) return Results.NotFound();
            if (applicant.StudentId is Guid admitted) return Results.Ok(new { studentId = admitted });
            if (applicant.Version != input.Version) return Results.Conflict(new { title = "Application changed. Refresh and try again." });
            if (applicant.Status != "Accepted" || !await db.Batches.AnyAsync(b => b.Id == input.BatchId && b.ProgramId == applicant.ProgramId, ct))
                return Results.BadRequest(new { title = "Accept the application and select a batch in its program first." });
            var student = new StudentRecord { Name = applicant.Name, Email = applicant.Email, Phone = applicant.Phone, BatchId = input.BatchId, StudentNumber = input.StudentNumber.Trim().ToUpperInvariant(), AdmittedOn = DateOnly.FromDateTime(DateTime.UtcNow), Status = "Active" };
            DomainService.Stamp(student, true);
            db.Students.Add(student);
            applicant.StudentId = student.Id; applicant.Status = "Admitted"; DomainService.Stamp(applicant, false);
            DomainService.Audit(db, user, "Admitted", "Applicants", applicant.Id);
            try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
            catch (DbUpdateException) { return Results.Conflict(new { title = "Student number or email already exists, or this application changed." }); }
            return Results.Ok(new { studentId = student.Id });
        }).RequireAuthorization(p => p.RequireRole(Roles.Administrator, Roles.Admissions));

        app.MapPost("/api/receipts/", async (ReceiptInput input, ClaimsPrincipal user, RosterDb db, CancellationToken ct) =>
        {
            if (input.Amount <= 0 || input.Amount > 100000000 || decimal.Round(input.Amount, 2) != input.Amount || string.IsNullOrWhiteSpace(input.Reference) || input.Reference.Length > 80 || input.Kind is not ("Payment" or "Refund"))
                return Results.BadRequest(new { title = "Enter a positive amount, unique receipt reference and valid transaction type." });
            var reference = input.Reference.Trim().ToUpperInvariant();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
            var existing = await db.Receipts.SingleOrDefaultAsync(r => r.Reference == reference, ct);
            if (existing is not null)
                return existing.InvoiceId == input.InvoiceId && existing.Amount == input.Amount && existing.Kind == input.Kind
                    ? Results.Ok(existing) : Results.Conflict(new { title = "This receipt reference is already in use." });
            var invoice = await db.Invoices.FindAsync([input.InvoiceId], ct);
            if (invoice is null) return Results.NotFound();
            var paid = invoice.Paid + (input.Kind == "Payment" ? input.Amount : -input.Amount);
            if (paid < 0 || paid > invoice.Amount) return Results.BadRequest(new { title = "Transaction exceeds the remaining balance or refundable amount." });
            var receipt = new Receipt { InvoiceId = invoice.Id, Amount = input.Amount, Reference = reference, Kind = input.Kind };
            DomainService.Stamp(receipt, true); db.Receipts.Add(receipt);
            invoice.Paid = paid; invoice.Status = paid == invoice.Amount ? "Paid" : paid == 0 ? "Unpaid" : "Partial"; DomainService.Stamp(invoice, false);
            DomainService.Audit(db, user, input.Kind == "Payment" ? "Recorded payment" : "Recorded refund", "Receipts", receipt.Id);
            try { await db.SaveChangesAsync(ct); await transaction.CommitAsync(ct); }
            catch (DbUpdateException) { return Results.Conflict(new { title = "Another transaction changed this invoice. Retry using the same reference." }); }
            return Results.Ok(receipt);
        }).RequireAuthorization(p => p.RequireRole(Roles.Administrator, Roles.Finance));

        app.MapPost("/api/documents/upload", async (Guid studentId, IFormFile file, ClaimsPrincipal user, RosterDb db, IConfiguration config, CancellationToken ct) =>
        {
            if (file.Length is <= 0 or > 5 * 1024 * 1024 || !file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase) || file.ContentType != "application/pdf")
                return Results.BadRequest(new { title = "Upload a PDF document up to 5 MB." });
            var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
            if (name.Length is < 5 or > 120 || name.Contains(':') || name.Any(char.IsControl))
                return Results.BadRequest(new { title = "Use a safe filename of at most 120 characters." });
            if (!await db.Students.AnyAsync(s => s.Id == studentId, ct)) return Results.NotFound();
            using var buffer = new MemoryStream(); await file.CopyToAsync(buffer, ct);
            var bytes = buffer.ToArray();
            if (!bytes.AsSpan().StartsWith("%PDF-"u8) || !Encoding.ASCII.GetString(bytes.AsSpan(Math.Max(0, bytes.Length - 1024))).Contains("%%EOF", StringComparison.Ordinal))
                return Results.BadRequest(new { title = "The PDF is invalid or incomplete." });
            var scan = await ScanAsync(bytes, config, ct);
            if (scan is null) return Results.Json(new { title = "Document scanning is unavailable. Uploads are temporarily paused." }, statusCode: 503);
            if (scan == false) return Results.BadRequest(new { title = "This file did not pass security scanning." });
            try
            {
                using var pdf = PdfDocument.Open(bytes, ParsingOptions.LenientParsingOff);
                if (pdf.IsEncrypted || pdf.NumberOfPages is < 1 or > 100)
                    return Results.BadRequest(new { title = "Upload an unencrypted PDF with 1–100 pages." });
                if (ContainsUnsafePdfFeatures(pdf))
                    return Results.BadRequest(new { title = "Upload a static PDF without active actions or embedded files." });
            }
            catch (Exception ex) when (ex is not OutOfMemoryException and not OperationCanceledException)
            {
                return Results.BadRequest(new { title = "This PDF could not be parsed securely." });
            }
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
            if (!await db.Students.AnyAsync(s => s.Id == studentId, ct)) return Results.NotFound();
            var doc = new StudentDocument { StudentId = studentId, Name = name, Length = bytes.Length, Content = bytes };
            DomainService.Stamp(doc, true); db.Documents.Add(doc); DomainService.Audit(db, user, "Uploaded", "Documents", doc.Id);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Ok(new { doc.Id, doc.Name, doc.Length });
        }).RequireAuthorization(p => p.RequireRole(Roles.Administrator, Roles.Admissions)).RequireRateLimiting("upload").WithRequestTimeout("document-upload").DisableAntiforgery();

        app.MapGet("/api/documents/{id:guid}/download", async (Guid id, ClaimsPrincipal user, DomainService service, CancellationToken ct) =>
        {
            var doc = await service.Scope<StudentDocument>(user).AsNoTracking().SingleOrDefaultAsync(d => d.Id == id, ct);
            return doc is null ? Results.NotFound() : Results.File(doc.Content, "application/pdf", doc.Name);
        }).RequireAuthorization(p => p.RequireRole(Roles.Administrator, Roles.Admissions, Roles.Student, Roles.Auditor));

        app.MapGet("/api/transcripts/{studentId:guid}", async (Guid studentId, ClaimsPrincipal user, DomainService service, RosterDb db, IDataProtectionProvider protection, CancellationToken ct) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            if (!await AuthEndpoints.IsCurrentSessionAsync(user, db, ct)) return Results.Unauthorized();
            var student = await service.Scope<StudentRecord>(user).AsNoTracking().SingleOrDefaultAsync(s => s.Id == studentId, ct);
            if (student is null) return Results.NotFound();
            var rows = await TranscriptRows(studentId, db, ct);
            if (rows.Count == 0) return Results.BadRequest(new { title = "This student has no published results yet." });
            var ticket = new TranscriptTicket(studentId, Fingerprint(student, rows), DateTime.UtcNow);
            var token = protection.CreateProtector("Rosterquill.Transcript.v1").Protect(JsonSerializer.Serialize(ticket));
            await transaction.CommitAsync(ct);
            return Results.Ok(new { student.Name, student.StudentNumber, ticket.IssuedAt, rows, token });
        }).RequireAuthorization(p => p.RequireRole(Roles.Administrator, Roles.Admissions, Roles.Student, Roles.Auditor));

        app.MapPost("/api/verify-transcript", async (VerificationInput input, RosterDb db, IDataProtectionProvider protection, BotProtection bot, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(input.Token) || input.Token.Length > 16000) return Results.BadRequest(new { title = "Enter a valid transcript verification code." });
            if (await bot.ValidateAsync(input.Bot, "verify_transcript", ct) is { } rejected) return rejected;
            TranscriptTicket? ticket;
            try { ticket = JsonSerializer.Deserialize<TranscriptTicket>(protection.CreateProtector("Rosterquill.Transcript.v1").Unprotect(input.Token.Trim())); }
            catch (Exception ex) when (ex is System.Security.Cryptography.CryptographicException or JsonException or FormatException) { return Results.BadRequest(new { title = "This verification code is invalid." }); }
            if (ticket is null) return Results.BadRequest(new { title = "This verification code is invalid." });
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var student = await db.Students.AsNoTracking().SingleOrDefaultAsync(s => s.Id == ticket.StudentId, ct);
            if (student is null) return Results.NotFound();
            var rows = await TranscriptRows(ticket.StudentId, db, ct);
            if (Fingerprint(student, rows) != ticket.Fingerprint) return Results.Conflict(new { title = "This transcript was superseded by updated results." });
            await transaction.CommitAsync(ct);
            return Results.Ok(new { verified = true, studentNumber = student.StudentNumber, ticket.IssuedAt, assessments = rows.Count });
        }).RequireRateLimiting("verify");
    }

    private static async Task<List<TranscriptRow>> TranscriptRows(Guid studentId, RosterDb db, CancellationToken ct) =>
        await (from g in db.Grades join e in db.Enrollments on g.EnrollmentId equals e.Id join a in db.Assessments on g.AssessmentId equals a.Id join c in db.Courses on e.CourseId equals c.Id where e.StudentId == studentId && g.Status == "Published" orderby c.Code, a.Day, g.Id select new TranscriptRow(c.Code, c.Name, a.Name, a.MaximumMarks, g.Marks, g.Version)).ToListAsync(ct);

    private static string Fingerprint(StudentRecord student, List<TranscriptRow> rows) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { student.Id, student.Name, student.StudentNumber, rows })));

    private static readonly HashSet<string> UnsafePdfKeys = new(StringComparer.Ordinal)
    {
        "AA", "OpenAction", "JavaScript", "JS", "EmbeddedFiles", "EF", "AF", "XFA", "RichMedia",
    };
    private static readonly HashSet<string> UnsafePdfNames = new(StringComparer.Ordinal)
    {
        "Launch", "SubmitForm", "ImportData", "GoToR", "GoToE", "Movie", "Sound", "Rendition",
        "FileAttachment", "EmbeddedFile", "RichMedia", "3D", "JavaScript",
    };

    private static bool ContainsUnsafePdfFeatures(PdfDocument pdf)
    {
        // Inspect parsed PDF objects, including compressed object dictionaries. Academic uploads
        // are static records, so executable actions and embedded files are unnecessary.
        var references = pdf.Structure.CrossReferenceTable.ObjectOffsets;
        if (references.Count > 20_000) return true;
        var tokens = new Stack<IToken>();
        foreach (var reference in references.Keys)
        {
            var item = pdf.Structure.GetObject(reference);
            if (item is null) return true;
            tokens.Push(item.Data);
        }
        var visited = 0;
        while (tokens.TryPop(out var token))
        {
            if (++visited > 100_000) return true;
            switch (token)
            {
                case DictionaryToken dictionary:
                    if (dictionary.Data.Keys.Any(UnsafePdfKeys.Contains)) return true;
                    foreach (var value in dictionary.Data.Values) tokens.Push(value);
                    break;
                case ArrayToken array:
                    foreach (var value in array.Data) tokens.Push(value);
                    break;
                case StreamToken stream:
                    tokens.Push(stream.StreamDictionary);
                    break;
                case NameToken name when UnsafePdfNames.Contains(name.Data):
                    return true;
            }
        }
        return false;
    }

    private static async Task<bool?> ScanAsync(byte[] bytes, IConfiguration config, CancellationToken ct)
    {
        var host = config["Scanner:Host"];
        if (string.IsNullOrWhiteSpace(host)) return null;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(20));
        try
        {
            using var client = new TcpClient();
            await client.ConnectAsync(host, config.GetValue("Scanner:Port", 3310), timeout.Token);
            await using var stream = client.GetStream();
            await stream.WriteAsync("zINSTREAM\0"u8.ToArray(), timeout.Token);
            const int chunkSize = 64 * 1024;
            var header = new byte[4];
            for (var offset = 0; offset < bytes.Length; offset += chunkSize)
            {
                var count = Math.Min(chunkSize, bytes.Length - offset);
                System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(header, count);
                await stream.WriteAsync(header, timeout.Token);
                await stream.WriteAsync(bytes.AsMemory(offset, count), timeout.Token);
            }
            Array.Clear(header); await stream.WriteAsync(header, timeout.Token);
            var response = new byte[1024]; var length = 0;
            while (length < response.Length)
            {
                var read = await stream.ReadAsync(response.AsMemory(length), timeout.Token);
                if (read == 0) break;
                length += read;
                if (response.AsSpan(0, length).Contains((byte)0)) break;
            }
            var end = Array.IndexOf(response, (byte)0, 0, length);
            if (end < 0) return null;
            var reply = Encoding.ASCII.GetString(response, 0, end);
            if (reply == "stream: OK") return true;
            if (reply.StartsWith("stream: ", StringComparison.Ordinal) && reply.EndsWith(" FOUND", StringComparison.Ordinal)) return false;
            return null;
        }
        catch (Exception ex) when (ex is SocketException or IOException or OperationCanceledException) { return null; }
    }

    private sealed record TranscriptRow(string Code, string Course, string Assessment, int MaximumMarks, int Marks, Guid Version);
    private sealed record VerificationInput(string Token, BotProof? Bot = null);
}

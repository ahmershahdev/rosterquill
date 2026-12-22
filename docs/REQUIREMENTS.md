# Rosterquill software requirements specification

## Purpose and scope

Rosterquill supports the staff and learners of one educational institute, including colleges and universities. The public website explains the system and verifies transcript codes. The authenticated web application manages academic and administrative records. Each deployment represents a single institute and uses a dedicated database.

The requirements below describe the implemented semester project. The campus-issued eProject brief and faculty assessment rubric remain separate inputs to final academic validation.

## Actors and use cases

| Actor | Primary use cases |
| --- | --- |
| Public visitor | Discover modules, read security and privacy information, verify a transcript code |
| Administrator | Manage institute structure, accounts, academic records, approvals available in the workspace, and audit reports |
| Admissions officer | Review applications, admit accepted applicants, manage student and enrollment records, upload eligible documents |
| Faculty | View assigned courses and enrolled students, manage attendance and draft marks |
| Student | View own profile, attendance, timetable, results, invoices, documents and submit service requests |
| Finance officer | Manage fee structures, invoices, discounts, sandbox payments and refunds |
| Auditor | Read authorized records and audit history |

```mermaid
flowchart LR
    Visitor[Public visitor] --> Verify([Verify transcript])
    Visitor --> Discover([Read public pages])
    Admin[Administrator] --> Accounts([Manage accounts and institute structure])
    Admissions[Admissions] --> Admit([Review and admit applicants])
    Admissions --> Documents([Upload PDF documents])
    Faculty[Faculty] --> Attendance([Record attendance and grades])
    Learner[Student] --> Portal([Read personal records and submit requests])
    Finance[Finance] --> Fees([Issue invoices and record sandbox receipts])
    Auditor[Auditor] --> Audit([Read audit history])
    Admin --> Audit
    Admin --> Publish([Moderate and publish grades])
    Publish --> Verify
```

## Functional requirements and acceptance evidence

| ID | Requirement | Acceptance test or evidence |
| --- | --- | --- |
| FR-01 | Authenticate active accounts, require first-use email verification with six-digit, ten-minute, single-use codes, validate sessions, restrict roles and row access, revoke sessions on relevant security changes | API authentication, local SMTP and pickup email suite, role projections, account isolation, session revocation and lockout suites |
| FR-02 | Maintain departments, programs, batches and accounts with valid, unique records and change versions | API role and stale-write checks, browser department create/find/edit/delete, account form |
| FR-03 | Accept an applicant and create one student in a valid batch; repeated admission returns the same admitted student | API admission and retries |
| FR-04 | Manage course eligibility, prerequisite, faculty assignment, enrollment capacity and timetable conflicts | API scheduling, enrollment and concurrency scenarios |
| FR-05 | Record attendance against enrolled students and show each learner their own attendance | API role scope and academic validation, student browser journey |
| FR-06 | Enter marks within assessment bounds, moderate and publish results, verify protected transcripts and invalidate older codes after changes | API grade moderation and transcript integrity |
| FR-07 | Issue invoices, apply discounts, record idempotent sandbox payments and bounded refunds | API receipt idempotency and balance bounds |
| FR-08 | Submit learner requests, handle responses, and show relevant notices | API student service workflow and role projections |
| FR-09 | Accept authorized static PDFs after type, size, structure and antivirus validation and provide scoped attachment downloads | API valid, corrupt, embedded-file, scanner signature, CSRF, role and scanner outage cases |
| FR-10 | Provide role-specific metrics, search, pagination, CSV export and audit trail | API role projections, concurrent clients and browser directory workflow |
| FR-11 | Provide twelve public pages and accessible light/dark appearance throughout public and authenticated surfaces | Browser public routes, theme preference, mobile navigation and layout tests |
| FR-12 | Support password changes, password strength feedback and an accessible password visibility control | API session/password cases and browser password control journey |

## Nonfunctional requirements

| ID | Requirement | Verification |
| --- | --- | --- |
| NFR-01 | Preserve data integrity under rejected validations, duplicate submissions and concurrent writes | SQL Server constraints, transactions, version checks and concurrent API cases |
| NFR-02 | Keep private records out of public pages, metadata, files and caches | API authorization, SEO, no-store headers and synthetic screenshots |
| NFR-03 | Use nonce-based CSP, antiforgery, origin validation, cookie/session protections, Google reCAPTCHA v3/v2 with honeypots, input limits and throttling | API negative tests, configured CAPTCHA fixture and browser fallback, resource size and quota checks |
| NFR-04 | Reproducible installation from pinned Node/.NET dependencies, migrations and synthetic data | Build, verification script, container configuration and operations guide |
| NFR-05 | Responsive interaction at phone, tablet and desktop widths, keyboard-operable controls and meaningful error states | Browser viewport matrix, theme and form checks |
| NFR-06 | Provide correct canonical metadata, structured data, robots and sitemap on indexable public pages | API public SEO and browser route checks |
| NFR-07 | Target measured branch coverage, service recovery and load verification for final release | Current measured results and remaining gates in [QUALITY.md](QUALITY.md) |

## Data flow diagram

```mermaid
flowchart TD
    Visitor[Public user] -->|Page request or verification code| Public[Public information and verification]
    User[Authorized institute user] -->|Credentials and actions| Auth[Authentication and access policy]
    Auth -->|Authenticated request| Academic[Academic workflows]
    Auth -->|Authenticated request| Finance[Finance workflows]
    Auth -->|Authenticated request| Service[Student services]
    Auth -->|Authorized PDF| Ingest[Document validation]
    Ingest -->|Untrusted PDF stream| AV[ClamAV]
    AV -->|Verdict| Ingest
    Academic -->|Scoped records and transactions| DB[(SQL Server)]
    Finance -->|Invoice and receipt transactions| DB
    Service -->|Requests and notices| DB
    Ingest -->|Verified static PDF only| DB
    Auth -->|Account and session checks| DB
    Public -->|Limited transcript verification| DB
    DB -->|Scoped response| User
    Public -->|Public content or verification result| Visitor
```

## Document submission sequence

```mermaid
sequenceDiagram
    actor Officer as Admissions officer
    participant App as Angular workspace
    participant API as ASP.NET Core
    participant Scanner as ClamAV
    participant DB as SQL Server
    Officer->>App: Select student and PDF
    App->>API: Multipart upload with CSRF token
    API->>API: Authorize, limit and validate file
    API->>DB: Check student exists
    API->>Scanner: Stream file for scan
    alt Scanner reports signature, error or unavailable
        API-->>App: Reject or temporarily pause upload
    else Complete clean verdict
        API->>API: Strict PDF parsing and static content checks
        alt Invalid or active-content PDF
            API-->>App: Reject upload
        else Eligible PDF
            API->>DB: Store document and audit event atomically
            API-->>App: Confirm saved document
        end
    end
```

## Logical database dictionary

All business records use GUID identifiers, UTC creation/update timestamps and a concurrency version. The account and session tables have their own lifecycle fields. SQL Server migrations contain the exact types, indexes and constraints.

| Entity | Principal fields and relationships |
| --- | --- |
| Account | Name, email and normalized unique email, password hash, verified-email timestamp, role, optional linked student, active state, security stamp, failed attempts, lockout and version |
| AccountSession | Account FK and expiry |
| EmailCodeChallenge | Unique account FK and challenge ID, security stamp, protected code digest, issue/expiry timestamps, resend window, send and failed-attempt counters and concurrency version |
| Department | Unique code, name, description |
| ProgramRecord | Code, name, department FK and duration |
| Batch | Name, program FK, start and end dates |
| Applicant | Name, email, phone, program FK, review status, notes and optional admitted student FK |
| StudentRecord | Unique student number, contact and guardian information, batch FK, status and admission date |
| Course | Code, name, program FK, optional faculty account and prerequisite course FKs, capacity and credits |
| Enrollment | Student and course FKs, status and unique enrollment pair |
| Timetable | Course FK, room, day, start and end times |
| Attendance | Enrollment FK, day, status and notes; unique attendance per enrollment and date |
| Assessment | Course FK, name, day, maximum marks and status |
| Grade | Assessment and enrollment FKs, marks, moderation state, feedback and unique assessment/enrollment pair |
| FeeStructure | Program FK, name and amount |
| Invoice | Student and fee structure FKs, description, due date, discount, amount, paid amount and status |
| Receipt | Invoice FK, amount, unique reference and payment/refund kind |
| StudentRequest | Student FK, subject, message, state and response |
| Notice | Title, message, role audience and expiration |
| StudentDocument | Student FK, safe display name, length and protected PDF bytes |
| AuditEvent | Actor identifier and label, operation, resource type and resource identifier |

See [architecture and ERD](ARCHITECTURE.md), [security controls](SECURITY-ENGINEERING.md), [verification results](QUALITY.md) and [completion audit](COMPLETION.md).

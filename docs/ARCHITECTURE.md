# Architecture and logical ERD

Admissions, students, courses, attendance, examination results, fee billing and institute operations.

Aptech 3rd Semester (HDSE-I); local assessment delivery.

## Stack

C#, ASP.NET Core MVC/Web API, Angular, TypeScript, Entity Framework Core, SQL Server

The implementation is split into an Angular client and an ASP.NET Core host. The host serves informational HTML, fingerprinted Angular assets and same-origin JSON APIs. EF Core uses SQL Server and portable SQLite for the local demonstration. Transcript verification is available through a protected-code workflow. A private local email inbox receives account activation codes.

```mermaid
flowchart TD
    U[Student / role-based demo users] --> C[Angular TypeScript interface]
    C --> A[ASP.NET Core application]
    A --> D[Authorization and domain services]
    D --> B[SQL Server]
    D --> J[ClamAV PDF scanner]
    J --> D
    A --> M[Local Mailpit or pickup mailbox]
    D --> O[Redacted audit and useful metrics]
```

```mermaid
erDiagram
    DEPARTMENT ||--o{ PROGRAM : offers
    PROGRAM ||--o{ BATCH : schedules
    BATCH ||--o{ STUDENT : groups
    PROGRAM ||--o{ APPLICANT : receives
    APPLICANT o|--o| STUDENT : admits
    PROGRAM ||--o{ COURSE : contains
    ACCOUNT o|--o{ COURSE : teaches
    STUDENT ||--o{ ENROLLMENT : registers
    COURSE ||--o{ ENROLLMENT : accepts
    ENROLLMENT ||--o{ ATTENDANCE : records
    COURSE ||--o{ TIMETABLE : schedules
    COURSE ||--o{ ASSESSMENT : evaluates
    ASSESSMENT ||--o{ GRADE : contains
    ENROLLMENT ||--o{ GRADE : earns
    PROGRAM ||--o{ FEE_STRUCTURE : defines
    FEE_STRUCTURE ||--o{ INVOICE : prices
    STUDENT ||--o{ INVOICE : billed
    INVOICE ||--o{ RECEIPT : reconciles
    STUDENT ||--o{ STUDENT_REQUEST : submits
    STUDENT ||--o{ DOCUMENT : owns
    STUDENT o|--o| ACCOUNT : accesses
    ACCOUNT ||--o{ ACCOUNT_SESSION : authenticates
    ACCOUNT ||--o| EMAIL_CHALLENGE : verifies
```

## Engineering decisions

- `Models.cs` defines entities, relationships, unique constraints, numeric bounds and version fields. `Migrations/` contains the SQL Server schema history. The institute label is configured by the product instance; one instance represents a single institute.
- `AuthEndpoints.cs` manages account provisioning, password hashing, cookie sessions, password changes and logout. `EmailVerification.cs` verifies new/changed email addresses using protected, expiring, single-use challenges and a local message transport. Each authenticated request validates an active verified account, session expiry and security stamp. Account access changes revoke existing sessions.
- `DataEndpoints.cs` declares the role requirements for each resource; `DomainService.cs` applies row-level scope, validation and transactional CRUD. `WorkflowEndpoints.cs` implements admission, receipt and refund recording, safe document uploads, and protected transcript verification.
- The Angular workspace uses client-side routes, server-verified sign-in, reusable typed resource forms and role-filtered navigation. Each mutation reloads relevant records and relation labels; protected data has no persistent frontend cache.

- Keep authentication, business policies, validation, data access and presentation boundaries explicit. Model access for Institute administrator, admissions officer, faculty, student, finance officer, auditor. Verify all protected operations on the backend/rules independently of frontend UI.
- Maintain API/schema/contracts, migrations/fixtures or Firebase rule emulator configs, deterministic sample data, offline/error behavior and documented data invariants. Demonstrate concurrency, idempotency, input validation, secure uploads and reproducible local setup.
- Use scoped public data only at publication and no real classmates, institute records, exam grades, credentials or real payments. Use synthetic demo data and original assets.
- Document DFD, use-cases, data dictionary, module boundaries and environment/toolchain in M1. Update diagrams and technical report in M10.

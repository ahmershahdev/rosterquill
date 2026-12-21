# Proposed architecture and logical ERD

Admissions, students, courses, attendance, examination results, fee billing and institute operations.

Aptech 3rd Semester (HDSE-I); planned release 2027-01-25.

## Stack

C#, ASP.NET Core MVC/Web API, Angular, TypeScript, Entity Framework Core, SQL Server

The architecture is planned, to be refined in M1 and updated to actual implementation at final review.

```mermaid
flowchart TD
    U[Student / role-based demo users] --> C[Angular TypeScript interface]
    C --> A[ASP.NET Core application]
    A --> D[Authorization and domain services]
    D --> B[SQL Server]
    D --> J[Controlled background work / integrations]
    J --> D
    D --> O[Redacted audit and useful metrics]
```

```mermaid
erDiagram
    INSTITUTE ||--o{ DEPARTMENT : contains
    DEPARTMENT ||--o{ PROGRAM : offers
    PROGRAM ||--o{ COURSE : contains
    STUDENT ||--o{ ENROLLMENT : registers
    COURSE ||--o{ ENROLLMENT : accepts
    ENROLLMENT ||--o{ ATTENDANCE : records
    ENROLLMENT ||--o{ GRADE : earns
    STUDENT ||--o{ INVOICE : billed
```

## Engineering decisions

- Keep authentication, business policies, validation, data access and presentation boundaries explicit. Model access for Institute administrator, admissions officer, faculty, student, finance officer, auditor. Verify all protected operations on the backend/rules independently of frontend UI.
- Maintain API/schema/contracts, migrations/fixtures or Firebase rule emulator configs, deterministic sample data, offline/error behavior and documented data invariants. Demonstrate concurrency, idempotency, input validation, secure uploads and reproducible local setup.
- Use scoped public data only at publication and no real classmates, institute records, exam grades, credentials or real payments. Use synthetic demo data and original assets.
- Document DFD, use-cases, data dictionary, module boundaries and environment/toolchain in M1. Update diagrams and technical report in M10.

# Architecture and data model

Rosterquill uses a single ASP.NET Core host serving an Angular workspace, server-rendered information pages and JSON APIs. The host owns dependency injection, identity validation, request limits, domain policies and database transactions. The browser never connects directly to the database.

```mermaid
flowchart TD
  Browser["Local browser"] --> Web["Public HTML and Angular workspace"]
  Web --> API["ASP.NET Core JSON API"]
  API --> Controls["Antiforgery · rate limits · authorization"]
  Controls --> Domain["Application and domain services"]
  Domain --> EF["EF Core"]
  EF --> DB[("SQL Server / SQLite")]
  Domain --> Scanner["ClamAV"]
  Controls --> Mail["Mailpit / local pickup"]
  Domain --> Audit["Audit events"]
  Audit --> DB
```

| Layer | Implementation |
| --- | --- |
| Presentation | Angular 20, TypeScript, reactive forms, server-rendered HTML |
| HTTP and application | ASP.NET Core 10, C#, dependency injection and scoped domain services |
| Persistence | EF Core 10, SQL Server 2022 with migrations; SQLite for portable development |
| Local supporting services | ClamAV for eligible PDF files and Mailpit for verification codes |
| Authentication | Protected cookies, server-side sessions and password hashing |
| Tests | Node API integration fixtures, SQL Server/SQLite, Playwright and local SMTP |

## Logical ERD

```mermaid
erDiagram
  DEPARTMENT ||--o{ PROGRAM : offers
  PROGRAM ||--o{ BATCH : schedules
  BATCH ||--o{ STUDENT : groups
  PROGRAM ||--o{ APPLICANT : receives
  APPLICANT o|--o| STUDENT : admits
  PROGRAM ||--o{ COURSE : contains
  ACCOUNT o|--o{ COURSE : teaches
  COURSE o|--o{ COURSE : prerequisite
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

Independent notice and audit tables support communication and durable history. Database foreign keys, uniqueness and check constraints enforce relational integrity. Authored service logic handles rules such as capacity, payment bounds and grade publication.

See the [detailed architecture](../ARCHITECTURE.md) and [requirements and logical data dictionary](../REQUIREMENTS.md).

[Home](Home.md)

<div align="center">
  <img src="server/Rosterquill/wwwroot/favicon.svg" width="88" height="88" alt="Rosterquill open-book and quill logo">
  <h1>Rosterquill</h1>
  <p><strong>Good education. Better organized.</strong></p>
  <p>Institute management system · Aptech ACCP/ADSE Semester 3 (HDSE I) eProject candidate</p>
  <p>
    <a href="#screenshots">Screenshots</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="#quick-start">Local setup</a> ·
    <a href="https://github.com/ahmershahdev/rosterquill/wiki">Project wiki</a> ·
    <a href="https://github.com/ahmershahdev/rosterquill/releases">Releases</a> ·
    <a href="docs/QUALITY.md">Verification</a>
  </p>
</div>

Rosterquill is an original full-stack web application for universities and educational institutes. It brings admissions, academic records, course allocation, attendance, assessments, fee accounting and student services into one responsive, access-controlled workspace.

It includes a twelve-page informational website and a separate authenticated Angular workspace for six institute roles. The semester project is designed to run locally with synthetic records, a local email inbox and a private document scanner.

## Screenshots

| Public homepage | Email verification |
| :---: | :---: |
| <img src="docs/screenshots/landing.jpg" width="500" alt="Rosterquill homepage with the original library artwork and platform navigation"> | <img src="docs/screenshots/email-verification.jpg" width="500" alt="Six-digit email verification form with expiry timer and local inbox"> |
| **Administrator overview** | **Student directory** |
| <img src="docs/screenshots/overview.jpg" width="500" alt="Administrator dashboard with academic metrics, attendance and timetable"> | <img src="docs/screenshots/students.jpg" width="500" alt="Searchable student records and role-scoped management actions"> |

[Dark homepage](docs/screenshots/landing-dark.jpg) · [Dark workspace](docs/screenshots/overview-dark.jpg) · [Mobile homepage](docs/screenshots/landing-mobile.jpg) · [Mobile email verification](docs/screenshots/email-verification-mobile.jpg) · [Mobile student portal](docs/screenshots/student-mobile.jpg) · [All previews](docs/screenshots/)

## Portfolio showcase

The dedicated portfolio exhibit documents the real local application and its engineering decisions. Its media and writing are prepared in the portfolio repositories for publication. The links below will become available when those portfolio changes are deployed.

| Resource | Material |
| --- | --- |
| [Project page](https://ahmershah.dev/projects/rosterquill) | Full screenshot gallery, logical ERD, architecture, technology stack and verification evidence |
| [Narrated walkthrough (2:36)](https://ahmershah.dev/projects/rosterquill/walkthrough-720.mp4) | Nine scenes from the actual application and its technical diagrams, with [English captions](https://ahmershah.dev/projects/rosterquill/walkthrough.vtt) |
| [Case study](https://ahmershah.dev/blogs/rosterquill-case-study-building-an-institute-management-workspace) | Nine-minute explanation of the academic scope, design, role workflows and implementation |
| [Engineering article](https://ahmershah.dev/blogs/rosterquill-keeping-academic-records-consistent) | Eight-minute discussion of concurrency, relational integrity, verification, cache policies and security |
| [Static portfolio mirror](https://ahmershahdev.github.io/ahmershahdev/projects/rosterquill/) | Standalone project page, screenshots, narrated video and both articles |

## Academic context

Rosterquill is an independently developed project intended for the third-semester eProject in Aptech's ACCP/ADSE pathway. Aptech Pakistan's published curriculum identifies **HDSE I (Higher Diploma in Software Engineering)** as the semester following CPISM and DISM, with SQL Server, C#, Angular, TypeScript and ASP.NET Core web development as its core modules. Development began in December 2026, ahead of the intended assessment. Formal scope and submission remain subject to campus requirements.

| | |
| --- | --- |
| Institute | Aptech Computer Education |
| Academic stage | ACCP/ADSE pathway · Semester 3 · HDSE I |
| Project | Semester eProject / FYP candidate, educational institute management |
| Delivery | Local browser-based application with SQL Server and private services |
| Assessment target | 25 January 2027, subject to campus assessment |

The first private release candidate is `v1.0.0-rc.1`. Review its [release notes](https://github.com/ahmershahdev/rosterquill/releases) and [changelog](CHANGELOG.md). The versioned container package supports local execution with the existing Docker Compose services. See [package installation](docs/OPERATIONS.md#private-release-package).

## Platform capabilities

| Module | Workflows |
| --- | --- |
| Admissions | Applicant review, batch admission, student and guardian records, scanned PDF documents |
| Institute setup | Departments, academic programs, batches, courses and faculty assignments |
| Academics | Capacity-aware course enrollment, prerequisites, classroom scheduling and attendance |
| Results | Assessments, grade moderation, published outcomes and verifiable transcripts |
| Finance | Fee structures, discounts, invoices, sandbox receipts, refunds and balances |
| Student services | Student requests, staff responses and targeted notices |
| Administration | Role-scoped accounts, email verification, overview metrics, searchable records, CSV exports and audit history |

Accounts are provisioned for administrators, admissions staff, faculty, students, finance staff and auditors. Server-side role and record permissions protect each workflow.

## Technology stack

| Layer | Technology |
| --- | --- |
| Web interface | Angular 20, TypeScript, HTML, CSS, reactive forms and persistent light/dark appearance |
| Application host | C#, ASP.NET Core 10 and minimal Web APIs |
| Data access | Entity Framework Core 10 with migrations, optimistic concurrency and transactions |
| Database | SQL Server 2022; SQLite for portable local development |
| Identity | ASP.NET Core cookie authentication, password hashing, Data Protection and local email verification |
| Supporting services | ClamAV file scanning and Mailpit SMTP capture |
| Quality | Node integration tests, Playwright, GitHub Actions and dependency/secret scanning |
| Local deployment | .NET SDK, Node.js, Docker Compose and PowerShell runners |

## Architecture

```mermaid
flowchart TD
    User["Local browser / institute user"]
    User --> Public["12 server-rendered information pages"]
    User --> Workspace["Angular workspace"]
    Public --> Host["ASP.NET Core host"]
    Workspace --> Api["Same-origin JSON API"]
    Api --> Security["CSRF, origin checks, rate limits and session authorization"]
    Security --> Domain["Role-scoped domain workflows"]
    Domain --> EF["Entity Framework Core"]
    EF --> SQL[("SQL Server / SQLite")]
    Domain --> Scan["Private ClamAV scanner"]
    Security --> Mail["Local Mailpit or .eml pickup"]
    Domain --> Audit["Transactional audit records"]
    Audit --> SQL
```

The application and information pages share one origin, so API requests, antiforgery tokens and session cookies stay within the local host. The API validates permissions independently of client-side navigation. Credential and email verification changes, admissions, enrollment capacity and fee operations are protected against conflicting writes.

### Entity relationship diagram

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
    ASSESSMENT ||--o{ GRADE : has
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

Notices and audit events complete the logical model. Audit rows preserve historical actor and resource identifiers. The [architecture and data model](docs/ARCHITECTURE.md) and [requirements](docs/REQUIREMENTS.md) provide additional relationships, data flows and sequence diagrams.

## Security, caching and reliability

| Control | Implementation |
| --- | --- |
| Email verification | Cryptographically generated six-digit code, 10-minute expiry, five attempts, 60-second resend delay, protected digest and atomic single use |
| Authentication | Password hashing, secure cookie policy, account lockout, session checks, revocation and backend permissions |
| Bot protection | Server-side honeypot; configurable Google reCAPTCHA v3 with v2 fallback when registered credentials are available |
| Request security | Antiforgery tokens, same-origin validation, fresh nonce CSP, bounded bodies and headers, connection/time limits and layered quotas |
| Data integrity | Parameterized EF queries, relational constraints, serializable transactions, optimistic versions and idempotent admissions and receipts |
| File safety | PDF allowlist, structural parsing, size/page limits, embedded-content rejection, local ClamAV scanning and fail-closed uploads |
| Cache invalidation | Content-fingerprinted Angular bundles and public CSS; ETag revalidation, fresh resource/lookup reads after mutations, generation guards against stale responses |
| Compression | **Brotli and gzip** negotiated for eligible public responses and static assets; confirmed in live HTTP checks |
| Private responses | Authentication, protected API data and workspace HTML use no-store; sensitive workspace HTML and API responses remain uncompressed |
| Recovery | SQL Server checksum-verified backup and isolated restore, plus in-place legacy SQLite schema upgrade verified against a copied database |

Hashed frontend bundles use `Cache-Control: public, max-age=31536000, immutable`. Public HTML revalidates and the shared theme/security scripts revalidate on each request. Conditional asset requests return HTTP 304 with matching ETags. The configured canonical metadata, JSON-LD, breadcrumbs, sitemap, robots and llms files remain available in the local demo.

## Quick start

### Windows · portable SQLite

Install Node.js 22 (22.12 or later) and the .NET 10 SDK. Run from the repository root.

```powershell
.\scripts\dev.ps1
```

Open [the local application](http://127.0.0.1:5080). The development runner builds both layers, creates the portable database and seeds synthetic demonstration records. The generated demo password is stored privately in `.local/demo-password.txt`.

### Local SQL Server, scanner and SMTP inbox

The Docker Compose stack runs SQL Server 2022, ClamAV, Mailpit and the application on the local machine.

```powershell
Copy-Item .env.example .env
```

Supply the two local passwords in the ignored `.env` file, then start the stack.

```sh
docker compose up --build
```

- [Rosterquill workspace](http://127.0.0.1:5080)
- [Local Mailpit inbox](http://127.0.0.1:8025)
- SQL Server and scanner ports bind to the local machine. The scanner pauses document uploads while unavailable.

For a host-run application with an existing local SQL Server, supply `ConnectionStrings__Rosterquill` or the private `.local/sql-connection.txt` and use `.\scripts\dev.ps1 -SqlServer`. Add `-Mailpit` when the local SMTP capture service is running. See [local operations](docs/OPERATIONS.md) for configuration, migration and backup instructions.

### Demonstration accounts

All fixture accounts use the generated local demo password. Six standard accounts are preverified; the seventh exercises email verification.

| Account | Role |
| --- | --- |
| `admin@rosterquill.test` | Administrator |
| `admissions@rosterquill.test` | Admissions |
| `faculty@rosterquill.test` | Faculty |
| `student@rosterquill.test` | Student |
| `finance@rosterquill.test` | Finance |
| `auditor@rosterquill.test` | Auditor |
| `email-verification@rosterquill.test` | First-time verification demo |

The portable runner writes verification messages as private `.eml` files in `.local/mailbox`. Mailpit captures the same messages through local SMTP. New or changed account email addresses require verification before workspace access. No external delivery service or live CAPTCHA credentials are required for the local demonstration.

## Verification

```powershell
.\scripts\verify.ps1
.\scripts\verify.ps1 -Browser
.\scripts\verify.ps1 -Captcha -Browser -Port 5083
.\scripts\verify.ps1 -Email -Browser -Port 5084
.\scripts\verify.ps1 -Stress -Port 5086
```

Install Chromium with `npm run browser:install` inside `client` before browser testing. Use `-SqlServer` with an isolated SQL Server connection for API integration or stress verification and `-Mailpit` for local SMTP delivery tests. The stress suite checks paced load, a sustained phase, overload throttling and recovery on a separate loopback fixture. The security fixtures use synthetic credentials and a loopback CAPTCHA provider.

| Latest recorded verification | Result |
| --- | --- |
| SQLite integration | 11/11 passed |
| SQL Server integration | 11/11 passed, including live ClamAV scanning |
| Chromium ordinary journeys | 6/6 passed after the email-verification changes |
| Email challenge suite | 2/2 API cases and 1/1 local SMTP browser journey passed |
| CAPTCHA security fixture | 2/2 API cases and 1/1 configured browser journey passed |
| Concurrent clients | 5/5 and 10/10 successful in both database providers |
| Sustained load and spike | 420 successful paced requests per provider, 160-request spikes with HTTP 200/429, and successful recovery |
| Docker release smoke | Private container image built, booted, checked and pulled successfully |
| Local backup and upgrade | SQL Server backup/restore and legacy SQLite migration verified |
| HTTP cache negotiation | gzip, Brotli, immutable assets, matching fingerprint and conditional 304 verified |

See [verification results](docs/QUALITY.md) and [completion audit](docs/COMPLETION.md). Formal assessment, instrumented branch-coverage targets and the remaining advanced academic workflows are tracked there.

## Repository and documentation

```text
client/                   Angular workspace, browser journeys and styles
server/Rosterquill/       C# API, domain policies, database migrations and public website
tests/                    Integration, stress, concurrency, CAPTCHA and email fixtures
docs/                     Requirements, engineering guides and actual screenshots
docs/wiki/                PR-reviewed wiki pages and navigation
scripts/                  Local startup, verification and wiki synchronization
.github/workflows/        Build, verification and repository security checks
```

| Documentation | Contents |
| --- | --- |
| [GitHub Wiki](https://github.com/ahmershahdev/rosterquill/wiki) | Guided local setup, feature map, architecture, security and assessment evidence |
| [Wiki source](docs/wiki/README.md) | Versioned pages and publication instructions, reviewed through pull requests |
| [Requirements](docs/REQUIREMENTS.md) | SRS, DFD, use cases, sequences and logical data dictionary |
| [Local operations](docs/OPERATIONS.md) | Configuration, private email, scanning, caching and database recovery |
| [Security engineering](docs/SECURITY-ENGINEERING.md) | Trust boundaries, request limits, CAPTCHA, email verification and record integrity |
| [Semester roadmap](docs/ROADMAP.md) | Milestones and workstreams |
| [Submission](docs/SUBMISSION.md) | Local academic submission checklist and evidence |

Contributions are reviewed through pull requests. The repository remains private and uses independently created code, original branding, locally licensed font files and synthetic institute data.

[Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Apache-2.0 license](LICENSE)

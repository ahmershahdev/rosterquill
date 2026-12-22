# Rosterquill — Aptech 3rd semester roadmap

**Term:** HDSE-I. **Academic target:** 2027-01-25. The project is demonstrated locally without public application hosting. Each milestone tracks two scoped workstreams, and intermediate dates depend on the campus project schedule and progress.

Implementation evidence and the current disposition of every milestone are recorded in [the completion audit](COMPLETION.md).

## M1 - Academic eProject requirements, architecture and research

- [ ] Review the assigned Aptech semester eProject brief and faculty rubric. Confirm requirements, original user journeys, roles and academic deliverables (SRS, DFD, UML/ERD, test matrix, demo and presentation). Research at least three relevant product design examples and use original design.
- [x] Establish pinned stack toolchain, modular architecture, API and data model, threat model, local fixtures, documentation and CI. Plan public date without changing private repo access. Stack: C#, ASP.NET Core MVC/Web API, Angular, TypeScript, Entity Framework Core, SQL Server.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M2 - Secure platform, data model and development foundation

- [ ] Implement authentication/verified unique email and disposable-domain policy where accounts exist, password and MFA where appropriate, role/object-level access, secure session lifecycle, typed validation, migrations and seeds.
- [x] Initialize secure APIs and stack-specific access rules, CSRF/CSP for web surfaces, rate limits/throttling, audit trail, idempotency, safe uploads and quarantine, secure secrets, test harness and reproducible local development.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M3 - Institute setup, admissions and student records

- [x] Departments, programs, batches, applicants and application review, student admission, enrollment status and secure document uploads.
- [x] Role-scoped student profiles, guardian/contact information, course allocation, enrollment confirmation and admission reports.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M4 - Academic management and attendance

- [x] Course catalogue, prerequisites, faculty assignments, timetable and classroom scheduling, enrollment capacity and conflicts.
- [ ] Attendance entry, leave and corrections, student portal, faculty and department views, attendance summaries.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M5 - Examinations, results and student services

- [x] Exam schedule, assessments, gradebook, moderated corrections, report card/transcript and signed document verification.
- [x] Student requests, feedback and communication, notices and staff workflows, audit and role permissions.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M6 - Fees, finance and administration

- [ ] Fee structures, discounts/scholarships, invoices, sandbox receipts/refunds, ledger/arrears and finance reconciliation.
- [ ] Institute admin dashboard, reports, exports, staff workload and academic/finance approvals, audit history.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M7 - .NET and SQL Server engineering

- [x] EF Core model/migrations, normalized SQL Server relations, constraints, indexes, parameterized queries, transactions and concurrency.
- [ ] Angular TypeScript typed forms, routing and role guards, API contracts, dependency injection, OOP and measured SQL/report performance.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M8 - Design, security and reliability

- [ ] Complete original responsive/mobile design, purposeful interaction, dark/light themes, accessibility, loading/error/404/offline and recovery states. Public-page SEO, canonical slugs, JSON-LD, breadcrumbs, cache invalidation, gzip/Brotli, safe llms files where website is applicable.
- [ ] Review ASVS/MASVS as relevant, unauthorized access, injection, replay, race, corrupt/malicious file handling and scanner fail-closed, throttling and abuse, dependency/secret/container scans, logs, recovery and domain-specific risk. Student records and assessment privacy, unauthorized grade alteration and fee records, credential abuse, SQL injection, concurrent enrollment, malicious uploads and signed transcript integrity.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M9 - Full branch coverage, E2E and concurrent stress verification

- [ ] Require 100% first-party branch coverage across authored layers, with transparent generated/vendor-only exclusions and explicit uncovered-tool limitations. Gate authored C# using Coverlet branch metrics from xUnit/NUnit, TypeScript/Angular branch coverage using supported JS instrumentation, API integration and SQL Server actual dialect, constraints, transactions and queries. Maintain role/task-to-test matrix, unit/integration/property tests and Playwright for browser/native E2E for mobile.
- [ ] Run complete role-based journeys with 5 then 10 independent concurrent local users/clients, including competing writes, failures and reconnect. Run smoke, load/stress/spike/soak tests, Docker/emulator service recovery, fix defects, add regressions and rerun. Record actual results.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M10 - Aptech submission, final verification and local delivery

- [ ] Complete institute-required SRS, DFD/ERD/UML, test reports, exact setup/demo guide, presentation deck and submission artifacts where specified. Re-run full CI, coverage, E2E/native, 5/10 users, security, backups and stress tests after fixes. Document measured results and final assessment date.
- [ ] Finalize original logo, actual 2x2 or 3x3 screenshot grid with captions/alt text, accurate tech stack/architecture diagrams and README/wiki, llms files and release notes. The assessed application is delivered locally, including a private email inbox. Repository visibility remains private unless separately authorized by the owner.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.


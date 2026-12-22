# Rosterquill roadmap

**Academic stage:** HDSE I (Semester 3). **Target assessment:** 25 January 2027, subject to campus requirements. **Current delivery:** private `v1.0.0-rc.1` local release candidate.

The original ten GitHub milestone issues were broad planning tickets. This versioned roadmap preserves their implemented scope and outstanding requirements. The [completion audit](COMPLETION.md), [requirements](REQUIREMENTS.md) and [verification results](QUALITY.md) provide supporting evidence. The local release and formal academic acceptance have distinct completion criteria.

## M1 — Academic requirements, design and architecture

- [x] Document the intended project scope, roles, original interface design, pinned stack, SRS, DFD, use-case/sequence diagrams, logical ERD, data dictionary, fixtures and CI.
- [ ] Confirm the campus brief, faculty rubric, report format and any prescribed design-reference research.

## M2 — Secure platform and identity

- [x] Implement unique account emails, local single-use email verification, password hashing, session revocation, role and record permissions, typed validation, migrations, antiforgery, nonce CSP, throttling, audit, idempotency and safe uploads.
- [ ] Assess external email delivery, live Google CAPTCHA keys, disposable-domain filtering and additional MFA only if a future deployment requires them.

## M3 — Institute setup, admissions and records

- [x] Implement departments, programs, batches, applications, admission review, student profiles, guardians, secure PDF uploads, course allocation and CSV exports. Verify admission retries and record isolation.

## M4 — Academics and attendance

- [x] Implement course catalogue, prerequisites, faculty allocation, capacity, timetable, attendance entry/correction and role-scoped views. Verify concurrent enrollment.
- [ ] Extend the local candidate with separate leave approval and departmental reporting when required by the assessed scope.

## M5 — Results and student services

- [x] Implement assessment schedules, grade moderation, published transcripts, verification, student requests, staff responses and notices. Verify access, grade and transcript integrity.

## M6 — Fees, finance and administration

- [x] Implement fee structures, invoice discounts, sandbox receipts/refunds, balances, dashboards, CSV exports and transactional audit records. Verify competing receipt requests.
- [ ] Extend with dedicated scholarship workflows, reconciliation reports, staff workload views and formal multi-stage approvals when required by the assessed scope.

## M7 — .NET and SQL Server engineering

- [x] Implement EF Core migrations, constraints, indexes, parameterized queries, transactions, optimistic concurrency, Angular typed forms and routing, server policies and API integration tests.
- [ ] Measure dedicated SQL reporting benchmarks and document query-level performance under representative synthetic datasets.

## M8 — Design, security and reliability

- [x] Deliver original branding, responsive light/dark pages, accessible controls, meaningful navigation, SEO, structured data, cache invalidation, gzip/Brotli, security controls, scanner fail-closed behavior, dependency audits, Git history secret scanning and static analysis.
- [ ] Complete formal WCAG/ASVS review, full container vulnerability audit, accessibility device certification and broader service recovery exercises.

## M9 — Test coverage and stress verification

- [x] Verify SQLite and SQL Server API integration, Chromium/Firefox/WebKit browser journeys, local email and configured CAPTCHA, concurrency with five and ten independent clients, bounded sustained load, overload spike, rate-limit recovery, backup/restore and database upgrade.
- [ ] Instrument first-party C# and TypeScript branch coverage and report measured coverage against the 100% academic target, with explicit generated/vendor exclusions and tool limits.
- [ ] Run longer-duration, representative-volume load/soak, network impairment, process restart and service-outage tests. Record resource usage, latency, errors and data invariants.

## M10 — Local academic submission

- [x] Prepare branded screenshots, README/Wiki, architecture and ERD, technical documentation, local demo, source release and reproducible versioned package workflow. Preserve repository privacy and synthetic records.
- [ ] Complete the campus-format report, presentation, required final verification evidence, formal faculty assessment and actual submission outcome.

The repository and packages remain private. See the [submission checklist](SUBMISSION.md) for the pending academic acceptance items.

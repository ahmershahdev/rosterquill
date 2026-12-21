# Semester project verification

Aptech 3rd semester (HDSE-I) · Target 2027-01-25.

## Test plan and release gates

- Build a requirements-to-test matrix against the assigned campus project brief. Map every supported user role, screen, endpoint, business workflow, failure path and unauthorized operation.
- Test tools: xUnit/NUnit, EF Core integration against SQL Server containers, Angular unit/component tests, .NET and TypeScript branch coverage, API tests, Playwright, k6 and Docker Compose.
- Require 100% measurable first-party branch coverage as a target and final release gate. Gate authored C# using Coverlet branch metrics from xUnit/NUnit, TypeScript/Angular branch coverage using supported JS instrumentation, API integration and SQL Server actual dialect, constraints, transactions and queries. Include meaningful assertions, negative/exception cases, documented generated/vendor-only exclusions, and separate validation of uninstrumented native/database paths. Do not claim metrics until measured.
- Use unit, integration, contract, component, E2E, accessibility and visual tests. Run Playwright for browser screens in Chromium/Firefox/WebKit and native Flutter integration/device tests when applicable. Validate permission denial, responsive and low-network/error/offline states, loading/empty and revalidation.
- Execute complete task and role workflows with five then ten independent concurrent local clients, actual backend/database/emulator, deterministic synthetic seed and competing-operation barriers. Exercise transaction races, duplicates, retries, concurrency, stale edits, permission changes, and post-run data invariants.
- Run Docker-backed or emulator-compatible local smoke, baseline load (5/10 users), ramped stress, spike, soak and recovery tests with k6 or relevant local harness. Record actual p50/p95/p99, error rates, resource use, queue lag and data consistency. Simulate service outage, process restart, backup/restore and clean clone.
- Record each failure and repro, fix root cause, add regression case and rerun suite. Verify security controls, request validation, auth, role scopes, CSRF/CSP where browser applies, injection, abuse limits, malicious/corrupt upload fixtures, secret scanning and prompt-injection controls for AI when used.
- Include authentic project screenshots, test table (expected, actual, pass/fail), SRS traceability, benchmark results and verified clean setup in report. Retain private assessment material separately.

## User journey

Registrar admits a student and allocates course, faculty marks attendance and grades, finance issues and reconciles virtual fee receipt, learner views attendance/results, administrator exports and audits. Concurrent admissions, course capacity and grade changes must preserve integrity.

## Domain risks

Student records and assessment privacy, unauthorized grade alteration and fee records, credential abuse, SQL injection, concurrent enrollment, malicious uploads and signed transcript integrity.

## Completion

M9/M10 require actual measured results, zero unresolved release-blocking errors and reproducible demo. Verify private repo contents and assessment constraints before planned publication. 

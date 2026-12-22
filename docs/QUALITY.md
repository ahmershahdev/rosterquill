# Semester project verification

Aptech 3rd semester (HDSE-I) · Target 2027-01-25.

## Verified implementation — 22 December 2026

The Angular production build and ASP.NET Core build completed successfully. The automated suites ran against independent synthetic databases using the local .NET 10.0.405 SDK and Node.js 22.19.0. The SQL Server run used the official SQL Server 2022 container and an operational ClamAV scanner.

| Verification | Result |
| --- | --- |
| SQLite API integration | 11 test cases passed, zero failures |
| SQL Server API integration | 11 test cases passed, zero failures |
| Chromium browser journeys | 6 passed, zero failures |
| Firefox browser journeys | 6 passed, zero failures |
| WebKit browser journeys | All 6 passed across two runs. Five passed initially; the full appearance and viewport matrix exceeded its 150-second test budget and passed the retry against the published SQL Server demo in 3.6 minutes with an expanded timeout. |
| SQL Server schema model | No pending model changes after migrations |
| npm audit | Zero reported vulnerabilities, including development dependencies |
| NuGet transitive vulnerability audit | Zero reported vulnerable packages |
| Release publish | ASP.NET Core Release publish completed; updated published SQL Server demo started on port 5080 with migrations current. Home, sign-in, sitemap, solo artwork and theme script returned HTTP 200; retired portrait URL returned HTTP 404. |
| PDF scanning | Clean PDF stored and downloaded; wrong MIME, oversize, malformed, active-action and embedded-file PDFs rejected; actual PDF containing the harmless EICAR signature rejected by ClamAV through the upload API; unavailable scanner rejected uploads; document counts confirmed only clean files persisted |
| Public page checks | All 12 server-rendered routes, canonical URLs, breadcrumbs, mobile navigation, four-column/two-by-two footer, JSON-LD/CSP nonce, robots, sitemap, llms files, 404 and anonymous access denial verified |
| Responsive appearance | Public pages, sign-in and 22 administrator workspace routes tested at 320, 390, 768, 1024 and 1440 CSS pixels in light and dark themes. Theme preference persists through sign-in and navigation. |
| Password controls | Weak and strong estimates, minimum-length guidance, reveal/hide icon changes, and the sign-in, profile and administrator account forms verified |
| Cache and transport | Public CSS content hash matched the live URL; gzip and Brotli both returned HTTP 200 with immutable cache headers and `Vary: Accept-Encoding`. Conditional asset request returned 304; private API responses and workspace HTML used no-store and no compression. |
| Authorization and session checks | Role/row isolation, CSRF, account lockout, logout revocation, and HTTP 429 tested |
| Concurrency | Simultaneous optimistic updates, duplicate data, course capacity and repeated fee transactions verified |

### Security hardening verification

Final API rerun: 11/11 SQLite integration cases, 11/11 SQL Server integration cases and 2/2 configured CAPTCHA API cases passed. The Angular/.NET build completed with zero compiler errors or warnings. The six ordinary Chromium journeys passed during the security hardening cycle, and the final configured CAPTCHA browser journey and its two API cases passed again.

- Production startup rejects missing or incomplete CAPTCHA key pairs. The local demo can operate without Google credentials, while the honeypot, antiforgery, nonce CSP, authorization and request limits remain active.
- The isolated CAPTCHA suite covers high/low v3 scores, v2 fallback, wrong action or hostname, expired token, malformed score, duplicate/concurrent token replay, provider outage, quota failure and honeypot rejection. The browser journey exercises the low-score-to-checkbox workflow on sign-in and public transcript verification using the mocked provider.
- Simultaneous credential requests verify immediate HTTP 429 admission rejection and `Retry-After` when the credential-work limit is full. Ordinary API tests verify 413 for oversized JSON, 431 for oversized HTTP headers, 403 for an untrusted origin even with a valid antiforgery token, and throttle exhaustion.
- Concurrent admission, receipt, enrollment, failed sign-in and password-change tests use independent clients. Exactly one admission record and receipt effect persisted; course capacity held, five concurrent failures enforced account lockout, and one competing password change succeeded with the other session revoked. SQL-looking input was stored literally and rejected as a login injection.
- Dashboard attendance and invoice totals are computed with database aggregates. SQLite and SQL Server exercise the actual provider translations and concurrent dashboard requests.

The updated Release build is running on the SQL Server-backed local preview. Its smoke test verified HTTP 200 home, local bot-protection configuration, honeypot rejection, authenticated dashboard with database aggregates and session logout. Production Google keys and public network-level protection remain deployment-specific validation inputs. The local CAPTCHA fixture uses synthetic credentials and an isolated verification service.

### Local email verification and recovery

| Verification | Result |
| --- | --- |
| Local SMTP delivery | The Mailpit inbox received real SMTP messages from the application; the browser entered the delivered code and completed first sign-in. One browser test passed. |
| Email challenge API | 2/2 cases passed in the local SMTP configuration: first-use authentication, exactly 10-minute expiry, five-attempt limit, resend cooldown, replacement, concurrent single use, email-change revocation and replay rejection. The explicit expiry/resend clock cases use an isolated SQLite fixture. |
| SQL Server integration | 11/11 passed, including an independent one-code/concurrent-verification race through the local pickup transport and the credential, admission, enrollment and receipt races. |
| SQLite regression and Chromium | 11/11 SQLite integration cases and all six ordinary Chromium journeys passed after the email changes. The configured email browser suite passed separately. |
| SQL Server backup/restore | A checksum-verified pre-migration backup restored successfully into an isolated database. All 6 original accounts and 12 student records matched. The original database was preserved. |
| Legacy SQLite upgrade | Copied an existing legacy database and upgraded it in place. All six account identifiers and 12 students were preserved; the seventh account is the new email-verification demonstration fixture. |
| Local SQL migration | The published Release build applied the email verification migration to the original SQL Server demonstration database after backup. Smoke checks confirmed the existing verified administrator can sign in, the new email-verification fixture is pending, the local inbox is reachable, the dashboard loads and logout revokes the session. |
| Email verification design | The published application was inspected in light and dark mode, with no page overflow at 320, 390, 768, 1024 and 1440px. [Desktop](screenshots/email-verification.jpg), [mobile](screenshots/email-verification-mobile.jpg) and [dark](screenshots/email-verification-dark.jpg) previews were captured without displaying a real code. |

The demo's normal six role accounts are preverified. The dedicated `email-verification@rosterquill.test` account and newly provisioned accounts exercise local email verification. This is an isolated demonstration inbox and does not send messages to external email providers.

### Concurrent clients

Each client signed in separately and issued a dashboard request followed by an authenticated identity request. The test ran with the local browser and database verification jobs active. Latencies are for the two-request journey, so they are a development benchmark for this machine and workload.

| Provider | Clients | Successful | p50 | p95 |
| --- | ---: | ---: | ---: | ---: |
| SQLite | 5 | 5/5 | 70.0 ms | 135.7 ms |
| SQLite | 10 | 10/10 | 127.0 ms | 140.9 ms |
| SQL Server | 5 | 5/5 | 471.4 ms | 739.6 ms |
| SQL Server | 10 | 10/10 | 1018.8 ms | 1111.5 ms |

### Sustained load, overload spike and recovery

The isolated stress suite exercised ten independent authenticated sessions across the six synthetic roles. It ran twelve seconds of five-client traffic, eighteen seconds of ten-client traffic, and sixty seconds of ten-client sustained traffic at a two-second per-client request cadence. Each request targeted the dashboard or authenticated identity endpoint. It then issued four waves of forty concurrent dashboard requests and verified public-page availability and recovery of an independent authenticated session.

| Provider | Phase | HTTP 200 | HTTP 429 | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| SQLite | Five clients | 30 | 0 | 35.80 | 540.86 | 543.98 |
| SQLite | Ten-client ramp | 90 | 0 | 53.79 | 145.36 | 158.98 |
| SQLite | Sixty-second sustained | 300 | 0 | 43.02 | 219.23 | 253.52 |
| SQLite | Forty-concurrent spike | 120 | 40 | 105.31 | 179.69 | 189.21 |
| SQL Server | Five clients | 30 | 0 | 272.48 | 1113.85 | 1203.74 |
| SQL Server | Ten-client ramp | 90 | 0 | 163.13 | 364.06 | 439.83 |
| SQL Server | Sixty-second sustained | 300 | 0 | 198.89 | 1253.47 | 1975.81 |
| SQL Server | Forty-concurrent spike | 122 | 38 | 338.57 | 1007.91 | 1186.70 |

Both databases served all 420 paced requests successfully. Overload produced controlled HTTP 429 responses with `Retry-After` and no unexpected responses. Public pages remained available and an independent authenticated request succeeded immediately after each spike (6.25 ms on SQLite and 180.96 ms on SQL Server). Spike percentiles include both successful and deliberately throttled responses.

An initial SQL Server run executed alongside the SQLite stress suite reached a 15-second client timeout during the ramp. The test harness was adjusted to avoid catch-up bursts after a slow response, and separate reruns of both providers passed. The measured results above come from those separate runs. Extended high-volume load, longer soak, and formal capacity targets remain part of the academic verification plan.

Run `./scripts/verify.ps1 -Stress -Port 5086` for SQLite and add `-SqlServer` with a dedicated empty SQL Server verification database for SQL Server. Both modes are included in the repository application-check workflow.

During development, the browser suite identified an overflowing visually-hidden table header on mobile. The header was replaced with an accessible column label and the table's scroll container was positioned correctly. The first SQL Server race run exposed EF Core's nested deadlock exception, which was mapped to HTTP 409 without replaying transactions. The visual review improved dark-mode link contrast and form borders.

Reproduce results with `scripts/verify.ps1`; `-Browser` includes Chromium and `-SqlServer` uses a dedicated SQL Server connection. ClamAV testing is enabled with `RQ_TEST_SCANNER=1`, `Scanner__Host` and `Scanner__Port`. The verification script retains isolated test logs in the ignored `.local/verification/` directory. The README screenshots were captured from the actual browser build using synthetic records.

The complete campus rubric, full instrumented branch coverage, long-duration load/soak tests, formal accessibility and physical-device certification, and faculty assessment remain release verification items. The documented target of 100% branch coverage has not been measured.

## Test plan and release gates

- Build a requirements-to-test matrix against the assigned campus project brief. Map every supported user role, screen, endpoint, business workflow, failure path and unauthorized operation.
- Test tools: xUnit/NUnit, EF Core integration against SQL Server containers, Angular unit/component tests, .NET and TypeScript branch coverage, API tests, Playwright, k6 and Docker Compose.
- Require 100% measurable first-party branch coverage as a target and final release gate. Gate authored C# using Coverlet branch metrics from xUnit/NUnit, TypeScript/Angular branch coverage using supported JS instrumentation, API integration and SQL Server actual dialect, constraints, transactions and queries. Include meaningful assertions, negative/exception cases, documented generated/vendor-only exclusions, and separate validation of uninstrumented native/database paths. Do not claim metrics until measured.
- Use unit, integration, contract, component, E2E, accessibility and visual tests. Run Playwright for Chromium, Firefox and WebKit. Validate permission denial, responsive and low-network/error states, loading/empty and revalidation.
- Execute complete task and role workflows with five then ten independent concurrent local clients, actual backend and database, deterministic synthetic seed and competing-operation barriers. Exercise transaction races, duplicates, retries, concurrency, stale edits, permission changes, and post-run data invariants.
- Run Docker-backed local smoke, baseline load (5/10 users), ramped stress, spike, soak and recovery tests with k6 or a relevant local harness. Record actual p50/p95/p99, error rates, resource use, queue lag and data consistency. Simulate service outage, process restart, backup/restore and clean clone.
- Record each failure and repro, fix root cause, add regression case and rerun suite. Verify security controls, request validation, auth, role scopes, CSRF/CSP, injection, abuse limits, malicious/corrupt upload fixtures and secret scanning.
- Include authentic project screenshots, test table (expected, actual, pass/fail), SRS traceability, benchmark results and verified clean setup in report. Retain private assessment material separately.

## User journey

Registrar admits a student and allocates course, faculty marks attendance and grades, finance issues and reconciles virtual fee receipt, learner views attendance/results, administrator exports and audits. Concurrent admissions, course capacity and grade changes must preserve integrity.

## Domain risks

Student records and assessment privacy, unauthorized grade alteration and fee records, credential abuse, SQL injection, concurrent enrollment, malicious uploads and signed transcript integrity.

## Completion

The release candidate requires reproducible local installation and passing repository, application and container checks. Formal M9/M10 assessment requires the remaining measured evidence and campus evaluation. Preserve the private repository and synthetic records throughout.

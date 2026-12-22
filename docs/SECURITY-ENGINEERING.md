# Security and privacy engineering

Plan controls during M1/M2, implement with each feature, test and document final evidence.

## Implemented controls

- ASP.NET Core password hashing, atomic five-failure account lockout, per-network login and transcript throttling, per-account password quotas, per-user/API token buckets, server-side session validation and revocation, protected cookies, and secure HTTPS cookie policy in production.
- Pre-authentication IPv4 and IPv6 network quotas, global API/credential concurrency caps, no unbounded admission queues, bounded headers and JSON/multipart bodies, request and connection timeouts and Kestrel slow-data limits. Dashboard calculations use database aggregates.
- Antiforgery tokens and exact origin/fetch-site checks on state-changing API requests, fresh nonce-bearing CSP, frame protection, referrer policy, MIME sniffing protection, restricted browser permissions, and same-origin API calls. The app accepts forwarded client IP and scheme from an explicitly configured trusted proxy.
- Google reCAPTCHA v3 score/action validation and v2 checkbox fallback on sign-in and public transcript verification, with a server-validated honeypot. Production requires registered key pairs via environment configuration. Hostname, freshness, one-time provider validation, score and action are checked on the server; provider errors and quota failures fail closed. See [Google verification](https://developers.google.com/recaptcha/docs/verify), [v3](https://developers.google.com/recaptcha/docs/v3), and [OWASP denial-of-service guidance](https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html).
- Backend role policies and row scoping, including student-only personal records and published grades, and faculty access limited to assigned courses and their learners. Entity validation, fixed relationships and server-owned invoice amounts/control fields prevent direct client tampering.
- EF Core parameterized queries, unique indexes, foreign keys, database check constraints, concurrency tokens and serializable transactions. Financial receipt references and repeat admission calls support safe retries. Credential changes and new session persistence are atomic; critical record writes recheck session authority inside the transaction. Transcript generation and verification read consistent transactional snapshots.
- PDF-only upload, size and filename limits, ClamAV scanning, strict PDF structure validation, encrypted-document and active-content/embedded-file rejection, concurrency limits, protected storage and attachment downloads. Scanner errors, incomplete responses and unavailability return an error before any document is stored. The upload policy is aligned with the [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and uses [ClamAV's streaming protocol](https://docs.clamav.net/manual/Usage/ClamdProtocol.html).
- Protected transcript codes bind the student identity and published grade contents. A changed published record invalidates older codes. Verification discloses limited document metadata.
- Protected data uses `no-store`, with no secrets in the Angular bundle. Production bootstrap credentials, database connectivity, proxy and scanning configuration are supplied through environment settings. Persisted Data Protection keys can be encrypted with a configured certificate.

## Production request budgets

| Control | Limit |
| --- | --- |
| Connections and headers | 256 concurrent Kestrel connections, 16 KiB request headers, 10-second header timeout |
| Request bodies | 64 KiB API bodies; upload endpoint transport limit 6 MiB, accepted PDF limit 5 MiB |
| Request deadlines | 30 seconds for APIs, 45 seconds for document uploads |
| Concurrent expensive work | 32 in-flight API requests, 8 credential requests and 2 document validations, with immediate rejection when full |
| Pre-authentication network quotas | API 360 burst and 180/min refill; public pages 240 burst and 120/min refill; assets 1,200 burst and 600/min refill |
| Identity quota | 120 API requests burst, refilled by 60/min per authenticated identity or anonymous network |
| Sensitive actions | 8 sign-in attempts/2 min per network; 15 transcript checks/min per network; 5 password changes/5 min per account |
| Account lockout | Five failed credential checks lock the account for 15 minutes, using an atomic conditional update |

IPv6 network quotas group interface addresses by /64. Development verification uses a wider credential concurrency and login quota to exercise simultaneous clients. Limits are local to each host; internet-facing deployment requires upstream network and shared-rate protection for distributed or volumetric traffic.

The CAPTCHA fixture tests use a simulated Google-compatible verification service on loopback, scoped to Development. Production requires registered Google credentials and the real Google verification endpoint. The fixture exercises provider outages, quota errors, token replay, low score, incorrect action, expired v3 timestamp, incorrect hostname, invalid score and honeypot rejection.

Email ownership verification is implemented for new accounts and email changes. After a valid password, the server generates a six-digit cryptographically random code, stores its protected digest, and sends it to a private local Mailpit inbox or pickup directory. The challenge expires after ten minutes, allows five incorrect attempts, and has a 60-second resend cooldown plus a five-send/15-minute account budget. A replacement or account security-stamp change invalidates the old challenge. Verification and session creation commit atomically, so concurrent use can create only one authenticated session. Codes are excluded from API results and logs.

The local semester project uses synthetic email addresses and a private capture inbox. That demonstrates the email submission and verification workflow without an external delivery service. The six standard role fixtures are explicitly preverified, while the dedicated email verification fixture and newly provisioned accounts exercise the challenge. Independent MFA, real-world mailbox ownership and public infrastructure controls are relevant only if the application is later deployed beyond the local demonstration.

- Use OWASP ASVS and MASVS as applicable. Model trust boundaries, domain threats, migration and data integrity. Enforce role, object and field-level scope, least privilege, typed validation/allowlisted projections, correct parameterized SQL/query APIs, output encoding and secure sessions.
- Verify normalized unique emails and ownership, maintain disposable-domain risk list and false-positive review. Use strong password hashing (vetted library), rate limiting, MFA when feasible, recovery tokens, revocation and enumeration-resistant responses. Keep sensitive emails out of logs.
- Protect web cookie-authenticated mutations with CSRF tokens/origin validation, fresh nonce CSP, secure headers/cookies, HTTPS where configured and CORS allowlists. For Flutter enforce Firebase server-side rules and scoped Supabase access, secure native storage and device permission handling.
- Add per-user/IP/role quotas, throttling, resource limits, slow request/queue protection, temporary and reviewed permanent bans, blocklists and audit events. Validate authorization for every operation including background jobs and real-time connections.
- Prevent SQL/NoSQL injection, XSS, SSRF, file/path traversal, unsafe deserialization, mass assignment/projection leakage, forged signatures and replay. Validate all inputs and use vetted hashing, signatures, encryption and fixed-point values as appropriate. No hardcoded keys or credentials.
- Use idempotency, atomic conditional updates, transactions, unique constraints, optimistic versioning, retry/recovery and tests for races, duplicate submissions and partially failed operations.
- Quarantine uploads, check size/type/magic bytes, reject corrupt/malformed files, cap archives, use ClamAV or appropriate local scanner before release, safe filenames/access authorization, fail closed if unavailable. Use harmless EICAR and synthetic negative fixtures.
- For AI capabilities, validate data licensing and train/test splits, model provenance, uncertainty, privacy and versioned model artifacts. Treat uploaded documents and inputs as untrusted, test prompt-injection and data leak, enforce typed allowlisted tool actions and independent authorization/approval. Never execute arbitrary model output.
- Configure secrets from environment, no secrets in Git, images or bundles. Run dependency scanning, SBOM, SAST, secret scan, container scans, least-privilege CI, pinned actions and backups. Protect private academic data/publication scope.

## Project-specific risk

Student records and assessment privacy, unauthorized grade alteration and fee records, credential abuse, SQL injection, concurrent enrollment, malicious uploads and signed transcript integrity.

## Repository-level checks

The initial repository-check workflow scans Git history with a pinned, digest-verified Gitleaks release and redacts findings. This supplements private-repository security features. Before public release, enable available GitHub secret scanning and private vulnerability reporting and verify repository permissions.

## Final publication security

Private until owner authorizes release on the planned date. Remove real student identifiers, confidential campus material, private assessment records, passwords, provider secrets, keys, signing files and restricted assets from public share. Verify actual Git history and permissions before visibility change. Use only authorized or synthetic datasets and original assets.

References: [OWASP ASVS](https://asvs.owasp.org/), [OWASP MASVS](https://mas.owasp.org/), [OWASP File Upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

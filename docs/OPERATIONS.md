# Deployment and operations

The repository includes a multi-stage Docker build that compiles Angular assets and publishes the ASP.NET Core host. The host serves the information pages, the workspace and its same-origin API. The current project is a local-only university/institute management demonstration using SQLite or SQL Server. Public hosting is outside the current project scope.

## Private release package

The versioned application image is published through the [repository's GitHub Packages](https://github.com/ahmershahdev/rosterquill/pkgs/container/rosterquill) on reviewed `v*` tags. The workflow builds the exact tagged revision, checks the package version, runs the image with isolated synthetic SQLite data, verifies the public page, workspace JavaScript, CSRF endpoint and authorization, then publishes to GitHub Container Registry. Release notes identify the image tag and content digest.

To use a published version with the local SQL Server, ClamAV and Mailpit stack, start from the corresponding release source and set unique local SQL and demo credentials in `.env` (see `.env.example`). Authenticate to `ghcr.io` with a GitHub token having access to the private package, as described in the [GitHub Container Registry guide](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry). Keep the token outside the repository.

In PowerShell:

```powershell
$env:ROSTERQUILL_IMAGE = 'ghcr.io/ahmershahdev/rosterquill:1.0.0-rc.1'
docker compose pull app
docker compose up -d --no-build
```

Open `http://127.0.0.1:5080` for the application and `http://127.0.0.1:8025` for the local email inbox. The Compose services bind to loopback. Use the source build command `docker compose up --build` with `ROSTERQUILL_IMAGE` unset when developing changes locally.

## Local email inbox and verification

The default development runner writes email messages to `.local/mailbox`, outside the served web root. The optional `-Mailpit` switch delivers SMTP messages to a private Mailpit container on loopback. Docker Compose starts Mailpit automatically and exposes its web inbox on port 8025. No external email provider or public domain is needed.

| Local setting | Purpose |
| --- | --- |
| `Email__Transport` | `Pickup` for local email files or `Smtp` for the local Mailpit service |
| `Email__PickupDirectory` | Private, writable outbox directory |
| `Email__SmtpHost`, `Email__SmtpPort` | Loopback or private Mailpit service and SMTP port 1025 |
| `Email__InboxUrl` | Optional local inbox link shown during verification |

The application generates random six-digit codes, expires them in ten minutes, limits incorrect attempts to five, and applies account-level resend budgets. A challenge is bound to the account's security stamp and is consumed atomically with email verification and session creation. Local capture files/messages may contain short-lived codes and should remain private. Test SMTP capture with `./scripts/verify.ps1 -SkipBuild -Email -Browser -Mailpit -Port 5084` while Mailpit is running; omit `-Mailpit` to test pickup delivery.

## Production configuration

| Environment setting | Purpose |
| --- | --- |
| `ASPNETCORE_ENVIRONMENT=Production` | Require production cookie security and HTTPS |
| `ConnectionStrings__Rosterquill` | SQL Server application connection string with encrypted transport |
| `Database__Provider=SqlServer` | Production relational provider |
| `Database__Migrate` | Set to `true` for a controlled migration startup or keep `false` after applying migrations |
| `Site__Origin` | Canonical HTTPS origin, defaults to `https://rosterquill.ahmershah.dev` |
| `Bootstrap__Email`, `Bootstrap__Password` | First administrator on an empty database; supply privately and remove after bootstrap |
| `Security__KeyDirectory` | Durable directory accessible only to the application account |
| `Security__KeyCertificatePath`, `Security__KeyCertificatePassword` | Optional PFX used to encrypt Data Protection keys on disk; protect the file and secret |
| `Security__TrustedProxy` | Explicit IP address of a TLS-terminating reverse proxy, if used |
| `Scanner__Host`, `Scanner__Port` | Private ClamAV endpoint (default port 3310) |
| `Recaptcha__V3SiteKey`, `Recaptcha__V3SecretKey` | Registered Google reCAPTCHA v3 site key and private verification secret |
| `Recaptcha__V2SiteKey`, `Recaptcha__V2SecretKey` | Separate registered reCAPTCHA v2 checkbox key pair |
| `Recaptcha__Hostname` | Expected verification hostname. Defaults to the hostname from `Site__Origin` |
| `Recaptcha__MinimumScore` | Minimum v3 score, 0.5 by default. Lower scores require the v2 challenge |

Use a database principal with restricted runtime privileges after migration. Use a separate migration principal for creating and changing schema. Keep SQL Server and ClamAV on private networks, use HTTPS with a valid certificate, and configure the reverse proxy to pass the original protocol and client address. Preserve the Data Protection key directory and certificate across deployments to validate sessions and signed transcripts. Windows uses DPAPI to protect generated keys when a certificate is unavailable. Linux deployments should provide a configured certificate and encrypted restricted storage.

The Docker Compose file is a local development fixture using SQL Server Developer Edition and loopback port bindings. Production SQL Server licensing, credentials, certificates and hosting are deployment-specific.

## Bot protection and request limits

Register distinct v3 and v2 checkbox key pairs for the production hostname using the [Google reCAPTCHA console](https://www.google.com/recaptcha/admin). Supply the two secret keys only through the hosting environment. The production process requires both complete key pairs and refuses to start without them. Development may omit all four values to run the synthetic demo locally; partially configured keys are rejected. The public configuration endpoint exposes only the site keys.

Sign-in and public transcript verification obtain a fresh v3 token for the relevant action. Low scores trigger a v2 checkbox. The API verifies the hostname, token verdict, v3 action and timestamp/score with Google; provider failures and quota errors pause protected actions with HTTP 503. The honeypot and antiforgery checks remain active in local development. The security policy allows Google's reCAPTCHA resource origins only on pages that can present a challenge.

The request pipeline limits network traffic before authentication, concurrent API and credential work, request body/header sizes, connection counts and processing time. Authenticated API limits and sign-in, password and transcript quotas apply separately. On internet-facing or multi-instance deployments, configure a trusted TLS proxy and upstream DDoS controls with shared quotas; application-level controls operate within each instance.

Run `./scripts/verify.ps1 -SkipBuild -Captcha -Browser` for isolated CAPTCHA API and browser checks. The mock verification provider exists only as a loopback Development fixture with synthetic keys. Production always contacts Google's verification endpoint.

## Database migrations and backups

Restore the pinned EF tool, and apply migrations with the production configuration loaded by the application host or with an explicitly supplied migration connection string.

```sh
dotnet tool restore
dotnet ef migrations script --project server/Rosterquill --idempotent
dotnet ef database update --project server/Rosterquill --connection "$ROSTERQUILL_MIGRATION_CONNECTION"
```

The design-time factory constructs the SQL Server model. Migration scripts create the normalized tables, foreign keys, unique indexes, database check constraints, and concurrency fields. Take encrypted SQL Server backups on a schedule appropriate to the institute, store backups separately, and periodically test a restore alongside the persistent signing key store.

## Caching and reliability

- Fingerprinted Angular assets have year-long immutable cache headers; a new build emits new filenames. Public HTML revalidates on each request so its CSP nonce and metadata stay current.
- Public static resources use short revalidation windows and standard static-file ETags. The public stylesheet is linked using a content fingerprint so changes invalidate cached styles; the shared theme bootstrap revalidates on each request. Fingerprinted workspace scripts and styles support compression and immutable caching, including the lazy password estimator bundle. Public sitemap and robots content are generated from the configured canonical origin.
- HTTP checks confirmed gzip and Brotli negotiation for the fingerprinted Angular bundle, `Vary: Accept-Encoding`, HTTP 304 on an ETag-matched request, and the CSS URL's matching SHA-256 fingerprint. The workspace HTML and private JSON responses have no-store headers and remain uncompressed.
- Workspace HTML and all API responses use `no-store`; every resource mutation is followed by a fresh list and lookup request. A request generation counter prevents an older route response from overwriting current state.
- Financial receipts use unique references for safe retries. Admission requests return the previously created student when repeated. Mutable entities carry an optimistic concurrency token, and capacity, schedule, invoice, receipt and admission writes use serializable database transactions.
- The API returns conflict responses when a transaction encounters a competing change; clients can refresh and retry. Rate limits are local to each running instance; use a shared gateway limiter for multi-instance hosting.

## Content and data

The public site, favicon, image asset, and llms files are safe to serve independently of protected workspace data. The demo database uses invented people and fictional email domains. The application's financial functions record sandbox accounting data, without payment-provider credentials or external payment calls.

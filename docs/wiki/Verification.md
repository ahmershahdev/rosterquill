# Verification and recovery

The application is verified against fresh isolated databases and synthetic fixtures.

| Latest local evidence | Result |
| --- | --- |
| SQLite API integration | 11/11 passed |
| SQL Server API integration | 11/11 passed with ClamAV |
| Ordinary Chromium journeys | 6/6 passed |
| Local email verification | 2/2 API cases and browser SMTP journey passed |
| Configured CAPTCHA fixture | 2/2 API cases and browser fallback passed |
| Concurrent dashboard clients | 5/5 and 10/10 successful in both providers |
| Backup recovery | Checksum-verified SQL Server backup restored in a separate database |
| Database migration | Original SQL demo and copied legacy SQLite database upgraded |
| HTTP transport | gzip, Brotli, content fingerprint, ETag/304 and no-store checked |

## Reproduce the suites

```powershell
.\scripts\verify.ps1
.\scripts\verify.ps1 -Browser
.\scripts\verify.ps1 -Captcha -Browser -Port 5083
.\scripts\verify.ps1 -Email -Browser -Port 5084
```

Use an isolated SQL Server connection with `-SqlServer` for SQL Server integration. For SMTP checks, run the local Mailpit service and add `-Mailpit`. The verification runner retains isolated logs in the ignored `.local/verification` directory.

Test coverage includes CSRF and CSP, protected routes and row scope, input limits, race conditions, duplicate payments, enrollment capacity, grade moderation, signed transcript integrity, local mail delivery, expired and replayed codes, account changes, corrupt and signature-flagged PDF rejection, and rate limiting.

The academic roadmap retains explicit gates for measured complete branch coverage, extended load/soak testing, formal accessibility review and faculty assessment.

[Verification results](../QUALITY.md) · [Completion audit](../COMPLETION.md) · [Home](Home.md)

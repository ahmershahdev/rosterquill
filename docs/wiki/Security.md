# Security and privacy

Identity uses server-managed cookie sessions and password hashing. Roles and object-level permissions are enforced by the JSON API. New or changed email addresses must pass ownership verification through the private local inbox.

## Email verification

```mermaid
sequenceDiagram
  actor U as User
  participant A as Application API
  participant DB as SQL Server / SQLite
  participant M as Local mailbox
  U->>A: Email and password
  A->>DB: Validate credentials and account
  A->>DB: Commit protected verification challenge
  A->>M: Send random six-digit code
  A-->>U: Verification required, expiry and resend time
  U->>A: Code and opaque challenge ID
  A->>DB: Validate and consume in one transaction
  DB-->>A: Verified account and new session
  A-->>U: Protected session cookie
```

Each code expires after ten minutes, is valid once, allows five failed attempts and has a sixty-second resend cooldown. Replacement codes invalidate previous challenges; account security-stamp changes revoke stale challenges. The database stores a protected digest and the API never returns the verification code.

## Request and document controls

| Area | Controls |
| --- | --- |
| CSRF and browser security | Antiforgery token, origin validation, nonce CSP, frame restrictions, secure cookie policies |
| Bot protection | Honeypot; optional configured reCAPTCHA v3 score/action checks and v2 challenge fallback |
| Abuse limits | Network, account and endpoint quotas; credential/API concurrency caps, body/header limits and request deadlines |
| SQL integrity | Parameterization, validated fields, foreign keys, uniqueness, optimistic versions and serializable transactions |
| File uploads | Eligible static unencrypted PDF only, strict size and page bounds, structural checks, ClamAV and scoped attachment retrieval |
| Private information | No-store API responses, synthetic demonstration data, no secrets in the repository, environment configuration |

The application runs locally, with no real CAPTCHA keys or external mail provider required. The SMTP inbox captures the demonstration messages on the local host. Google CAPTCHA integration remains available for a separately configured environment.

[Detailed security engineering](../SECURITY-ENGINEERING.md) · [Vulnerability reporting](../../SECURITY.md) · [Home](Home.md)

# Getting started

## Portable local application

Install Node.js 22 (22.12 or newer) and the .NET 10 SDK. Clone the private repository using your authorized GitHub account.

```powershell
git clone https://github.com/ahmershahdev/rosterquill.git
cd rosterquill
.\scripts\dev.ps1
```

The script builds Angular and ASP.NET Core, creates a portable SQLite database, migrates older local development data safely, seeds synthetic fixtures and stores the generated password in the ignored `.local/demo-password.txt` file.

Open the [local app](http://127.0.0.1:5080). The default mail transport saves messages privately in `.local/mailbox`.

## SQL Server, scanned uploads and email inbox

Copy `.env.example` to `.env`, choose local SQL Server and demo passwords, and launch Docker Compose.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

The Compose stack includes the host, SQL Server 2022, ClamAV and Mailpit. Open [Rosterquill](http://127.0.0.1:5080) and the [local inbox](http://127.0.0.1:8025). The services are bound to loopback on the host. For SQL Server used independently, use `.\scripts\dev.ps1 -SqlServer` with the private connection configuration.

## Demo roles

All fixtures use the generated local demo password.

| Sign-in address | Role |
| --- | --- |
| admin@rosterquill.test | Administrator |
| admissions@rosterquill.test | Admissions |
| faculty@rosterquill.test | Faculty |
| student@rosterquill.test | Student |
| finance@rosterquill.test | Finance |
| auditor@rosterquill.test | Auditor |
| email-verification@rosterquill.test | Unverified auditor demonstration |

The seventh account begins unverified. Sign in, obtain the six-digit code from the local inbox or pickup file, and complete verification before entering the workspace. A new account or changed email follows the same workflow.

Use **Sign out** to revoke the current session and **Settings** to choose the interface theme or change your password. Student and staff views are filtered by server-side role and record permissions.

See the [operations guide](../OPERATIONS.md) for configuration, database migration, local backups and scanner setup.

[Home](Home.md)

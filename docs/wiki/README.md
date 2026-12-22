# Rosterquill project wiki

PR-reviewed documentation for the local Aptech HDSE I semester eProject. Start with [Home](Home.md) or choose a page below.

| Page | Content |
| --- | --- |
| [Home](Home.md) | Project overview, screenshots and navigation |
| [Getting started](Getting-Started.md) | Local installation, role accounts, Mailpit and SQL Server |
| [Architecture](Architecture.md) | Application boundaries, stack and logical ERD |
| [Workflows](Workflows.md) | Institute operations, roles and core transactions |
| [Security](Security.md) | Authentication, email codes, permissions, uploads and limits |
| [Caching and performance](Caching.md) | Browser caching, compression and invalidation |
| [Verification](Verification.md) | Automated tests, local SMTP, concurrency and recovery |
| [Academic project](Academic-Project.md) | HDSE I curriculum alignment, submission and completion evidence |

The private [GitHub Wiki](https://github.com/ahmershahdev/rosterquill/wiki) contains the published pages. The source is maintained inside the repository so every content change goes through a pull request. After a wiki change is merged, run the publication script from an up-to-date, clean `main` branch.

```powershell
.\scripts\publish-wiki.ps1
.\scripts\publish-wiki.ps1 -Push
```

The preview command prepares a local wiki clone. The push option mirrors reviewed repository pages into GitHub's separate wiki Git repository. No public visibility change or web deployment is required.

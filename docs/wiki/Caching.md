# Caching and performance

The web host uses distinct cache policies for static public assets, public documents and protected responses.

| Surface | Policy |
| --- | --- |
| Hashed Angular scripts and styles | One-year immutable cache; new builds produce new filenames |
| Public stylesheet | Content hash in the stylesheet URL, so a content change invalidates its prior URL |
| Public documents | Revalidate per request, including the fresh CSP nonce and page metadata |
| Static files | Standard ETags and conditional requests; short revalidation windows for unversioned assets |
| Shared theme, verification and bot scripts | Must revalidate, avoiding stale security or appearance code |
| Workspace HTML and protected API | No-store; sensitive content remains uncompressed |

Brotli and gzip are enabled for eligible static assets and public responses. The host negotiates the encoding against the client's `Accept-Encoding` header and emits `Vary: Accept-Encoding`. A local HTTP check confirmed both encodings on the hashed Angular bundle, the matching CSS digest, conditional HTTP 304 and the private response cache policy.

## Mutation and concurrency

The Angular resource views request current records and relation lookups after successful mutations. The API/session generation guard rejects stale in-flight responses when identity changes, and the resource request generation prevents an earlier route request overwriting a later one.

SQL Server and SQLite use scoped queries, aggregate dashboard metrics, transactional capacity checks, idempotent receipt references and optimistic row versions. Independent five- and ten-client tests exercise these paths, and the sustained-load suite verifies bounded traffic, overload throttling and recovery. Recorded latencies describe the local development fixtures and workload.

[Operations and cache configuration](../OPERATIONS.md) · [Verification](Verification.md) · [Home](Home.md)

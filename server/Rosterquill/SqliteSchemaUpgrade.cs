using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Rosterquill;

internal static class SqliteSchemaUpgrade
{
    // Portable development databases originally used EnsureCreated rather than SQL Server migrations.
    // Upgrade those databases in place and preserve their records.
    public static async Task EnsureEmailVerificationAsync(RosterDb db)
    {
        await db.Database.OpenConnectionAsync();
        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            await using var command = db.Database.GetDbConnection().CreateCommand();
            command.Transaction = transaction.GetDbTransaction();
            command.CommandText = "PRAGMA table_info('Accounts')";
            var hasVerifiedColumn = false;
            await using (var reader = await command.ExecuteReaderAsync())
                while (await reader.ReadAsync())
                    if (reader.GetString(1) == "EmailVerifiedAt") hasVerifiedColumn = true;
            if (!hasVerifiedColumn)
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE Accounts ADD COLUMN EmailVerifiedAt TEXT NULL");
            await db.Database.ExecuteSqlRawAsync("""
                CREATE TABLE IF NOT EXISTS EmailChallenges (
                    AccountId TEXT NOT NULL PRIMARY KEY,
                    ChallengeId TEXT NOT NULL,
                    SecurityStamp TEXT NOT NULL,
                    ProtectedDigest TEXT NOT NULL,
                    IssuedAt TEXT NOT NULL,
                    ExpiresAt TEXT NOT NULL,
                    SendWindowStartedAt TEXT NOT NULL,
                    SendCount INTEGER NOT NULL CHECK (SendCount BETWEEN 1 AND 5),
                    FailedAttempts INTEGER NOT NULL CHECK (FailedAttempts BETWEEN 0 AND 5),
                    Version TEXT NOT NULL,
                    FOREIGN KEY (AccountId) REFERENCES Accounts(Id) ON DELETE CASCADE
                );
                """);
            await db.Database.ExecuteSqlRawAsync("CREATE UNIQUE INDEX IF NOT EXISTS IX_EmailChallenges_ChallengeId ON EmailChallenges(ChallengeId)");
            await db.Database.ExecuteSqlRawAsync("CREATE INDEX IF NOT EXISTS IX_EmailChallenges_ExpiresAt ON EmailChallenges(ExpiresAt)");
            await transaction.CommitAsync();
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }
}

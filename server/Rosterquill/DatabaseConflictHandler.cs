using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Data.SqlClient;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Rosterquill;

public sealed class DatabaseConflictHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is BadHttpRequestException badRequest && !context.Response.HasStarted)
        {
            context.Response.StatusCode = badRequest.StatusCode;
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new
            {
                title = badRequest.StatusCode == 413 ? "The request exceeds the permitted size." : "The request is invalid."
            }, cancellationToken);
            return true;
        }
        // EF Core wraps SQL Server deadlocks in an InvalidOperationException and a DbUpdateException.
        var conflict = false;
        for (Exception? cause = exception; cause is not null; cause = cause.InnerException)
            if (cause is SqlException { Number: 1205 or 1222 or 2601 or 2627 or 547 }
                or SqliteException { SqliteErrorCode: 5 or 6 or 19 }
                or DbUpdateConcurrencyException)
            {
                conflict = true;
                break;
            }
        if (!conflict) return false;
        context.Response.StatusCode = StatusCodes.Status409Conflict;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new { title = "Another request changed this data. Refresh and retry the operation." }, cancellationToken);
        return true;
    }
}

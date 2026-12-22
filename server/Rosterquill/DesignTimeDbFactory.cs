using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Rosterquill;

public sealed class DesignTimeDbFactory : IDesignTimeDbContextFactory<RosterDb>
{
    public RosterDb CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<RosterDb>()
            .UseSqlServer("Server=localhost;Database=Rosterquill;Integrated Security=True;Encrypt=True;TrustServerCertificate=False")
            .Options;
        return new RosterDb(options);
    }
}

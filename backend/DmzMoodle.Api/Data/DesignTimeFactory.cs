using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace DmzMoodle.Api.Data;

/// <summary>
/// Für „dotnet ef migrations add“: Migrationen werden immer für SQL Server (Azure SQL) erzeugt.
/// Es wird keine Verbindung aufgebaut.
/// </summary>
public sealed class DesignTimeFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlServer("Server=localhost;Database=dmz-moodle;Integrated Security=true").Options);
}

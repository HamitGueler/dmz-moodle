using DmzMoodle.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Infrastructure;

/// <summary>
/// Datenbankwahl (README, Abschnitt 6): Database:Provider = SqlServer (Azure SQL) oder Sqlite (lokal, Tests).
/// SQL Server nutzt EF-Migrationen (Ordner Migrations), SQLite legt das Schema direkt an.
/// </summary>
public static class Database
{
    public static void AddDmzDatabase(this WebApplicationBuilder builder)
    {
        var provider = builder.Configuration["Database:Provider"] ?? "Sqlite";
        var connection = builder.Configuration.GetConnectionString("Default") ?? "Data Source=dmz-moodle.db";
        builder.Services.AddDbContext<AppDbContext>(o =>
        {
            if (provider.Equals("SqlServer", StringComparison.OrdinalIgnoreCase))
            {
                // Azure SQL Free Tier pausiert nach Leerlauf: erste Verbindung kann dauern, daher Wiederholungen.
                o.UseSqlServer(connection, sql => sql.EnableRetryOnFailure(maxRetryCount: 6, maxRetryDelay: TimeSpan.FromSeconds(10), errorNumbersToAdd: null));
            }
            else
            {
                o.UseSqlite(connection);
            }
        });
    }

    public static async Task InitializeDatabaseAsync(IServiceProvider services, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        if (db.Database.IsSqlServer()) await db.Database.MigrateAsync(ct);
        else await db.Database.EnsureCreatedAsync(ct);
    }
}

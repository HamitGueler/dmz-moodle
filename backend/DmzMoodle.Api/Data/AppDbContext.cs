using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Data;

/// <summary>
/// Datenbankzugriff über EF Core (README, Abschnitt 6). Produktiv Azure SQL (Free Tier),
/// lokal und in Tests SQLite. Das Modell ist für beide gleich.
/// </summary>
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<CourseMember> CourseMembers => Set<CourseMember>();
    public DbSet<Section> Sections => Set<Section>();
    public DbSet<Setting> Settings => Set<Setting>();
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // SQLite kann DateTimeOffset nicht sortieren oder vergleichen: dort als Zahl speichern.
        if (Database.IsSqlite())
            configurationBuilder.Properties<DateTimeOffset>().HaveConversion<Microsoft.EntityFrameworkCore.Storage.ValueConversion.DateTimeOffsetToBinaryConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(e =>
        {
            e.HasIndex(u => u.Username).IsUnique();
            e.Property(u => u.Username).HasMaxLength(32);
            e.Property(u => u.DisplayName).HasMaxLength(80);
            e.Property(u => u.PasswordHash).HasMaxLength(512);
            e.Property(u => u.SecurityStamp).HasMaxLength(64);
        });

        modelBuilder.Entity<Course>(e =>
        {
            e.Property(c => c.Title).HasMaxLength(120);
            e.Property(c => c.Description).HasMaxLength(4000);
            e.Property(c => c.EnrollmentKey).HasMaxLength(16);
            e.HasIndex(c => c.EnrollmentKey).IsUnique();
            e.HasIndex(c => c.Status);
            e.Property(c => c.Version).IsConcurrencyToken();
            e.HasMany(c => c.Members).WithOne(m => m.Course!).HasForeignKey(m => m.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(c => c.Sections).WithOne().HasForeignKey(s => s.CourseId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CourseMember>(e =>
        {
            e.HasKey(m => new { m.CourseId, m.UserId });
            e.HasIndex(m => m.UserId);
            e.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Section>(e =>
        {
            e.Property(s => s.Title).HasMaxLength(120);
            e.Property(s => s.Summary).HasMaxLength(2000);
            e.Property(s => s.Version).IsConcurrencyToken();
            e.HasIndex(s => new { s.CourseId, s.Position });
        });

        modelBuilder.Entity<Setting>(e =>
        {
            e.HasKey(s => s.Key);
            e.Property(s => s.Key).HasMaxLength(64);
            e.Property(s => s.Value).HasMaxLength(256);
        });

        modelBuilder.Entity<AuditEntry>(e =>
        {
            e.Property(a => a.Action).HasMaxLength(64);
            e.Property(a => a.EntityType).HasMaxLength(32);
            e.Property(a => a.EntityId).HasMaxLength(64);
            e.Property(a => a.Note).HasMaxLength(512);
            e.HasIndex(a => a.At);
        });
    }
}

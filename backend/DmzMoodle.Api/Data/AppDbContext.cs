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
    public DbSet<Material> Materials => Set<Material>();
    public DbSet<Circle> Circles => Set<Circle>();
    public DbSet<CourseCircle> CourseCircles => Set<CourseCircle>();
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
            // Kreis gelöscht → Konten bleiben, ohne Kreis (der Dienst löscht nur leere Kreise).
            e.HasOne(u => u.Circle).WithMany().HasForeignKey(u => u.CircleId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(u => new { u.CircleId, u.CircleStatus });
            e.ToTable(t => t.HasCheckConstraint("CK_Users_Circle", "(\"CircleId\" IS NULL AND \"CircleStatus\" = 0) OR (\"CircleId\" IS NOT NULL AND \"CircleStatus\" IN (1, 2))"));
        });

        modelBuilder.Entity<Circle>(e =>
        {
            e.Property(c => c.Name).HasMaxLength(80);
            e.Property(c => c.Description).HasMaxLength(500);
            e.HasIndex(c => c.Name).IsUnique();
        });

        modelBuilder.Entity<CourseCircle>(e =>
        {
            e.HasKey(cc => new { cc.CourseId, cc.CircleId });
            e.HasIndex(cc => cc.CircleId);
            e.HasOne(cc => cc.Circle).WithMany().HasForeignKey(cc => cc.CircleId).OnDelete(DeleteBehavior.Restrict);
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
            e.HasMany(c => c.Circles).WithOne().HasForeignKey(cc => cc.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(c => c.Audience);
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
            e.HasMany(s => s.Materials).WithOne().HasForeignKey(m => m.SectionId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Material>(e =>
        {
            e.Property(m => m.Title).HasMaxLength(120);
            e.Property(m => m.Url).HasMaxLength(2000);
            e.Property(m => m.StorageKey).HasMaxLength(200);
            e.Property(m => m.FileName).HasMaxLength(200);
            e.Property(m => m.ContentType).HasMaxLength(120);
            e.Property(m => m.Version).IsConcurrencyToken();
            e.HasIndex(m => new { m.SectionId, m.Position });
            e.HasIndex(m => m.StorageKey);
            // Genau ein Inhalt passend zur Art.
            e.ToTable(t => t.HasCheckConstraint("CK_Materials_Kind",
                "(\"Kind\" = 0 AND \"Body\" IS NOT NULL AND \"Url\" IS NULL AND \"StorageKey\" IS NULL) OR " +
                "(\"Kind\" = 1 AND \"Url\" IS NOT NULL AND \"Body\" IS NULL AND \"StorageKey\" IS NULL) OR " +
                "(\"Kind\" = 2 AND \"StorageKey\" IS NOT NULL AND \"FileName\" IS NOT NULL AND \"ContentType\" IS NOT NULL AND \"Size\" IS NOT NULL AND \"Body\" IS NULL AND \"Url\" IS NULL)"));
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

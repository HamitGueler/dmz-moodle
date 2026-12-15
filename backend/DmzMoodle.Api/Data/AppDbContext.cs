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
    public DbSet<Quiz> Quizzes => Set<Quiz>();
    public DbSet<QuizQuestion> QuizQuestions => Set<QuizQuestion>();
    public DbSet<QuizOption> QuizOptions => Set<QuizOption>();
    public DbSet<QuizSubmission> QuizSubmissions => Set<QuizSubmission>();
    public DbSet<QuizAnswer> QuizAnswers => Set<QuizAnswer>();
    public DbSet<QuizImage> QuizImages => Set<QuizImage>();
    public DbSet<QuizStart> QuizStarts => Set<QuizStart>();
    public DbSet<ClientError> ClientErrors => Set<ClientError>();
    public DbSet<Setting> Settings => Set<Setting>();
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();
    public DbSet<Notice> Notices => Set<Notice>();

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
            e.Property(c => c.BannerColor).HasMaxLength(7);
            e.Property(c => c.BannerImageKey).HasMaxLength(64);
            e.Property(c => c.BannerImageType).HasMaxLength(32);
            e.ToTable(t => t.HasCheckConstraint("CK_Courses_BannerImage", "(\"BannerImageKey\" IS NULL AND \"BannerImageType\" IS NULL) OR (\"BannerImageKey\" IS NOT NULL AND \"BannerImageType\" IS NOT NULL)"));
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
            e.HasMany(s => s.Quizzes).WithOne().HasForeignKey(q => q.SectionId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Quiz>(e =>
        {
            e.Property(q => q.Title).HasMaxLength(120);
            e.Property(q => q.Description).HasMaxLength(2000);
            e.Property(q => q.Version).IsConcurrencyToken();
            e.HasIndex(q => new { q.SectionId, q.Position });
            e.ToTable(t => t.HasCheckConstraint("CK_Quizzes_Options", "\"MaxAttempts\" BETWEEN 1 AND 5 AND (\"TimeLimitMinutes\" IS NULL OR \"TimeLimitMinutes\" BETWEEN 1 AND 300) AND (\"PassPercent\" IS NULL OR \"PassPercent\" BETWEEN 1 AND 100)"));
            e.HasMany(q => q.Questions).WithOne().HasForeignKey(x => x.QuizId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(q => q.Submissions).WithOne().HasForeignKey(x => x.QuizId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuizQuestion>(e =>
        {
            e.Property(q => q.Prompt).HasMaxLength(2000);
            e.Property(q => q.SampleAnswer).HasMaxLength(4000);
            e.HasIndex(q => new { q.QuizId, q.Position });
            e.HasMany(q => q.Options).WithOne().HasForeignKey(o => o.QuestionId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(q => q.ImageId);
            // Kein zweiter Kaskadenpfad (SQL Server): Bilder hängen am Kurs, Fragen am Quiz.
            e.HasOne<QuizImage>().WithMany().HasForeignKey(q => q.ImageId).OnDelete(DeleteBehavior.NoAction);
            e.ToTable(t => t.HasCheckConstraint("CK_QuizQuestions_Points", "\"Points\" BETWEEN 0 AND 100"));
        });

        modelBuilder.Entity<QuizImage>(e =>
        {
            e.Property(i => i.StorageKey).HasMaxLength(64);
            e.Property(i => i.FileName).HasMaxLength(120);
            e.Property(i => i.ContentType).HasMaxLength(100);
            e.HasIndex(i => i.CourseId);
            e.HasOne<Course>().WithMany().HasForeignKey(i => i.CourseId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<QuizOption>(e =>
        {
            e.Property(o => o.Text).HasMaxLength(500);
            e.HasIndex(o => new { o.QuestionId, o.Position });
        });

        modelBuilder.Entity<QuizSubmission>(e =>
        {
            e.HasIndex(s => new { s.QuizId, s.UserId, s.Attempt }).IsUnique();
            e.HasIndex(s => s.UserId);
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(s => s.Answers).WithOne().HasForeignKey(a => a.SubmissionId).OnDelete(DeleteBehavior.Cascade);
            e.ToTable(t => t.HasCheckConstraint("CK_QuizSubmissions_Score", "\"Score\" >= 0 AND \"Score\" <= \"MaxScore\""));
        });

        modelBuilder.Entity<QuizStart>(e =>
        {
            e.HasIndex(x => new { x.QuizId, x.UserId, x.Attempt }).IsUnique();
            e.HasOne<Quiz>().WithMany().HasForeignKey(x => x.QuizId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<QuizAnswer>(e =>
        {
            e.Property(a => a.SelectedOptionIds).HasMaxLength(400);
            e.Property(a => a.Text).HasMaxLength(4000);
            e.Property(a => a.FileKey).HasMaxLength(64);
            e.Property(a => a.FileName).HasMaxLength(120);
            e.Property(a => a.FileContentType).HasMaxLength(100);
            e.HasIndex(a => new { a.SubmissionId, a.QuestionId }).IsUnique();
            e.HasIndex(a => a.QuestionId);
            // Kein zweiter Kaskadenpfad (SQL Server): Fragen und Abgaben hängen beide am Quiz.
            e.HasOne<QuizQuestion>().WithMany().HasForeignKey(a => a.QuestionId).OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<Notice>(e =>
        {
            e.Property(n => n.Title).HasMaxLength(120);
            e.Property(n => n.Body).HasMaxLength(2000);
            e.Property(n => n.Version).IsConcurrencyToken();
            e.HasOne<Course>().WithMany().HasForeignKey(n => n.CourseId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Circle>().WithMany().HasForeignKey(n => n.CircleId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(n => n.CreatedById).OnDelete(DeleteBehavior.NoAction);
            e.HasIndex(n => n.CourseId);
            e.HasIndex(n => n.CircleId);
            e.HasIndex(n => n.CreatedById);
            e.ToTable(t => t.HasCheckConstraint("CK_Notices_Target", "(\"CourseId\" IS NOT NULL AND \"CircleId\" IS NULL) OR (\"CourseId\" IS NULL AND \"CircleId\" IS NOT NULL)"));
        });

        modelBuilder.Entity<ClientError>(e =>
        {
            e.Property(x => x.UserName).HasMaxLength(80);
            e.Property(x => x.Role).HasMaxLength(16);
            e.Property(x => x.Source).HasMaxLength(16);
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Message).HasMaxLength(500);
            e.Property(x => x.Stack).HasMaxLength(4000);
            e.Property(x => x.ComponentStack).HasMaxLength(4000);
            e.Property(x => x.Action).HasMaxLength(64);
            e.Property(x => x.Platform).HasMaxLength(20);
            e.Property(x => x.AppVersion).HasMaxLength(20);
            e.HasIndex(x => x.ReceivedAt);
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

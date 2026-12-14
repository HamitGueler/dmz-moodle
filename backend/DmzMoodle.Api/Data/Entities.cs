using DmzMoodle.Domain;

namespace DmzMoodle.Api.Data;

/// <summary>Benutzerkonto. Passwort nur als PBKDF2-Hash (ASP.NET Core Identity PasswordHasher).</summary>
public sealed class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Kleingeschrieben, eindeutig.</summary>
    public required string Username { get; set; }
    public required string DisplayName { get; set; }
    public UserRole Role { get; set; } = UserRole.Student;
    public string PasswordHash { get; set; } = string.Empty;
    public bool Disabled { get; set; }
    /// <summary>Muss beim nächsten Anmelden ein neues Passwort setzen (z. B. nach Zurücksetzen durch Admin).</summary>
    public bool MustChangePassword { get; set; }
    /// <summary>Wechselt bei Passwort-, Rollenänderung oder Sperre und macht alte Tokens ungültig.</summary>
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");
    public DateTimeOffset CreatedAt { get; set; }
    /// <summary>Kreis des Kontos; null genau dann, wenn <see cref="CircleStatus"/> None ist (CHECK in der Datenbank).</summary>
    public Guid? CircleId { get; set; }
    public CircleStatus CircleStatus { get; set; } = CircleStatus.None;
    public Circle? Circle { get; set; }
}

/// <summary>Kreis der Gemeinschaft, z. B. „Aktiver Brüderkreis 2 (20–30)“. Angelegt von Admins.</summary>
public sealed class Circle
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Name { get; set; }
    public string Description { get; set; } = string.Empty;
    public int Position { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

/// <summary>Zuordnung Kurs ↔ Kreis für Kurse mit Zielgruppe „Kreise“.</summary>
public sealed class CourseCircle
{
    public Guid CourseId { get; set; }
    public Guid CircleId { get; set; }
    public Circle? Circle { get; set; }
}

public sealed class Course
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Title { get; set; }
    public string Description { get; set; } = string.Empty;
    public CourseStatus Status { get; set; } = CourseStatus.Draft;
    /// <summary>Einschreibeschlüssel; null = Selbsteinschreibung aus.</summary>
    public string? EnrollmentKey { get; set; }
    public Guid CreatedById { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    /// <summary>Optimistische Sperre: wird bei jeder Änderung neu gesetzt und als ETag ausgeliefert.</summary>
    public Guid Version { get; set; } = Guid.NewGuid();
    public CourseAudience Audience { get; set; } = CourseAudience.Enrolled;

    public List<CourseMember> Members { get; set; } = [];
    public List<Section> Sections { get; set; } = [];
    public List<CourseCircle> Circles { get; set; } = [];
}

public sealed class CourseMember
{
    public Guid CourseId { get; set; }
    public Guid UserId { get; set; }
    public CourseRole Role { get; set; }
    public DateTimeOffset JoinedAt { get; set; }

    public Course? Course { get; set; }
    public User? User { get; set; }
}

/// <summary>Abschnitt eines Kurses (z. B. „Woche 1“ oder „Thema: Gebet“) mit seinen Materialien.</summary>
public sealed class Section
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CourseId { get; set; }
    public required string Title { get; set; }
    public string Summary { get; set; } = string.Empty;
    public int Position { get; set; }
    public bool Visible { get; set; } = true;
    public Guid Version { get; set; } = Guid.NewGuid();
    public List<Material> Materials { get; set; } = [];
}

/// <summary>
/// Lernmaterial in einem Abschnitt. Je nach Art ist genau ein Inhalt gesetzt (CHECK in der Datenbank):
/// Text → Body (Markdown), Link → Url, Datei → StorageKey mit Name, Typ und Größe.
/// </summary>
public sealed class Material
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SectionId { get; set; }
    public MaterialKind Kind { get; set; }
    public required string Title { get; set; }
    public string? Body { get; set; }
    public string? Url { get; set; }
    public string? StorageKey { get; set; }
    public string? FileName { get; set; }
    public string? ContentType { get; set; }
    public long? Size { get; set; }
    public int Position { get; set; }
    public Guid CreatedById { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Einstellungen als Schlüssel/Wert (z. B. Gemeinschaftscode).</summary>
public sealed class Setting
{
    public required string Key { get; set; }
    public required string Value { get; set; }
}

/// <summary>Protokoll wichtiger Aktionen (wer, wann, was). Bleibt auch nach Löschungen erhalten.</summary>
public sealed class AuditEntry
{
    public long Id { get; set; }
    public DateTimeOffset At { get; set; }
    public Guid ActorId { get; set; }
    public required string Action { get; set; }
    public required string EntityType { get; set; }
    public required string EntityId { get; set; }
    public string? Note { get; set; }
}

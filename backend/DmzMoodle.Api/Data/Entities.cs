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
    /// <summary>Bannerfarbe aus der festen Palette (Validation.BannerColors); null = automatisch aus der ID.</summary>
    public string? BannerColor { get; set; }
    /// <summary>Bannerbild im Dateispeicher (nur PNG, JPEG, WebP); null = kein Bild.</summary>
    public string? BannerImageKey { get; set; }
    public string? BannerImageType { get; set; }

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
    public List<Quiz> Quizzes { get; set; } = [];
}

/// <summary>Quiz bzw. Aufgabenblatt in einem Abschnitt. Erst nach „Sichtbar“ für Teilnehmende.</summary>
public sealed class Quiz
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SectionId { get; set; }
    public required string Title { get; set; }
    public string Description { get; set; } = string.Empty;
    /// <summary>Pflicht (true) oder freiwillig.</summary>
    public bool Required { get; set; }
    /// <summary>Abgabefrist; null = keine Frist.</summary>
    public DateTimeOffset? DueAt { get; set; }
    public bool Visible { get; set; }
    /// <summary>Abschlusstest-Optionen: Zeitlimit (Minuten), Fragen mischen, Versuche, Bestehensgrenze (%), Ergebnis erst nach der Frist.</summary>
    public int? TimeLimitMinutes { get; set; }
    public bool ShuffleQuestions { get; set; }
    public int MaxAttempts { get; set; } = 1;
    public int? PassPercent { get; set; }
    public bool ResultAfterDue { get; set; }
    public int Position { get; set; }
    public Guid CreatedById { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
    public List<QuizQuestion> Questions { get; set; } = [];
    public List<QuizSubmission> Submissions { get; set; } = [];
}

public sealed class QuizQuestion
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid QuizId { get; set; }
    public QuestionKind Kind { get; set; }
    public required string Prompt { get; set; }
    public int Points { get; set; } = 1;
    public int Position { get; set; }
    /// <summary>Musterlösung für Textaufgaben (nur für Lehrkräfte und nach der Abgabe sichtbar).</summary>
    public string? SampleAnswer { get; set; }
    /// <summary>Bild zur Frage (Bild-Frage); null = kein Bild.</summary>
    public Guid? ImageId { get; set; }
    public List<QuizOption> Options { get; set; } = [];
}

/// <summary>Bild zu einer Quizfrage. Hängt am Kurs; Datei im Dateispeicher, Typ aus der Endung.</summary>
public sealed class QuizImage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CourseId { get; set; }
    public required string StorageKey { get; set; }
    public required string FileName { get; set; }
    public required string ContentType { get; set; }
    public long Size { get; set; }
    public Guid CreatedById { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class QuizOption
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid QuestionId { get; set; }
    public required string Text { get; set; }
    public bool IsCorrect { get; set; }
    public int Position { get; set; }
}

/// <summary>Abgabe einer Person; je Quiz und Person höchstens eine (eindeutiger Index).</summary>
public sealed class QuizSubmission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid QuizId { get; set; }
    public Guid UserId { get; set; }
    /// <summary>Nummer des Versuchs ab 1.</summary>
    public int Attempt { get; set; } = 1;
    public DateTimeOffset SubmittedAt { get; set; }
    public SubmissionStatus Status { get; set; }
    /// <summary>Erreichte Punkte; bei AwaitingReview nur die schon bewerteten.</summary>
    public int Score { get; set; }
    public int MaxScore { get; set; }
    public DateTimeOffset? GradedAt { get; set; }
    public Guid? GradedById { get; set; }
    public User? User { get; set; }
    public List<QuizAnswer> Answers { get; set; } = [];
}

/// <summary>
/// Antwort auf eine Frage. Gewählte Optionen als Liste von IDs in einer Spalte: Abgaben sind
/// unveränderliche Momentaufnahmen, und Fragen lassen sich nach der ersten Abgabe nicht mehr ändern.
/// </summary>
public sealed class QuizAnswer
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SubmissionId { get; set; }
    public Guid QuestionId { get; set; }
    public string SelectedOptionIds { get; set; } = string.Empty;
    public string? Text { get; set; }
    /// <summary>null = noch nicht bewertet (Textaufgabe).</summary>
    public int? Points { get; set; }
    /// <summary>Datei-Abgabe und Audio-Antwort: Datei im Dateispeicher.</summary>
    public string? FileKey { get; set; }
    public string? FileName { get; set; }
    public string? FileContentType { get; set; }
    public long? FileSize { get; set; }
}

/// <summary>Fehler aus den Apps (zentrales Fehlerprotokoll, README Abschnitt 8). Bereinigt gespeichert.</summary>
public sealed class ClientError
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTimeOffset ReceivedAt { get; set; }
    public DateTimeOffset At { get; set; }
    public Guid? UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public required string Source { get; set; }
    public required string Name { get; set; }
    public required string Message { get; set; }
    public string? Stack { get; set; }
    public string? ComponentStack { get; set; }
    public bool Fatal { get; set; }
    public string? Action { get; set; }
    public int? Status { get; set; }
    public string? Platform { get; set; }
    public string? AppVersion { get; set; }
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

/// <summary>
/// Hinweis oder Termin (README, Abschnitt 5 „Hinweise und Fristen“), z. B. „Diese Woche fällt der Kreis aus“
/// oder „Referat bis 20.12.“. Gehört genau zu einem Kurs oder einem Kreis (CHECK in der Datenbank).
/// </summary>
public sealed class Notice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? CourseId { get; set; }
    public Guid? CircleId { get; set; }
    public required string Title { get; set; }
    public string Body { get; set; } = string.Empty;
    /// <summary>Termin oder Frist; null = reiner Hinweis.</summary>
    public DateTimeOffset? DueAt { get; set; }
    /// <summary>Ab diesem Zeitpunkt ausgeblendet; null = bleibt, bis jemand ihn löscht.</summary>
    public DateTimeOffset? ExpiresAt { get; set; }
    public Guid CreatedById { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Beginn eines Versuchs bei Quizzen mit Zeitlimit; der Server rechnet die Zeit, nicht die App.</summary>
public sealed class QuizStart
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid QuizId { get; set; }
    public Guid UserId { get; set; }
    public int Attempt { get; set; }
    public DateTimeOffset StartedAt { get; set; }
}

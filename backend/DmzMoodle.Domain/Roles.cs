namespace DmzMoodle.Domain;

/// <summary>Plattformweite Rolle eines Kontos (README, Abschnitt 4 „Rollen“).</summary>
public enum UserRole
{
    Student = 0,
    Teacher = 1,
    Admin = 2,
}

/// <summary>Rolle eines Kontos innerhalb eines Kurses.</summary>
public enum CourseRole
{
    Student = 0,
    Teacher = 1,
}

/// <summary>Lebenszyklus eines Kurses: Entwurf → veröffentlicht → archiviert (und zurück).</summary>
public enum CourseStatus
{
    Draft = 0,
    Published = 1,
    Archived = 2,
}

/// <summary>
/// Für wen ein Kurs gedacht ist (README, Abschnitt 5 „Kreise“): nur Eingeschriebene (Kursschlüssel oder
/// Lehrkraft) oder bestimmte Kreise. Eine Zielgruppe „ganze Gemeinschaft“ gibt es nicht (HG, 14.12.2026):
/// wer nicht zum Kreis gehört, kommt nur mit dem Kursschlüssel hinein. Wert 1 war früher „Community“
/// und bleibt frei, damit gespeicherte Werte eindeutig bleiben.
/// </summary>
public enum CourseAudience
{
    Enrolled = 0,
    Circles = 2,
}

/// <summary>
/// Zugehörigkeit eines Kontos zu seinem Kreis. Eine selbst gewählte Zugehörigkeit ist erst nach
/// Bestätigung durch Lehrkraft oder Admin wirksam (Kreise trennen nach Geschlecht und Alter).
/// </summary>
public enum CircleStatus
{
    None = 0,
    Pending = 1,
    Confirmed = 2,
}

/// <summary>Art eines Lernmaterials in einem Abschnitt.</summary>
public enum MaterialKind
{
    Text = 0,
    Link = 1,
    File = 2,
}

/// <summary>
/// Fragetypen im Quiz. Cloze = Lückentext (Lücken „___“ im Fragetext, je Lücke eine Option mit den
/// erlaubten Antworten, durch „|“ getrennt), Matching = Zuordnung (Option „links\trechts“), Ordering =
/// Reihenfolge (Optionen in richtiger Reihenfolge gespeichert), ShortAnswer = Kurzantwort (Optionen =
/// akzeptierte Antworten, Rest wird von Hand bewertet; Musterlösung nach der Abgabe), FileUpload =
/// Datei-Abgabe (Hausaufgabe) und Audio = Audio-Antwort (Aufnahme oder Audiodatei), beide von Hand bewertet.
/// </summary>
public enum QuestionKind
{
    SingleChoice = 0,
    MultipleChoice = 1,
    TrueFalse = 2,
    Text = 3,
    Cloze = 4,
    Matching = 5,
    Ordering = 6,
    ShortAnswer = 7,
    FileUpload = 8,
    Audio = 9,
}

/// <summary>Stand einer Abgabe: automatisch bewertet oder wartet auf Bewertung von Freitext-Antworten.</summary>
public enum SubmissionStatus
{
    AwaitingReview = 0,
    Graded = 1,
}

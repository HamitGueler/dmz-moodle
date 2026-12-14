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

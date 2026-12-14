namespace DmzMoodle.Domain;

/// <summary>
/// Berechtigungsregeln für Kurse (README, Abschnitt 5). Reine Funktionen ohne Infrastruktur,
/// damit sie vollständig per Unit-Test geprüft werden können. Der Server ist die einzige
/// Instanz, die diese Regeln anwendet; die App blendet nur passend Knöpfe ein.
/// </summary>
public static class CourseAccess
{
    /// <summary>Lehrkräfte und Admins dürfen Kurse anlegen.</summary>
    public static bool CanCreateCourse(UserRole role) => role is UserRole.Teacher or UserRole.Admin;

    /// <summary>
    /// Kurs sehen: Admin immer; Lehrkräfte des Kurses immer; Schüler nur, wenn eingeschrieben
    /// und der Kurs nicht im Entwurf ist (archivierte Kurse bleiben lesbar).
    /// </summary>
    public static bool CanView(UserRole role, CourseRole? membership, CourseStatus status) =>
        role == UserRole.Admin
        || membership == CourseRole.Teacher
        || (membership == CourseRole.Student && status != CourseStatus.Draft);

    /// <summary>Kurs bearbeiten, Abschnitte und Teilnehmende verwalten: Admin oder Lehrkraft des Kurses.</summary>
    public static bool CanManage(UserRole role, CourseRole? membership) =>
        role == UserRole.Admin || (membership == CourseRole.Teacher && role != UserRole.Student);

    /// <summary>Inhalte ändern geht nur, solange der Kurs nicht archiviert ist.</summary>
    public static bool CanEditContent(UserRole role, CourseRole? membership, CourseStatus status) =>
        CanManage(role, membership) && status != CourseStatus.Archived;

    /// <summary>
    /// Löschen ist endgültig und daher nur für Entwürfe und archivierte Kurse erlaubt.
    /// Ein veröffentlichter Kurs muss zuerst archiviert werden (Schutz vor versehentlichem Löschen).
    /// </summary>
    public static bool CanDelete(UserRole role, CourseRole? membership, CourseStatus status) =>
        CanManage(role, membership) && status != CourseStatus.Published;

    /// <summary>Selbst einschreiben per Schlüssel geht nur in veröffentlichte Kurse.</summary>
    public static bool CanSelfEnroll(CourseStatus status) => status == CourseStatus.Published;

    /// <summary>Erlaubte Statuswechsel.</summary>
    public static bool IsAllowedTransition(CourseStatus from, CourseStatus to) => (from, to) switch
    {
        (CourseStatus.Draft, CourseStatus.Published) => true,
        (CourseStatus.Published, CourseStatus.Draft) => true,
        (CourseStatus.Published, CourseStatus.Archived) => true,
        (CourseStatus.Draft, CourseStatus.Archived) => true,
        (CourseStatus.Archived, CourseStatus.Draft) => true,
        _ => false,
    };

    /// <summary>Sichtbare Abschnitte: Verwaltende sehen alle, Schüler nur sichtbare.</summary>
    public static bool CanSeeSection(bool canManage, bool sectionVisible) => canManage || sectionVisible;
}

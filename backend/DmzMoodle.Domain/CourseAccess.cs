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
    /// Kurs sehen: Admin immer; Lehrkräfte des Kurses immer; Eingeschriebene, solange der Kurs
    /// kein Entwurf ist (archivierte Kurse bleiben lesbar); alle anderen nur veröffentlichte Kurse,
    /// die sie über die Zielgruppe erreichen (<paramref name="reachesUser"/>, siehe <see cref="Reaches"/>).
    /// </summary>
    public static bool CanView(UserRole role, CourseRole? membership, CourseStatus status, bool reachesUser = false) =>
        role == UserRole.Admin
        || membership == CourseRole.Teacher
        || (membership == CourseRole.Student && status != CourseStatus.Draft)
        || (reachesUser && status == CourseStatus.Published);

    /// <summary>
    /// Erreicht ein Kurs das Konto über seine Zielgruppe? Nur Kreiskurse, und nur Konten mit
    /// <b>bestätigter</b> Zugehörigkeit zu einem der Kreise. Alle anderen brauchen den Kursschlüssel.
    /// </summary>
    public static bool Reaches(CourseAudience audience, CircleStatus circleStatus, bool userCircleIsCourseCircle) => audience switch
    {
        CourseAudience.Circles => circleStatus == CircleStatus.Confirmed && userCircleIsCourseCircle,
        _ => false,
    };

    /// <summary>Kreise anlegen, umbenennen, löschen: nur Admins.</summary>
    public static bool CanManageCircles(UserRole role) => role == UserRole.Admin;

    /// <summary>Personen Kreisen zuordnen und Kreiswahl bestätigen: Lehrkräfte und Admins.</summary>
    public static bool CanAssignCircles(UserRole role) => role is UserRole.Teacher or UserRole.Admin;

    /// <summary>Einen Kurs kopieren darf, wer ihn verwalten und selbst Kurse anlegen darf.</summary>
    public static bool CanCopy(UserRole role, CourseRole? membership) => CanCreateCourse(role) && CanManage(role, membership);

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

/// <summary>Regeln für Quizze (README, Abschnitt 5 „Quizze“).</summary>
public static class QuizRules
{
    /// <summary>Verwaltende sehen alles; Teilnehmende nur sichtbare Quizze in sichtbaren Abschnitten.</summary>
    public static bool CanSee(bool canManage, bool sectionVisible, bool quizVisible) => canManage || (sectionVisible && quizVisible);

    public static bool IsOverdue(DateTimeOffset? dueAt, DateTimeOffset now) => dueAt is { } due && now > due;

    /// <summary>Abgeben: nicht als Kursleitung, nur einmal, nur sichtbar, im veröffentlichten Kurs und vor der Frist.</summary>
    public static bool CanSubmit(bool canManage, CourseStatus status, bool quizVisible, DateTimeOffset? dueAt, DateTimeOffset now, bool alreadySubmitted) =>
        !canManage && !alreadySubmitted && quizVisible && status == CourseStatus.Published && !IsOverdue(dueAt, now);

    /// <summary>Zusatzzeit für Übertragung und Uhrabweichung beim Zeitlimit.</summary>
    public static readonly TimeSpan TimeGrace = TimeSpan.FromSeconds(30);

    /// <summary>Abgabe nach Ablauf des Zeitlimits (plus Zusatzzeit)? Ohne Limit nie.</summary>
    public static bool IsTimeUp(int? timeLimitMinutes, DateTimeOffset startedAt, DateTimeOffset now) =>
        timeLimitMinutes is { } m && now > startedAt.AddMinutes(m) + TimeGrace;

    /// <summary>Ergebnis erst nach der Frist: bis dahin sehen Teilnehmende weder Punkte noch Lösungen.</summary>
    public static bool IsResultHidden(bool resultAfterDue, DateTimeOffset? dueAt, DateTimeOffset now) => resultAfterDue && dueAt is { } due && now <= due;

    /// <summary>Lösungen erst, wenn keine Wiederholung mehr möglich ist (sonst wären sie für den nächsten Versuch verraten).</summary>
    public static bool AreSolutionsVisible(bool canManage, bool hasSubmission, bool resultHidden, bool attemptsLeft) =>
        canManage || (hasSubmission && !resultHidden && !attemptsLeft);

    /// <summary>Bestanden: Punkte erreichen die Grenze in Prozent; ohne Grenze null.</summary>
    public static bool? Passed(int? passPercent, int score, int maxScore) =>
        passPercent is { } p ? maxScore > 0 && score * 100 >= p * maxScore : null;
}

/// <summary>
/// Hinweise und Termine (README, Abschnitt 5 „Hinweise und Fristen“): gehören zu einem Kurs oder zu einem
/// Kreis, mit optionalem Termin und Ablaufdatum. Nach dem Ablauf verschwinden sie von selbst.
/// </summary>
public static class NoticeRules
{
    /// <summary>Kurs-Hinweise schreibt, wer den Kursinhalt ändern darf.</summary>
    public static bool CanPostToCourse(UserRole role, CourseRole? membership, CourseStatus status) => CourseAccess.CanEditContent(role, membership, status);

    /// <summary>Kreis-Hinweise schreiben Lehrkräfte und Admins (wie Kreise zuordnen).</summary>
    public static bool CanPostToCircle(UserRole role) => CourseAccess.CanAssignCircles(role);

    /// <summary>Kreis-Hinweise sehen bestätigte Mitglieder des Kreises sowie Lehrkräfte und Admins.</summary>
    public static bool CanSeeCircleNotice(UserRole role, bool confirmedMember) => confirmedMember || CourseAccess.CanAssignCircles(role);

    /// <summary>Aktiv bis einschließlich kurz vor dem Ablaufzeitpunkt; ohne Ablaufdatum immer.</summary>
    public static bool IsActive(DateTimeOffset? expiresAt, DateTimeOffset now) => expiresAt is not { } end || now < end;
}

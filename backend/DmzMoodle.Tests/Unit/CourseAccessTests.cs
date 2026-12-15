using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Unit;

public class CourseAccessTests
{
    [Theory]
    [InlineData(UserRole.Student, false)]
    [InlineData(UserRole.Teacher, true)]
    [InlineData(UserRole.Admin, true)]
    public void Nur_Lehrkraefte_und_Admins_legen_Kurse_an(UserRole role, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanCreateCourse(role));

    [Theory]
    // Admin sieht alles
    [InlineData(UserRole.Admin, null, CourseStatus.Draft, true)]
    // Lehrkraft des Kurses sieht auch Entwürfe
    [InlineData(UserRole.Teacher, CourseRole.Teacher, CourseStatus.Draft, true)]
    // Fremde Lehrkraft sieht nichts
    [InlineData(UserRole.Teacher, null, CourseStatus.Published, false)]
    // Schüler: nur eingeschrieben und nicht im Entwurf
    [InlineData(UserRole.Student, CourseRole.Student, CourseStatus.Draft, false)]
    [InlineData(UserRole.Student, CourseRole.Student, CourseStatus.Published, true)]
    [InlineData(UserRole.Student, CourseRole.Student, CourseStatus.Archived, true)]
    [InlineData(UserRole.Student, null, CourseStatus.Published, false)]
    public void Sichtbarkeit(UserRole role, CourseRole? membership, CourseStatus status, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanView(role, membership, status));

    [Theory]
    [InlineData(UserRole.Admin, null, true)]
    [InlineData(UserRole.Teacher, CourseRole.Teacher, true)]
    [InlineData(UserRole.Teacher, CourseRole.Student, false)]
    [InlineData(UserRole.Teacher, null, false)]
    [InlineData(UserRole.Student, CourseRole.Student, false)]
    // Herabgestufte Lehrkraft darf trotz alter Kursrolle nichts mehr verwalten.
    [InlineData(UserRole.Student, CourseRole.Teacher, false)]
    public void Verwalten(UserRole role, CourseRole? membership, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanManage(role, membership));

    [Theory]
    [InlineData(CourseStatus.Draft, true)]
    [InlineData(CourseStatus.Published, false)]
    [InlineData(CourseStatus.Archived, true)]
    public void Loeschen_nur_bei_Entwurf_oder_Archiv(CourseStatus status, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanDelete(UserRole.Teacher, CourseRole.Teacher, status));

    [Fact]
    public void Archivierte_Kurse_sind_schreibgeschuetzt() =>
        Assert.False(CourseAccess.CanEditContent(UserRole.Admin, null, CourseStatus.Archived));

    [Theory]
    [InlineData(CourseStatus.Draft, CourseStatus.Published, true)]
    [InlineData(CourseStatus.Published, CourseStatus.Archived, true)]
    [InlineData(CourseStatus.Archived, CourseStatus.Draft, true)]
    [InlineData(CourseStatus.Archived, CourseStatus.Published, false)]
    [InlineData(CourseStatus.Draft, CourseStatus.Draft, false)]
    public void Statuswechsel(CourseStatus from, CourseStatus to, bool expected) =>
        Assert.Equal(expected, CourseAccess.IsAllowedTransition(from, to));

    [Theory]
    [InlineData(CourseStatus.Published, true)]
    [InlineData(CourseStatus.Draft, false)]
    [InlineData(CourseStatus.Archived, false)]
    public void Selbsteinschreibung_nur_in_veroeffentlichte_Kurse(CourseStatus status, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanSelfEnroll(status));

    [Theory]
    [InlineData(CourseAudience.Enrolled, CircleStatus.Confirmed, true, false)]
    [InlineData(CourseAudience.Enrolled, CircleStatus.None, false, false)]
    [InlineData(CourseAudience.Circles, CircleStatus.Confirmed, true, true)]
    [InlineData(CourseAudience.Circles, CircleStatus.Pending, true, false)]
    [InlineData(CourseAudience.Circles, CircleStatus.Confirmed, false, false)]
    public void Zielgruppe_erreicht_nur_passende_Konten(CourseAudience audience, CircleStatus status, bool match, bool expected) =>
        Assert.Equal(expected, CourseAccess.Reaches(audience, status, match));

    [Theory]
    [InlineData(CourseStatus.Published, true)]
    [InlineData(CourseStatus.Draft, false)]
    [InlineData(CourseStatus.Archived, false)]
    public void Ueber_Zielgruppe_nur_veroeffentlichte_Kurse_sichtbar(CourseStatus status, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanView(UserRole.Student, null, status, reachesUser: true));

    [Theory]
    [InlineData(UserRole.Teacher, CourseRole.Teacher, true)]
    [InlineData(UserRole.Teacher, null, false)]
    [InlineData(UserRole.Student, CourseRole.Teacher, false)]
    [InlineData(UserRole.Admin, null, true)]
    public void Kopieren(UserRole role, CourseRole? membership, bool expected) =>
        Assert.Equal(expected, CourseAccess.CanCopy(role, membership));

    [Fact]
    public void Kreise_verwaltet_nur_Admin_zuordnen_auch_Lehrkraft()
    {
        Assert.True(CourseAccess.CanManageCircles(UserRole.Admin));
        Assert.False(CourseAccess.CanManageCircles(UserRole.Teacher));
        Assert.True(CourseAccess.CanAssignCircles(UserRole.Teacher));
        Assert.False(CourseAccess.CanAssignCircles(UserRole.Student));
    }
}

/// <summary>Abschlusstest-Optionen: Zeitlimit, Bestehensgrenze, verzögertes Ergebnis.</summary>
public class QuizOptionRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 15, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Zeitlimit_gilt_mit_Zusatzzeit()
    {
        Assert.False(QuizRules.IsTimeUp(null, Now.AddDays(-5), Now));
        Assert.False(QuizRules.IsTimeUp(30, Now.AddMinutes(-30), Now.AddSeconds(29)));
        Assert.True(QuizRules.IsTimeUp(30, Now.AddMinutes(-31), Now));
    }

    [Theory]
    [InlineData(50, 5, 10, true)]
    [InlineData(50, 4, 10, false)]
    [InlineData(100, 10, 10, true)]
    public void Bestehensgrenze_in_Prozent(int percent, int score, int max, bool expected) =>
        Assert.Equal(expected, QuizRules.Passed(percent, score, max));

    [Fact]
    public void Ohne_Grenze_gibt_es_kein_Urteil() => Assert.Null(QuizRules.Passed(null, 5, 10));

    [Fact]
    public void Ergebnis_und_Loesungen_erst_nach_Frist_und_letztem_Versuch()
    {
        Assert.True(QuizRules.IsResultHidden(true, Now.AddHours(1), Now));
        Assert.False(QuizRules.IsResultHidden(true, Now.AddHours(-1), Now));
        Assert.False(QuizRules.IsResultHidden(false, Now.AddHours(1), Now));
        Assert.True(QuizRules.AreSolutionsVisible(true, false, false, true));
        Assert.False(QuizRules.AreSolutionsVisible(false, true, false, true));
        Assert.False(QuizRules.AreSolutionsVisible(false, true, true, false));
        Assert.True(QuizRules.AreSolutionsVisible(false, true, false, false));
    }

    [Theory]
    [InlineData(null, 1, null, false, false)]
    [InlineData(0, 1, null, false, true)]
    [InlineData(301, 1, null, false, true)]
    [InlineData(30, 6, null, false, true)]
    [InlineData(30, 3, 0, false, true)]
    [InlineData(30, 3, 60, true, true)]
    public void Optionen_werden_geprueft(int? limit, int attempts, int? pass, bool afterDue, bool invalid) =>
        Assert.Equal(invalid, Validation.QuizOptionsError(limit, attempts, pass, afterDue, null) is not null);
}

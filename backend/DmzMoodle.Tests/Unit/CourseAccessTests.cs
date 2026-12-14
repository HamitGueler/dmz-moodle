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
    [InlineData(CourseAudience.Community, CircleStatus.None, false, true)]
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

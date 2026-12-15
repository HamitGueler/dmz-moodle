using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Unit;

public class NoticeRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 15, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Aktiv_bis_zum_Ablauf_und_ohne_Ablauf_immer()
    {
        Assert.True(NoticeRules.IsActive(null, Now));
        Assert.True(NoticeRules.IsActive(Now.AddSeconds(1), Now));
        Assert.False(NoticeRules.IsActive(Now, Now));
        Assert.False(NoticeRules.IsActive(Now.AddDays(-1), Now));
    }

    [Fact]
    public void Schreiben_Kursleitung_bzw_Lehrkraefte_lesen_Kreis_nur_bestaetigte_Mitglieder()
    {
        Assert.True(NoticeRules.CanPostToCourse(UserRole.Teacher, CourseRole.Teacher, CourseStatus.Published));
        Assert.False(NoticeRules.CanPostToCourse(UserRole.Teacher, CourseRole.Teacher, CourseStatus.Archived));
        Assert.False(NoticeRules.CanPostToCourse(UserRole.Student, CourseRole.Student, CourseStatus.Published));
        Assert.True(NoticeRules.CanPostToCircle(UserRole.Teacher));
        Assert.False(NoticeRules.CanPostToCircle(UserRole.Student));
        Assert.True(NoticeRules.CanSeeCircleNotice(UserRole.Student, confirmedMember: true));
        Assert.False(NoticeRules.CanSeeCircleNotice(UserRole.Student, confirmedMember: false));
        Assert.True(NoticeRules.CanSeeCircleNotice(UserRole.Admin, confirmedMember: false));
    }

    [Fact]
    public void Ablaufdatum_in_der_Zukunft_und_nicht_vor_dem_Termin()
    {
        Assert.Null(Validation.NoticeDatesError(null, null, Now));
        Assert.Null(Validation.NoticeDatesError(Now.AddDays(1), Now.AddDays(2), Now));
        Assert.NotNull(Validation.NoticeDatesError(null, Now.AddMinutes(-1), Now));
        Assert.NotNull(Validation.NoticeDatesError(Now.AddDays(3), Now.AddDays(2), Now));
    }
}

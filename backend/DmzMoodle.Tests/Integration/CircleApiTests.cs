using System.Net.Http.Headers;
using System.Net;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

/// <summary>Kreise, Zielgruppen von Kursen und Kurs kopieren (README, Abschnitt 5).</summary>
public class CircleApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static async Task<CircleDto> CreateCircleAsync(HttpClient admin, string name)
    {
        var response = await admin.PostAsJsonAsync("/api/v1/circles", new CircleRequest(name, "Testkreis"));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CircleDto>(Json.Options))!;
    }

    private static async Task<CourseDetailDto> CreateCourseAsync(HttpClient teacher, string title, CourseAudience audience, params Guid[] circles)
    {
        var response = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest(title, "Beschreibung", audience, circles), Json.Options);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
    }

    private static async Task PublishAsync(HttpClient teacher, Guid id) =>
        (await teacher.PostAsJsonAsync($"/api/v1/courses/{id}/status", new StatusRequest(CourseStatus.Published), Json.Options)).EnsureSuccessStatusCode();

    private static async Task<List<Guid>> VisibleCourseIdsAsync(HttpClient client)
    {
        var page = await client.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses?pageSize=100", Json.Options);
        return page!.Items.Select(c => c.Id).ToList();
    }

    [Fact]
    public async Task Kreisliste_ist_ohne_Anmeldung_lesbar_aber_nur_Admins_legen_Kreise_an()
    {
        var admin = await factory.LoginAsync("admin");
        var circle = await CreateCircleAsync(admin, "Öffentlich sichtbarer Kreis");

        var anonymous = factory.CreateClient();
        var list = await anonymous.GetFromJsonAsync<List<CircleDto>>("/api/v1/circles", Json.Options);
        Assert.Contains(list!, c => c.Id == circle.Id);

        var teacher = await factory.LoginAsync("lehrer");
        Assert.Equal(HttpStatusCode.Forbidden, (await teacher.PostAsJsonAsync("/api/v1/circles", new CircleRequest("Lehrerkreis", null))).StatusCode);
        var student = await factory.LoginAsync("schueler");
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync($"/api/v1/circles/{circle.Id}/members")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync("/api/v1/circles", new CircleRequest("Öffentlich sichtbarer Kreis", null))).StatusCode);
    }

    [Fact]
    public async Task Kreiskurs_sieht_nur_bestaetigtes_Kreismitglied_ohne_Schluessel()
    {
        var admin = await factory.LoginAsync("admin");
        var brothers = await CreateCircleAsync(admin, "Brüder Test");
        var sisters = await CreateCircleAsync(admin, "Schwestern Test");
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Usul al-Fiqh Brüder", CourseAudience.Circles, brothers.Id);
        await PublishAsync(teacher, course.Id);

        // Kreis bei der Registrierung gewählt: erst nach Bestätigung sichtbar.
        var (member, memberUser) = await factory.RegisterStudentAsync("bruder.kreis", brothers.Id);
        Assert.Equal(CircleStatus.Pending, memberUser.CircleStatus);
        Assert.DoesNotContain(course.Id, await VisibleCourseIdsAsync(member));
        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);

        var pending = await teacher.GetFromJsonAsync<List<CircleMemberDto>>($"/api/v1/circles/{brothers.Id}/members", Json.Options);
        Assert.Contains(pending!, m => m.UserId == memberUser.Id && m.Status == CircleStatus.Pending);
        (await teacher.PostAsync($"/api/v1/circles/{brothers.Id}/members/{memberUser.Id}/confirm", null)).EnsureSuccessStatusCode();

        Assert.Contains(course.Id, await VisibleCourseIdsAsync(member));
        var view = await member.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{course.Id}", Json.Options);
        Assert.Null(view!.MyRole);
        Assert.False(view.Permissions.CanManage);
        Assert.Equal(CourseAudience.Circles, view.Audience);

        // Anderer Kreis sieht ihn nicht.
        var (other, _) = await factory.RegisterStudentAsync("schwester.kreis", sisters.Id);
        await teacher.PostAsJsonAsync($"/api/v1/circles/{sisters.Id}/members", new AssignCircleRequest("schwester.kreis"));
        Assert.DoesNotContain(course.Id, await VisibleCourseIdsAsync(other));
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);

        // Den eigenen Kreis ändert niemand selbst: dafür gibt es keinen Endpunkt mehr.
        Assert.Equal(HttpStatusCode.NotFound, (await member.PutAsJsonAsync("/api/v1/me/circle", new { circleId = sisters.Id })).StatusCode);
    }

    [Fact]
    public async Task Kurs_ohne_Kreis_nur_mit_Schluessel_und_unbekannte_Zielgruppe_abgelehnt()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Tajwid mit Schlüssel", CourseAudience.Enrolled);
        await PublishAsync(teacher, course.Id);
        var (student, _) = await factory.RegisterStudentAsync("ohne.kreis.test");
        Assert.DoesNotContain(course.Id, await VisibleCourseIdsAsync(student));
        Assert.Equal(HttpStatusCode.NotFound, (await student.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);

        var key = await teacher.PostAsync($"/api/v1/courses/{course.Id}/enrollment-key", null);
        var code = (await key.Content.ReadFromJsonAsync<EnrollmentKeyDto>(Json.Options))!.EnrollmentKey!;
        (await student.PostAsJsonAsync("/api/v1/enrollments", new EnrollRequest(code), Json.Options)).EnsureSuccessStatusCode();
        Assert.Contains(course.Id, await VisibleCourseIdsAsync(student));

        // Früherer Wert „Community“ (1) wird nicht mehr angenommen.
        var legacy = await teacher.PostAsJsonAsync("/api/v1/courses", new { title = "Für alle", audience = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, legacy.StatusCode);
    }

    [Fact]
    public async Task Kreiskurs_braucht_mindestens_einen_vorhandenen_Kreis()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var none = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Ohne Kreis", null, CourseAudience.Circles, []), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, none.StatusCode);
        var unknown = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Falscher Kreis", null, CourseAudience.Circles, [Guid.NewGuid()]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
    }

    [Fact]
    public async Task Kreis_mit_Mitgliedern_oder_Kursen_laesst_sich_nicht_loeschen()
    {
        var admin = await factory.LoginAsync("admin");
        var circle = await CreateCircleAsync(admin, "Zu löschen");
        var (_, user) = await factory.RegisterStudentAsync("loeschen.kreis", circle.Id);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.DeleteAsync($"/api/v1/circles/{circle.Id}")).StatusCode);

        (await admin.DeleteAsync($"/api/v1/circles/{circle.Id}/members/{user.Id}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/v1/circles/{circle.Id}")).StatusCode);
    }

    [Fact]
    public async Task Kurs_kopieren_ergibt_Entwurf_mit_Inhalten_fuer_anderen_Kreis()
    {
        var admin = await factory.LoginAsync("admin");
        var brothers = await CreateCircleAsync(admin, "Kopie Brüder");
        var sisters = await CreateCircleAsync(admin, "Kopie Schwestern");
        var teacher = await factory.LoginAsync("lehrer");
        var source = await CreateCourseAsync(teacher, "Die Krone der Braut", CourseAudience.Circles, brothers.Id);
        var sectionId = source.Sections[0].Id;
        (await teacher.PostAsJsonAsync($"/api/v1/courses/{source.Id}/sections/{sectionId}/materials", new MaterialRequest(MaterialKind.Text, "Einleitung", "# Kapitel 1\n\nText", null), Json.Options)).EnsureSuccessStatusCode();
        await PublishAsync(teacher, source.Id);

        var response = await teacher.PostAsJsonAsync($"/api/v1/courses/{source.Id}/copy", new CopyCourseRequest(null, CourseAudience.Circles, [sisters.Id]), Json.Options);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var copy = (await response.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        Assert.NotEqual(source.Id, copy.Id);
        Assert.Equal("Die Krone der Braut (Kopie)", copy.Title);
        Assert.Equal(CourseStatus.Draft, copy.Status);
        Assert.Equal(sisters.Id, Assert.Single(copy.Circles).Id);
        Assert.Equal(0, copy.StudentCount);
        Assert.Null(copy.EnrollmentKey);
        Assert.Equal("Einleitung", Assert.Single(copy.Sections[0].Materials).Title);

        // Kopie und Original sind unabhängig: Änderungen an der Kopie (z. B. für den Schwesternkreis)
        // ändern den Kurs des Brüderkreises nicht.
        var copiedMaterial = Assert.Single(copy.Sections[0].Materials);
        var editMaterial = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{copy.Id}/sections/{copy.Sections[0].Id}/materials/{copiedMaterial.Id}")
        { Content = JsonContent.Create(new MaterialRequest(MaterialKind.Text, "Einleitung Schwestern", "Neu", null), options: Json.Options) };
        editMaterial.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(copiedMaterial.Version));
        (await teacher.SendAsync(editMaterial)).EnsureSuccessStatusCode();
        var editSection = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{copy.Id}/sections/{copy.Sections[0].Id}")
        { Content = JsonContent.Create(new SectionRequest("Nur in der Kopie", null, null), options: Json.Options) };
        editSection.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(copy.Sections[0].Version));
        (await teacher.SendAsync(editSection)).EnsureSuccessStatusCode();
        var original = (await teacher.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{source.Id}", Json.Options))!;
        Assert.Equal(source.Sections[0].Title, original.Sections[0].Title);
        Assert.Equal("Einleitung", Assert.Single(original.Sections[0].Materials).Title);
        Assert.Equal(brothers.Id, Assert.Single(original.Circles).Id);

        var student = await factory.LoginAsync("schueler");
        Assert.Equal(HttpStatusCode.Forbidden, (await student.PostAsJsonAsync($"/api/v1/courses/{source.Id}/copy", new CopyCourseRequest(null), Json.Options)).StatusCode);
    }
}

using System.Net;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

public class CourseApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static async Task<CourseDetailDto> CreateCourseAsync(HttpClient teacher, string title = "Tajwid für Anfänger")
    {
        var response = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest(title, "Grundlagen der Koranrezitation"));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
    }

    private static async Task<CourseDetailDto> SetStatusAsync(HttpClient client, Guid id, CourseStatus status)
    {
        var response = await client.PostAsJsonAsync($"/api/v1/courses/{id}/status", new StatusRequest(status), Json.Options);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
    }

    private static async Task<string> NewKeyAsync(HttpClient teacher, Guid id)
    {
        var response = await teacher.PostAsync($"/api/v1/courses/{id}/enrollment-key", null);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<EnrollmentKeyDto>(Json.Options))!.EnrollmentKey!;
    }

    [Fact]
    public async Task Lehrkraft_legt_Kurs_als_Entwurf_mit_erstem_Abschnitt_an()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher);
        Assert.Equal(CourseStatus.Draft, course.Status);
        Assert.Equal(CourseRole.Teacher, course.MyRole);
        Assert.Single(course.Sections);
        Assert.True(course.Permissions.CanManage);
        Assert.Contains("Ustadh Yusuf", course.Teachers);
    }

    [Fact]
    public async Task Schueler_duerfen_keine_Kurse_anlegen()
    {
        var student = await factory.LoginAsync("schueler");
        var response = await student.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Mein Kurs", null));
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Ungueltiger_Titel_ergibt_400_mit_deutschem_Text()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var response = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("A", null));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("mindestens 3 Zeichen", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Einschreibung_per_Schluessel_nur_in_veroeffentlichte_Kurse()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Sira – Leben des Propheten");
        var key = await NewKeyAsync(teacher, course.Id);
        var (student, _) = await factory.RegisterStudentAsync("einschreiben.test");

        // Entwurf: Schlüssel funktioniert noch nicht, Kurs ist unsichtbar.
        var draft = await student.PostAsJsonAsync("/api/v1/enrollments", new EnrollRequest(key));
        Assert.Equal(HttpStatusCode.BadRequest, draft.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await student.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);

        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);
        var formatted = key[..4].ToLowerInvariant() + "-" + key[4..];
        var enrolled = await student.PostAsJsonAsync("/api/v1/enrollments", new EnrollRequest(formatted));
        enrolled.EnsureSuccessStatusCode();

        var view = await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{course.Id}", Json.Options);
        Assert.Equal(CourseRole.Student, view!.MyRole);
        Assert.False(view.Permissions.CanManage);
        Assert.Null(view.EnrollmentKey);

        var list = await student.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses", Json.Options);
        Assert.Contains(list!.Items, c => c.Id == course.Id);
    }

    [Fact]
    public async Task Fremde_sehen_den_Kurs_nicht_und_koennen_ihn_nicht_aendern()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Fiqh der Reinheit");
        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);
        var (outsider, _) = await factory.RegisterStudentAsync("aussenstehend");

        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.PutAsJsonAsync($"/api/v1/courses/{course.Id}", new CourseRequest("Gehackt", null))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.DeleteAsync($"/api/v1/courses/{course.Id}")).StatusCode);
    }

    [Fact]
    public async Task Veraltete_Aenderung_ergibt_409()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Arabisch 1");

        var first = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{course.Id}") { Content = JsonContent.Create(new CourseRequest("Arabisch 1 (neu)", null)) };
        first.Headers.TryAddWithoutValidation("If-Match", course.Version);
        Assert.Equal(HttpStatusCode.OK, (await teacher.SendAsync(first)).StatusCode);

        var stale = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{course.Id}") { Content = JsonContent.Create(new CourseRequest("Arabisch 1 (alt)", null)) };
        stale.Headers.TryAddWithoutValidation("If-Match", course.Version);
        Assert.Equal(HttpStatusCode.Conflict, (await teacher.SendAsync(stale)).StatusCode);
    }

    [Fact]
    public async Task Veroeffentlichte_Kurse_erst_archivieren_dann_loeschen()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Zu löschen");
        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);

        var blocked = await teacher.DeleteAsync($"/api/v1/courses/{course.Id}");
        Assert.Equal(HttpStatusCode.BadRequest, blocked.StatusCode);

        var archived = await SetStatusAsync(teacher, course.Id, CourseStatus.Archived);
        Assert.False(archived.Permissions.CanEditContent);
        Assert.True(archived.Permissions.CanDelete);
        var edit = await teacher.PutAsJsonAsync($"/api/v1/courses/{course.Id}", new CourseRequest("Neu", null));
        Assert.Equal(HttpStatusCode.Forbidden, edit.StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await teacher.DeleteAsync($"/api/v1/courses/{course.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await teacher.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);
    }

    [Fact]
    public async Task Abschnitte_anlegen_sortieren_und_ausblenden()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Aqida");
        var s2 = (await (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/sections", new SectionRequest("Woche 1", "Einführung", true))).Content.ReadFromJsonAsync<SectionDto>(Json.Options))!;
        var s3 = (await (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/sections", new SectionRequest("Woche 2", null, true))).Content.ReadFromJsonAsync<SectionDto>(Json.Options))!;
        Assert.Equal(1, s2.Position);
        Assert.Equal(2, s3.Position);

        var order = new SectionOrderRequest([s3.Id, s2.Id, course.Sections[0].Id]);
        var reordered = await teacher.PutAsJsonAsync($"/api/v1/courses/{course.Id}/sections/order", order);
        reordered.EnsureSuccessStatusCode();

        var hide = await teacher.PutAsJsonAsync($"/api/v1/courses/{course.Id}/sections/{s2.Id}", new SectionRequest(null, null, false));
        hide.EnsureSuccessStatusCode();

        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);
        var key = await NewKeyAsync(teacher, course.Id);
        var (student, _) = await factory.RegisterStudentAsync("abschnitt.test");
        (await student.PostAsJsonAsync("/api/v1/enrollments", new EnrollRequest(key))).EnsureSuccessStatusCode();

        var teacherView = await teacher.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{course.Id}", Json.Options);
        Assert.Equal(["Woche 2", "Woche 1", "Allgemeines"], teacherView!.Sections.Select(s => s.Title));
        var studentView = await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{course.Id}", Json.Options);
        Assert.Equal(["Woche 2", "Allgemeines"], studentView!.Sections.Select(s => s.Title));

        // Unvollständige Reihenfolge (z. B. veraltete Ansicht) wird abgelehnt.
        var partial = await teacher.PutAsJsonAsync($"/api/v1/courses/{course.Id}/sections/order", new SectionOrderRequest([s2.Id]));
        Assert.Equal(HttpStatusCode.Conflict, partial.StatusCode);
    }

    [Fact]
    public async Task Teilnehmende_verwalten_und_Datenschutz()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Hadith-Wissenschaften");
        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);
        var (a, userA) = await factory.RegisterStudentAsync("teilnehmer.a");
        await factory.RegisterStudentAsync("teilnehmer.b");

        var add = await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/members", new AddMemberRequest("teilnehmer.a", CourseRole.Student), Json.Options);
        add.EnsureSuccessStatusCode();
        (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/members", new AddMemberRequest("teilnehmer.b", CourseRole.Student), Json.Options)).EnsureSuccessStatusCode();

        // Schüler können nicht Kursleitung werden.
        var asTeacher = await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/members", new AddMemberRequest("teilnehmer.b", CourseRole.Teacher), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, asTeacher.StatusCode);

        var teacherList = await teacher.GetFromJsonAsync<List<MemberDto>>($"/api/v1/courses/{course.Id}/members", Json.Options);
        Assert.Equal(3, teacherList!.Count);

        // Schüler sehen Lehrkräfte und sich selbst, aber keine Mitschüler.
        var studentList = await a.GetFromJsonAsync<List<MemberDto>>($"/api/v1/courses/{course.Id}/members", Json.Options);
        Assert.DoesNotContain(studentList!, m => m.Username == "teilnehmer.b");
        Assert.Contains(studentList!, m => m.Username == "lehrer");

        // Schüler darf selbst austreten, aber niemanden entfernen.
        var me = (await teacher.GetFromJsonAsync<List<MemberDto>>($"/api/v1/courses/{course.Id}/members", Json.Options))!.First(m => m.Username == "lehrer");
        Assert.Equal(HttpStatusCode.Forbidden, (await a.DeleteAsync($"/api/v1/courses/{course.Id}/members/{me.UserId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/v1/courses/{course.Id}/members/{userA.Id}")).StatusCode);

        // Letzte Lehrkraft kann nicht entfernt werden.
        Assert.Equal(HttpStatusCode.BadRequest, (await teacher.DeleteAsync($"/api/v1/courses/{course.Id}/members/{me.UserId}")).StatusCode);
    }

    [Fact]
    public async Task Admin_sieht_alle_Kurse_Lehrkraft_nur_eigene()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Nur für Admin sichtbar");
        var admin = await factory.LoginAsync("admin");
        var all = await admin.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses?scope=all&pageSize=100", Json.Options);
        Assert.Contains(all!.Items, c => c.Id == course.Id);
        var mine = await admin.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses?pageSize=100", Json.Options);
        Assert.DoesNotContain(mine!.Items, c => c.Id == course.Id);
        var search = await teacher.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses?search=admin%20sichtbar", Json.Options);
        Assert.Single(search!.Items);
    }

    [Fact]
    public async Task Einzige_Lehrkraft_kann_nicht_zur_Teilnehmerin_werden()
    {
        var (teacher, me) = await factory.CreateTeacherAsync("allein.im.kurs");
        var course = await CreateCourseAsync(teacher, "Fiqh kompakt");
        var response = await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/members", new AddMemberRequest(me.Username, CourseRole.Student), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("mindestens eine Lehrkraft", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Austreten_geht_auch_wenn_der_Kurs_wieder_Entwurf_ist()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var course = await CreateCourseAsync(teacher, "Akhlaq für Jugendliche");
        await SetStatusAsync(teacher, course.Id, CourseStatus.Published);
        var key = await NewKeyAsync(teacher, course.Id);
        var (student, user) = await factory.RegisterStudentAsync("tritt.aus");
        (await student.PostAsJsonAsync("/api/v1/enrollments", new EnrollRequest(key))).EnsureSuccessStatusCode();

        await SetStatusAsync(teacher, course.Id, CourseStatus.Draft);
        Assert.Equal(HttpStatusCode.NotFound, (await student.GetAsync($"/api/v1/courses/{course.Id}")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await student.DeleteAsync($"/api/v1/courses/{course.Id}/members/{user.Id}")).StatusCode);
        // Fremde erfahren weiterhin nicht, dass es den Kurs gibt.
        var (stranger, strangerUser) = await factory.RegisterStudentAsync("fremd.hier");
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.DeleteAsync($"/api/v1/courses/{course.Id}/members/{strangerUser.Id}")).StatusCode);
    }
}

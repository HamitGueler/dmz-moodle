using System.Net;
using System.Net.Http.Json;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Domain;
using Microsoft.Extensions.DependencyInjection;

namespace DmzMoodle.Tests.Integration;

/// <summary>Hinweise und Fristen (README, Abschnitt 5 „Hinweise und Fristen“).</summary>
public class NoticeApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static string Unique(string prefix) => prefix + Guid.NewGuid().ToString("N")[..6];

    private async Task<(HttpClient Teacher, Guid CourseId, Guid SectionId)> PublishedCourseAsync()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var created = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest(Unique("Hinweiskurs "), null, CourseAudience.Enrolled), Json.Options);
        var course = (await created.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/status", new StatusRequest(CourseStatus.Published), Json.Options)).EnsureSuccessStatusCode();
        return (teacher, course.Id, course.Sections[0].Id);
    }

    private static async Task<NoticeDto> PostAsync(HttpClient client, string url, NoticeRequest req)
    {
        var res = await client.PostAsJsonAsync(url, req, Json.Options);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<NoticeDto>(Json.Options))!;
    }

    private void Expire(Guid noticeId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var notice = db.Notices.Single(n => n.Id == noticeId);
        notice.ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
        db.SaveChanges();
    }

    [Fact]
    public async Task Kurs_Hinweis_sehen_Teilnehmende_bis_zum_Ablauf_und_nur_die_Kursleitung_schreibt()
    {
        var (teacher, courseId, _) = await PublishedCourseAsync();
        var (student, studentUser) = await factory.RegisterStudentAsync(Unique("hinweis"));
        await ApiFactory.EnrollAsync(teacher, courseId, studentUser.Username);
        var (outsider, _) = await factory.RegisterStudentAsync(Unique("fremd"));

        var notice = await PostAsync(teacher, $"/api/v1/courses/{courseId}/notices",
            new NoticeRequest("Samstag fällt der Unterricht aus", "Wir holen ihn nächste Woche nach.", DateTimeOffset.UtcNow.AddDays(2), DateTimeOffset.UtcNow.AddDays(7)));
        Assert.True(notice.CanEdit);
        Assert.False(notice.Expired);

        var list = await student.GetFromJsonAsync<List<NoticeDto>>($"/api/v1/courses/{courseId}/notices", Json.Options);
        var seen = Assert.Single(list!);
        Assert.False(seen.CanEdit);
        var agenda = await student.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options);
        Assert.Contains(agenda!.Notices, n => n.Id == notice.Id && n.CourseId == courseId);

        Assert.Equal(HttpStatusCode.Forbidden, (await student.PostAsJsonAsync($"/api/v1/courses/{courseId}/notices", new NoticeRequest("Von mir", null, null, null), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.GetAsync($"/api/v1/courses/{courseId}/notices")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.DeleteAsync($"/api/v1/notices/{notice.Id}")).StatusCode);
        Assert.DoesNotContain((await outsider.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Notices, n => n.Id == notice.Id);

        // Nach dem Ablauf verschwindet er für Teilnehmende; die Kursleitung sieht ihn als abgelaufen.
        Expire(notice.Id);
        Assert.Empty((await student.GetFromJsonAsync<List<NoticeDto>>($"/api/v1/courses/{courseId}/notices", Json.Options))!);
        Assert.DoesNotContain((await student.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Notices, n => n.Id == notice.Id);
        var managed = await teacher.GetFromJsonAsync<List<NoticeDto>>($"/api/v1/courses/{courseId}/notices", Json.Options);
        Assert.True(Assert.Single(managed!).Expired);
    }

    [Fact]
    public async Task Hinweis_pruefen_aendern_mit_ETag_und_loeschen()
    {
        var (teacher, courseId, _) = await PublishedCourseAsync();
        var url = $"/api/v1/courses/{courseId}/notices";
        Assert.Equal(HttpStatusCode.BadRequest, (await teacher.PostAsJsonAsync(url, new NoticeRequest("ab", null, null, null), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await teacher.PostAsJsonAsync(url, new NoticeRequest("Schon vorbei", null, null, DateTimeOffset.UtcNow.AddHours(-1)), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await teacher.PostAsJsonAsync(url, new NoticeRequest("Termin nach Ablauf", null, DateTimeOffset.UtcNow.AddDays(5), DateTimeOffset.UtcNow.AddDays(2)), Json.Options)).StatusCode);

        var notice = await PostAsync(teacher, url, new NoticeRequest("Referat abgeben", null, DateTimeOffset.UtcNow.AddDays(3), null));
        var update = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/notices/{notice.Id}") { Content = JsonContent.Create(new NoticeRequest("Referat abgeben (verlängert)", null, DateTimeOffset.UtcNow.AddDays(5), null), options: Json.Options) };
        update.Headers.TryAddWithoutValidation("If-Match", notice.Version);
        var updated = await teacher.SendAsync(update);
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);

        var stale = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/notices/{notice.Id}") { Content = JsonContent.Create(new NoticeRequest("Alter Stand", null, null, null), options: Json.Options) };
        stale.Headers.TryAddWithoutValidation("If-Match", notice.Version);
        Assert.Equal(HttpStatusCode.Conflict, (await teacher.SendAsync(stale)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await teacher.DeleteAsync($"/api/v1/notices/{notice.Id}")).StatusCode);
        Assert.Empty((await teacher.GetFromJsonAsync<List<NoticeDto>>(url, Json.Options))!);
    }

    [Fact]
    public async Task Kreis_Hinweis_sehen_nur_bestaetigte_Mitglieder_und_Lehrkraefte()
    {
        var admin = await factory.LoginAsync("admin");
        var created = await admin.PostAsJsonAsync("/api/v1/circles", new CircleRequest(Unique("Hinweiskreis "), null));
        var circle = (await created.Content.ReadFromJsonAsync<CircleDto>(Json.Options))!;
        var teacher = await factory.LoginAsync("lehrer");
        var (member, memberUser) = await factory.RegisterStudentAsync(Unique("kreis"), circle.Id);
        var (pending, _) = await factory.RegisterStudentAsync(Unique("wartet"), circle.Id);
        (await teacher.PostAsync($"/api/v1/circles/{circle.Id}/members/{memberUser.Id}/confirm", null)).EnsureSuccessStatusCode();

        var notice = await PostAsync(teacher, $"/api/v1/circles/{circle.Id}/notices", new NoticeRequest("Diese Woche fällt der Kreis aus", null, null, DateTimeOffset.UtcNow.AddDays(7)));
        Assert.Equal(circle.Name, notice.CircleName);

        Assert.Contains((await member.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Notices, n => n.Id == notice.Id);
        Assert.DoesNotContain((await pending.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Notices, n => n.Id == notice.Id);
        Assert.Equal(HttpStatusCode.NotFound, (await pending.GetAsync($"/api/v1/circles/{circle.Id}/notices")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsJsonAsync($"/api/v1/circles/{circle.Id}/notices", new NoticeRequest("Von mir", null, null, null), Json.Options)).StatusCode);
        Assert.Single((await teacher.GetFromJsonAsync<List<NoticeDto>>($"/api/v1/circles/{circle.Id}/notices", Json.Options))!);
        Assert.Equal(HttpStatusCode.NotFound, (await member.DeleteAsync($"/api/v1/notices/{notice.Id}")).StatusCode);
    }

    [Fact]
    public async Task Uebersicht_zeigt_anstehende_Quizfristen_bis_zur_Abgabe()
    {
        var (teacher, courseId, sectionId) = await PublishedCourseAsync();
        var (student, studentUser) = await factory.RegisterStudentAsync(Unique("frist"));
        await ApiFactory.EnrollAsync(teacher, courseId, studentUser.Username);
        var quizRequest = new QuizRequest("Frist-Quiz", null, true, DateTimeOffset.UtcNow.AddDays(3), true,
            [new QuestionInput(QuestionKind.TrueFalse, "Wahr?", 1, [new("Wahr", true), new("Falsch", false)], null)]);
        var res = await teacher.PostAsJsonAsync($"/api/v1/courses/{courseId}/sections/{sectionId}/quizzes", quizRequest, Json.Options);
        var quiz = (await res.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;

        var agenda = (await student.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!;
        var deadline = Assert.Single(agenda.Deadlines, d => d.QuizId == quiz.Id);
        Assert.True(deadline.Required);
        Assert.False(deadline.Manage);
        Assert.Contains((await teacher.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Deadlines, d => d.QuizId == quiz.Id && d.Manage);

        var view = (await student.GetFromJsonAsync<QuizDetailDto>($"/api/v1/courses/{courseId}/quizzes/{quiz.Id}", Json.Options))!;
        var q = view.Questions[0];
        (await student.PostAsJsonAsync($"/api/v1/courses/{courseId}/quizzes/{quiz.Id}/submissions", new SubmitRequest([new AnswerInput(q.Id, [q.Options[0].Id], null)]), Json.Options)).EnsureSuccessStatusCode();
        Assert.DoesNotContain((await student.GetFromJsonAsync<AgendaDto>("/api/v1/agenda", Json.Options))!.Deadlines, d => d.QuizId == quiz.Id);
    }
}

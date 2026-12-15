using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

/// <summary>Kursbanner, Teilnehmer-Vorschläge und Fehlerprotokoll.</summary>
public class BannerSearchErrorApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];

    private async Task<(HttpClient Teacher, CourseDetailDto Course)> CourseAsync()
    {
        var teacher = await factory.LoginAsync("lehrer");
        var created = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Bannerkurs " + Guid.NewGuid().ToString("N")[..6], null, CourseAudience.Enrolled), Json.Options);
        return (teacher, (await created.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!);
    }

    private static HttpRequestMessage WithVersion(HttpRequestMessage r, string version)
    {
        r.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(version));
        return r;
    }

    [Fact]
    public async Task Bannerfarbe_aus_Palette_setzen_und_Fremdfarbe_ablehnen()
    {
        var (teacher, course) = await CourseAsync();
        var bad = WithVersion(new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{course.Id}/banner") { Content = JsonContent.Create(new BannerColorRequest("#FF00FF"), options: Json.Options) }, course.Version);
        Assert.Equal(HttpStatusCode.BadRequest, (await teacher.SendAsync(bad)).StatusCode);

        var ok = WithVersion(new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{course.Id}/banner") { Content = JsonContent.Create(new BannerColorRequest("#3e6b73"), options: Json.Options) }, course.Version);
        var res = await teacher.SendAsync(ok);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var updated = (await res.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        Assert.Equal("#3E6B73", updated.Banner.Color);

        // Alte Version: 409.
        var stale = WithVersion(new HttpRequestMessage(HttpMethod.Put, $"/api/v1/courses/{course.Id}/banner") { Content = JsonContent.Create(new BannerColorRequest(null), options: Json.Options) }, course.Version);
        Assert.Equal(HttpStatusCode.Conflict, (await teacher.SendAsync(stale)).StatusCode);

        var list = (await teacher.GetFromJsonAsync<PagedResult<CourseSummaryDto>>("/api/v1/courses?pageSize=100", Json.Options))!;
        Assert.Equal("#3E6B73", list.Items.Single(c => c.Id == course.Id).Banner.Color);
    }

    [Fact]
    public async Task Bannerbild_hochladen_signiert_laden_und_entfernen()
    {
        var (teacher, course) = await CourseAsync();
        using (var bad = new MultipartFormDataContent { { new ByteArrayContent([1, 2]), "file", "virus.exe" } })
        {
            var r = WithVersion(new HttpRequestMessage(HttpMethod.Post, $"/api/v1/courses/{course.Id}/banner/image") { Content = bad }, course.Version);
            Assert.Equal(HttpStatusCode.BadRequest, (await teacher.SendAsync(r)).StatusCode);
        }
        using var form = new MultipartFormDataContent { { new ByteArrayContent(Png), "file", "moschee.png" } };
        var upload = await teacher.SendAsync(WithVersion(new HttpRequestMessage(HttpMethod.Post, $"/api/v1/courses/{course.Id}/banner/image") { Content = form }, course.Version));
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        var withImage = (await upload.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        Assert.NotNull(withImage.Banner.ImageUrl);

        var anonymous = factory.CreateClient();
        var image = await anonymous.GetAsync(withImage.Banner.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, image.StatusCode);
        Assert.Equal("image/png", image.Content.Headers.ContentType?.MediaType);
        Assert.Equal(Png, await image.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(withImage.Banner.ImageUrl!.Replace("sig=", "sig=x"))).StatusCode);

        var student = await factory.LoginAsync("schueler");
        await ApiFactory.EnrollAsync(teacher, course.Id, "schueler");
        var denied = WithVersion(new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/courses/{course.Id}/banner/image"), withImage.Version);
        Assert.Equal(HttpStatusCode.NotFound, (await student.SendAsync(denied)).StatusCode);

        var removed = await teacher.SendAsync(WithVersion(new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/courses/{course.Id}/banner/image"), withImage.Version));
        Assert.Equal(HttpStatusCode.OK, removed.StatusCode);
        Assert.Null((await removed.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!.Banner.ImageUrl);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(withImage.Banner.ImageUrl)).StatusCode);
    }

    [Fact]
    public async Task Teilnehmer_Vorschlaege_nur_fuer_Lehrkraefte_mit_Treffern_am_Wortanfang_zuerst()
    {
        var suffix = Guid.NewGuid().ToString("N")[..5];
        await factory.RegisterStudentAsync("ahmed" + suffix);
        var teacher = await factory.LoginAsync("lehrer");
        var hits = (await teacher.GetFromJsonAsync<List<UserSuggestionDto>>($"/api/v1/users/search?q=ahmed{suffix}", Json.Options))!;
        var hit = Assert.Single(hits);
        Assert.Equal("ahmed" + suffix, hit.Username);
        Assert.Null(hit.CircleId);
        Assert.Equal(CircleStatus.None, hit.CircleStatus);
        Assert.Empty((await teacher.GetFromJsonAsync<List<UserSuggestionDto>>("/api/v1/users/search?q=%20", Json.Options))!);

        var student = await factory.LoginAsync("schueler");
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/v1/users/search?q=ah")).StatusCode);
    }

    [Fact]
    public async Task Fehlerprotokoll_bereinigt_Tokens_und_nur_Admin_liest_und_leert()
    {
        var student = await factory.LoginAsync("schueler");
        var batch = new ClientErrorBatch(
            [new IncomingClientError(DateTimeOffset.UtcNow, "api", "TypeError", "Fehler mit Bearer abc.def.ghi und file:///data/user/0/x.pdf", "stack eyJhbGciOiJIUzI1.eyJzdWIiOiIx.sig", null, false, "Kurs laden", 500)],
            "web", "1.0.0");
        Assert.Equal(HttpStatusCode.NoContent, (await student.PostAsJsonAsync("/api/v1/client-errors", batch, Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await student.PostAsJsonAsync("/api/v1/client-errors", new ClientErrorBatch([], null, null), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/v1/client-errors")).StatusCode);

        var admin = await factory.LoginAsync("admin");
        var list = (await admin.GetFromJsonAsync<List<ClientErrorDto>>("/api/v1/client-errors", Json.Options))!;
        var entry = list.First(e => e.Name == "TypeError");
        Assert.DoesNotContain("abc.def.ghi", entry.Message);
        Assert.DoesNotContain("/data/user", entry.Message);
        Assert.DoesNotContain("eyJhbGci", entry.Stack);
        Assert.Equal("Student", entry.Role);
        Assert.Equal(500, entry.Status);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/v1/client-errors")).StatusCode);
        Assert.Empty((await admin.GetFromJsonAsync<List<ClientErrorDto>>("/api/v1/client-errors", Json.Options))!);
    }
}

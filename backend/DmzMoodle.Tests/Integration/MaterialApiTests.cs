using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

/// <summary>Lernmaterial: Markdown, Links und Dateien mit signierten Download-Adressen.</summary>
public class MaterialApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private sealed record Setup(HttpClient Teacher, Guid CourseId, Guid SectionId);

    private async Task<Setup> CourseAsync(CourseAudience audience = CourseAudience.Enrolled, bool publish = true)
    {
        var teacher = await factory.LoginAsync("lehrer");
        var created = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Materialkurs " + Guid.NewGuid().ToString("N")[..6], null, audience), Json.Options);
        var course = (await created.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        if (publish) (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/status", new StatusRequest(CourseStatus.Published), Json.Options)).EnsureSuccessStatusCode();
        return new Setup(teacher, course.Id, course.Sections[0].Id);
    }

    private static string Base(Setup s) => $"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/materials";

    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, string url, string fileName, byte[] content, string? title = null)
    {
        using var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(content);
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        form.Add(file, "file", fileName);
        if (title is not null) form.Add(new StringContent(title), "title");
        return await client.PostAsync(url, form);
    }

    [Fact]
    public async Task Markdown_und_Link_anlegen_aendern_und_im_Kurs_sehen()
    {
        var s = await CourseAsync();
        var text = await s.Teacher.PostAsJsonAsync(Base(s), new MaterialRequest(MaterialKind.Text, "Lektion 1", "## Überschrift\n\n**fett**", null), Json.Options);
        Assert.Equal(HttpStatusCode.Created, text.StatusCode);
        var material = (await text.Content.ReadFromJsonAsync<MaterialDto>(Json.Options))!;
        var link = await s.Teacher.PostAsJsonAsync(Base(s), new MaterialRequest(MaterialKind.Link, "Vortrag", null, "https://example.org/vortrag"), Json.Options);
        Assert.Equal(HttpStatusCode.Created, link.StatusCode);

        var request = new HttpRequestMessage(HttpMethod.Put, $"{Base(s)}/{material.Id}") { Content = JsonContent.Create(new MaterialRequest(null, "Lektion 1 neu", "Neu", null), options: Json.Options) };
        request.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(material.Version));
        Assert.Equal(HttpStatusCode.OK, (await s.Teacher.SendAsync(request)).StatusCode);

        // Alte Version: 409.
        var stale = new HttpRequestMessage(HttpMethod.Put, $"{Base(s)}/{material.Id}") { Content = JsonContent.Create(new MaterialRequest(null, "Doppelt", "x", null), options: Json.Options) };
        stale.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(material.Version));
        Assert.Equal(HttpStatusCode.Conflict, (await s.Teacher.SendAsync(stale)).StatusCode);

        var student = await factory.LoginAsync("schueler");
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, "schueler");
        var view = await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{s.CourseId}", Json.Options);
        var items = view!.Sections[0].Materials;
        Assert.Equal(["Lektion 1 neu", "Vortrag"], items.Select(m => m.Title));
        Assert.Equal("Neu", items[0].Body);
    }

    [Fact]
    public async Task Ungueltige_Links_und_Schueler_als_Autoren_werden_abgelehnt()
    {
        var s = await CourseAsync();
        var js = await s.Teacher.PostAsJsonAsync(Base(s), new MaterialRequest(MaterialKind.Link, "Böse", null, "javascript:alert(1)"), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, js.StatusCode);
        var student = await factory.LoginAsync("schueler");
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, "schueler");
        var denied = await student.PostAsJsonAsync(Base(s), new MaterialRequest(MaterialKind.Text, "Von Schüler", "Text", null), Json.Options);
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Fact]
    public async Task Datei_hochladen_und_nur_ueber_signierten_Link_laden()
    {
        var s = await CourseAsync();
        var pdf = Encoding.ASCII.GetBytes("%PDF-1.4 test");
        var uploaded = await UploadAsync(s.Teacher, $"{Base(s)}/files", "Skript Kapitel 1.pdf", pdf);
        Assert.Equal(HttpStatusCode.Created, uploaded.StatusCode);
        var material = (await uploaded.Content.ReadFromJsonAsync<MaterialDto>(Json.Options))!;
        Assert.Equal(MaterialKind.File, material.Kind);
        Assert.Equal("application/pdf", material.ContentType);
        Assert.Equal("Skript Kapitel 1", material.Title);

        var student = await factory.LoginAsync("schueler");
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, "schueler");
        var link = (await student.GetFromJsonAsync<FileLinkDto>($"{Base(s)}/{material.Id}/link", Json.Options))!;
        var anonymous = factory.CreateClient();
        var download = await anonymous.GetAsync(link.Url);
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal(pdf, await download.Content.ReadAsByteArrayAsync());
        Assert.Equal("application/pdf", download.Content.Headers.ContentType!.MediaType);
        Assert.Contains("sandbox", download.Headers.GetValues("Content-Security-Policy").Single());
        Assert.Equal("nosniff", download.Headers.GetValues("X-Content-Type-Options").Single());

        // Manipulierte Signatur oder fehlende Parameter: 404.
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(link.Url.Replace("sig=", "sig=x"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/v1/files/{material.Id:N}")).StatusCode);

        // Löschen entfernt auch die Datei.
        Assert.Equal(HttpStatusCode.NoContent, (await s.Teacher.DeleteAsync($"{Base(s)}/{material.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(link.Url)).StatusCode);
    }

    [Fact]
    public async Task Nicht_erlaubte_Dateitypen_werden_abgelehnt()
    {
        var s = await CourseAsync();
        var exe = await UploadAsync(s.Teacher, $"{Base(s)}/files", "setup.exe", [1, 2, 3]);
        Assert.Equal(HttpStatusCode.BadRequest, exe.StatusCode);
        var html = await UploadAsync(s.Teacher, $"{Base(s)}/files", "seite.html", Encoding.UTF8.GetBytes("<script>alert(1)</script>"));
        Assert.Equal(HttpStatusCode.BadRequest, html.StatusCode);
        var empty = await UploadAsync(s.Teacher, $"{Base(s)}/files", "leer.pdf", []);
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
    }

    [Fact]
    public async Task Fremde_bekommen_keinen_Dateilink_fuer_nicht_erreichbare_Kurse()
    {
        var s = await CourseAsync(CourseAudience.Enrolled);
        var uploaded = await UploadAsync(s.Teacher, $"{Base(s)}/files", "geheim.png", [137, 80, 78, 71]);
        var material = (await uploaded.Content.ReadFromJsonAsync<MaterialDto>(Json.Options))!;
        var (stranger, _) = await factory.RegisterStudentAsync("fremd.datei");
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync($"{Base(s)}/{material.Id}/link")).StatusCode);
    }

    [Fact]
    public async Task Abschnitt_loeschen_entfernt_Dateien()
    {
        var s = await CourseAsync(publish: false);
        var added = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections", new SectionRequest("Weg damit", null, true));
        var section = (await added.Content.ReadFromJsonAsync<SectionDto>(Json.Options))!;
        var before = Directory.Exists(factory.FilesPath) ? Directory.EnumerateFiles(factory.FilesPath, "*", SearchOption.AllDirectories).Count() : 0;
        var up = await UploadAsync(s.Teacher, $"/api/v1/courses/{s.CourseId}/sections/{section.Id}/materials/files", "audio.mp3", [1, 2, 3, 4]);
        Assert.Equal(HttpStatusCode.Created, up.StatusCode);
        Assert.Equal(before + 1, Directory.EnumerateFiles(factory.FilesPath, "*", SearchOption.AllDirectories).Count());

        Assert.Equal(HttpStatusCode.NoContent, (await s.Teacher.DeleteAsync($"/api/v1/courses/{s.CourseId}/sections/{section.Id}")).StatusCode);
        Assert.Equal(before, Directory.EnumerateFiles(factory.FilesPath, "*", SearchOption.AllDirectories).Count());
    }
}

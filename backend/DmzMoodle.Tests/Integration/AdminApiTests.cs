using System.Net;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

public class AdminApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Theory]
    [InlineData("lehrer")]
    [InlineData("schueler")]
    public async Task Verwaltung_nur_fuer_Admins(string username)
    {
        var client = await factory.LoginAsync(username);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/admin/users")).StatusCode);
    }

    [Fact]
    public async Task Admin_legt_Lehrkraft_mit_Startpasswort_an()
    {
        var admin = await factory.LoginAsync("admin");
        var response = await admin.PostAsJsonAsync("/api/v1/admin/users", new CreateUserRequest("neue.lehrerin", "Ustadha Maryam", UserRole.Teacher), Json.Options);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<CreatedUserDto>(Json.Options))!;
        Assert.True(created.User.MustChangePassword);
        Assert.Equal(12, created.TemporaryPassword.Length);

        var teacher = await factory.LoginAsync("neue.lehrerin", created.TemporaryPassword);
        var me = await teacher.GetFromJsonAsync<UserDto>("/api/v1/me", Json.Options);
        Assert.Equal(UserRole.Teacher, me!.Role);
    }

    [Fact]
    public async Task Rollenwechsel_und_Sperre_beenden_Sitzungen()
    {
        var admin = await factory.LoginAsync("admin");
        var (student, user) = await factory.RegisterStudentAsync("wird.gesperrt");

        var promote = await admin.PatchAsJsonAsync($"/api/v1/admin/users/{user.Id}", new UpdateUserRequest(UserRole.Teacher, null, null), Json.Options);
        promote.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await student.GetAsync("/api/v1/me")).StatusCode);

        var disable = await admin.PatchAsJsonAsync($"/api/v1/admin/users/{user.Id}", new UpdateUserRequest(null, true, null), Json.Options);
        disable.EnsureSuccessStatusCode();
        var login = await factory.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("wird.gesperrt", ApiFactory.Password));
        Assert.Equal(HttpStatusCode.Forbidden, login.StatusCode);
    }

    [Fact]
    public async Task Admin_kann_sich_nicht_selbst_entmachten()
    {
        var admin = await factory.LoginAsync("admin");
        var me = (await admin.GetFromJsonAsync<UserDto>("/api/v1/me", Json.Options))!;
        var response = await admin.PatchAsJsonAsync($"/api/v1/admin/users/{me.Id}", new UpdateUserRequest(UserRole.Student, null, null), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Kontenliste_ist_durchsuchbar_und_seitenweise()
    {
        var admin = await factory.LoginAsync("admin");
        var page = await admin.GetFromJsonAsync<PagedResult<UserDto>>("/api/v1/admin/users?search=lehr&pageSize=1", Json.Options);
        Assert.Equal(1, page!.PageSize);
        Assert.Single(page.Items);
        var all = await admin.GetFromJsonAsync<PagedResult<UserDto>>("/api/v1/admin/users?search=lehrer&pageSize=100", Json.Options);
        Assert.Contains(all!.Items, u => u.Username == "lehrer");
        Assert.DoesNotContain(all.Items, u => u.Username == "admin");
    }

    [Fact]
    public async Task Gemeinschaftscode_erneuern()
    {
        var admin = await factory.LoginAsync("admin");
        var invalid = await admin.PutAsJsonAsync("/api/v1/admin/community-code", new SetCommunityCodeRequest("12"));
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        var set = await admin.PutAsJsonAsync("/api/v1/admin/community-code", new SetCommunityCodeRequest(ApiFactory.CommunityCode));
        var dto = await set.Content.ReadFromJsonAsync<CommunityCodeDto>(Json.Options);
        Assert.Equal(ApiFactory.CommunityCode, dto!.Code);
    }

    [Fact]
    public async Task Startpasswort_erlaubt_nur_Konto_lesen_und_Passwort_aendern()
    {
        var admin = await factory.LoginAsync("admin");
        var response = await admin.PostAsJsonAsync("/api/v1/admin/users", new CreateUserRequest("start.passwort", "Mit Startpasswort", UserRole.Teacher), Json.Options);
        var created = (await response.Content.ReadFromJsonAsync<CreatedUserDto>(Json.Options))!;
        var client = await factory.LoginAsync("start.passwort", created.TemporaryPassword);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/me")).StatusCode);
        var blocked = await client.GetAsync("/api/v1/courses");
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("Startpasswort", await blocked.Content.ReadAsStringAsync());

        var changed = await client.PutAsJsonAsync("/api/v1/me/password", new ChangePasswordRequest(created.TemporaryPassword, ApiFactory.Password));
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        var fresh = await factory.LoginAsync("start.passwort");
        Assert.Equal(HttpStatusCode.OK, (await fresh.GetAsync("/api/v1/courses")).StatusCode);
    }

    [Fact]
    public async Task Herabstufen_der_einzigen_Lehrkraft_eines_Kurses_wird_abgelehnt()
    {
        var admin = await factory.LoginAsync("admin");
        var (teacher, user) = await factory.CreateTeacherAsync("einzige.lehrkraft");
        (await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Sira kompakt", null))).EnsureSuccessStatusCode();

        var demote = await admin.PatchAsJsonAsync($"/api/v1/admin/users/{user.Id}", new UpdateUserRequest(UserRole.Student, null, null), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, demote.StatusCode);
        Assert.Contains("keine Lehrkraft mehr", await demote.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await teacher.GetAsync("/api/v1/courses")).StatusCode);
    }

    [Fact]
    public async Task Abgelehnte_Aenderung_hinterlaesst_keine_halben_Aenderungen()
    {
        var admin = await factory.LoginAsync("admin");
        var (_, user) = await factory.CreateTeacherAsync("ohne.kurs");

        var invalid = await admin.PatchAsJsonAsync($"/api/v1/admin/users/{user.Id}", new UpdateUserRequest(UserRole.Student, null, "  "), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        var page = await admin.GetFromJsonAsync<PagedResult<UserDto>>("/api/v1/admin/users?search=ohne.kurs", Json.Options);
        Assert.Equal(UserRole.Teacher, page!.Items.Single().Role);
    }
}

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

public class AuthApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Health_ist_erreichbar()
    {
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);
    }

    [Fact]
    public async Task Ohne_Token_gibt_es_401()
    {
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/courses")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/me")).StatusCode);
    }

    [Fact]
    public async Task Registrierung_mit_Gemeinschaftscode_legt_Schuelerkonto_an()
    {
        var (client, user) = await factory.RegisterStudentAsync("neu.schueler");
        Assert.Equal(UserRole.Student, user.Role);
        var me = await client.GetFromJsonAsync<UserDto>("/api/v1/me", Json.Options);
        Assert.Equal("neu.schueler", me!.Username);
    }

    [Fact]
    public async Task Registrierung_mit_falschem_Code_wird_abgelehnt()
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest("falscher.code", "Test", ApiFactory.Password, "0000"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("Gemeinschaftscode", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Doppelter_Benutzername_ergibt_409()
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest("Lehrer", "X", ApiFactory.Password, ApiFactory.CommunityCode));
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData("lehrer", "falsch-falsch")]
    [InlineData("gibtsnicht", ApiFactory.Password)]
    public async Task Falsche_Anmeldung_verraet_nicht_welches_Feld_falsch_ist(string username, string password)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(username, password));
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("Benutzername oder Passwort ist falsch", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Passwortwechsel_beendet_alte_Sitzungen()
    {
        var (oldClient, _) = await factory.RegisterStudentAsync("pw.wechsel");
        var response = await oldClient.PutAsJsonAsync("/api/v1/me/password", new ChangePasswordRequest(ApiFactory.Password, "ganz-neues-passwort"));
        response.EnsureSuccessStatusCode();
        var fresh = (await response.Content.ReadFromJsonAsync<TokenDto>(Json.Options))!;

        Assert.Equal(HttpStatusCode.Unauthorized, (await oldClient.GetAsync("/api/v1/me")).StatusCode);

        var newClient = factory.CreateClient();
        newClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", fresh.Token);
        Assert.Equal(HttpStatusCode.OK, (await newClient.GetAsync("/api/v1/me")).StatusCode);
    }

    [Fact]
    public async Task Benutzername_Pruefung()
    {
        var client = factory.CreateClient();
        var taken = await client.GetFromJsonAsync<Dictionary<string, object?>>("/api/v1/auth/username-available?username=admin");
        Assert.Equal("False", taken!["available"]!.ToString());
        var free = await client.GetFromJsonAsync<Dictionary<string, object?>>("/api/v1/auth/username-available?username=frei.name");
        Assert.Equal("True", free!["available"]!.ToString());
    }
}

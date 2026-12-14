using System.Net.Http.Headers;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace DmzMoodle.Tests.Integration;

/// <summary>
/// Startet die echte API im Speicher mit einer eigenen SQLite-Datenbank je Testklasse
/// (Umgebung „Testing“: Testkonten admin/lehrer/schueler, Gemeinschaftscode 4711).
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public const string Password = "test-passwort-123";
    public const string CommunityCode = "4711";
    private readonly string _dbPath = Path.Combine(Path.GetTempPath(), $"dmz-moodle-test-{Guid.NewGuid():N}.db");
    private readonly string _filesPath = Path.Combine(Path.GetTempPath(), $"dmz-moodle-files-{Guid.NewGuid():N}");

    public string FilesPath => _filesPath;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Database:Provider", "Sqlite");
        builder.UseSetting("ConnectionStrings:Default", $"Data Source={_dbPath}");
        builder.UseSetting("Auth:SigningKey", "test-signing-key-mit-mindestens-32-zeichen!");
        builder.UseSetting("Auth:InitialCommunityCode", CommunityCode);
        builder.UseSetting("Auth:SeedDemoAccounts", "true");
        builder.UseSetting("Auth:DemoPassword", Password);
        builder.UseSetting("Auth:AuthRequestsPerMinute", "1000");
        builder.UseSetting("Storage:LocalPath", _filesPath);
    }

    public async Task<HttpClient> LoginAsync(string username, string password = Password)
    {
        var client = CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(username, password));
        response.EnsureSuccessStatusCode();
        var token = (await response.Content.ReadFromJsonAsync<TokenDto>(Json.Options))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
        return client;
    }

    /// <summary>Lehrkraft über die Verwaltung anlegen und das Startpasswort ändern, wie beim ersten Anmelden.</summary>
    public async Task<(HttpClient Client, UserDto User)> CreateTeacherAsync(string username)
    {
        var admin = await LoginAsync("admin");
        var created = await admin.PostAsJsonAsync("/api/v1/admin/users", new CreateUserRequest(username, "Lehrkraft " + username, UserRole.Teacher), Json.Options);
        created.EnsureSuccessStatusCode();
        var start = (await created.Content.ReadFromJsonAsync<CreatedUserDto>(Json.Options))!;
        var client = await LoginAsync(username, start.TemporaryPassword);
        var changed = await client.PutAsJsonAsync("/api/v1/me/password", new ChangePasswordRequest(start.TemporaryPassword, Password));
        changed.EnsureSuccessStatusCode();
        var token = (await changed.Content.ReadFromJsonAsync<TokenDto>(Json.Options))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
        return (client, token.User);
    }

    public async Task<(HttpClient Client, UserDto User)> RegisterStudentAsync(string username, Guid? circleId = null)
    {
        var client = CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest(username, "Neu " + username, Password, CommunityCode, circleId));
        response.EnsureSuccessStatusCode();
        var token = (await response.Content.ReadFromJsonAsync<TokenDto>(Json.Options))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
        return (client, token.User);
    }

    /// <summary>Lehrkraft trägt eine Person als Teilnehmende ein (ohne Kreis gibt es nur Schlüssel oder Lehrkraft).</summary>
    public static async Task EnrollAsync(HttpClient teacher, Guid courseId, string username) =>
        (await teacher.PostAsJsonAsync($"/api/v1/courses/{courseId}/members", new AddMemberRequest(username, CourseRole.Student), Json.Options)).EnsureSuccessStatusCode();

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        try { File.Delete(_dbPath); } catch (IOException) { }
        try { if (Directory.Exists(_filesPath)) Directory.Delete(_filesPath, recursive: true); } catch (IOException) { }
    }
}

public static class Json
{
    public static readonly System.Text.Json.JsonSerializerOptions Options = new(System.Text.Json.JsonSerializerDefaults.Web)
    {
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() },
    };
}

using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using DmzMoodle.Api.Auth;
using Microsoft.AspNetCore.WebUtilities;

namespace DmzMoodle.Api.Infrastructure;

/// <summary>
/// Ablage für hochgeladene Dateien (README, Abschnitt 6 „Dateien“). Lokal und in Tests ein Ordner;
/// in Azure folgt Blob Storage hinter derselben Schnittstelle.
/// </summary>
public interface IFileStore
{
    Task SaveAsync(string key, Stream content, CancellationToken ct);
    Task<Stream?> OpenAsync(string key, CancellationToken ct);
    Task CopyAsync(string sourceKey, string targetKey, CancellationToken ct);
    Task DeleteAsync(string key, CancellationToken ct);
}

public sealed class StorageOptions
{
    public const string Section = "Storage";
    /// <summary>Ordner für Dateien; relativ zum Arbeitsverzeichnis. Standard: App_Data/files.</summary>
    public string LocalPath { get; set; } = Path.Combine("App_Data", "files");
}

/// <summary>Dateien im lokalen Dateisystem. Schlüssel sind serverseitig erzeugte GUIDs, nie Nutzereingaben.</summary>
public sealed class LocalFileStore(string root) : IFileStore
{
    private string PathFor(string key)
    {
        if (!Guid.TryParseExact(key, "N", out _)) throw new ArgumentException("Ungültiger Dateischlüssel.", nameof(key));
        return Path.Combine(root, key[..2], key);
    }

    public async Task SaveAsync(string key, Stream content, CancellationToken ct)
    {
        var path = PathFor(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temp = path + ".tmp";
        await using (var file = File.Create(temp))
            await content.CopyToAsync(file, ct);
        File.Move(temp, path, overwrite: true);
    }

    public Task<Stream?> OpenAsync(string key, CancellationToken ct)
    {
        var path = PathFor(key);
        return Task.FromResult<Stream?>(File.Exists(path) ? File.OpenRead(path) : null);
    }

    public Task CopyAsync(string sourceKey, string targetKey, CancellationToken ct)
    {
        var target = PathFor(targetKey);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        File.Copy(PathFor(sourceKey), target, overwrite: false);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string key, CancellationToken ct)
    {
        var path = PathFor(key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }
}

/// <summary>
/// Kurzlebige, signierte Download-Adressen: so öffnen Browser, Handy und Mediaplayer eine Datei ohne
/// Anmelde-Header, und nur, wer den Kurs sehen darf, bekommt eine Adresse. Signiert mit einem aus dem
/// Token-Schlüssel abgeleiteten Schlüssel, damit alle Instanzen dieselben Adressen prüfen können.
/// </summary>
public sealed class FileLinks(SigningKey signingKey, TimeProvider time)
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);
    /// <summary>Bannerbilder stehen in Listen, die lange offen bleiben; daher länger gültig.</summary>
    public static readonly TimeSpan BannerLifetime = TimeSpan.FromHours(24);
    private readonly byte[] key = HMACSHA256.HashData(signingKey.Key.Key, "dmz-moodle/file-links"u8);

    public string Create(Guid materialId) => Link("files", materialId, Lifetime);

    public string CreateBanner(Guid courseId) => Link("banners", courseId, BannerLifetime);

    /// <summary>Bild zu einer Quizfrage; Antwortdatei einer Abgabe.</summary>
    public string CreateQuizImage(Guid imageId) => Link("quiz-images", imageId, Lifetime);

    public string CreateQuizFile(Guid answerId) => Link("quiz-files", answerId, Lifetime);

    public bool IsValidQuizImage(Guid imageId, long expires, string? signature) => Check("quiz-images", imageId, expires, signature);

    public bool IsValidQuizFile(Guid answerId, long expires, string? signature) => Check("quiz-files", answerId, expires, signature);

    public bool IsValid(Guid materialId, long expires, string? signature) => Check("files", materialId, expires, signature);

    public bool IsValidBanner(Guid courseId, long expires, string? signature) => Check("banners", courseId, expires, signature);

    private string Link(string purpose, Guid id, TimeSpan lifetime)
    {
        // Auf volle Stunden gerundet (Banner): gleiche Adresse für alle Abrufe einer Stunde, damit Browser zwischenspeichern.
        var expires = purpose == "banners"
            ? (time.GetUtcNow().ToUnixTimeSeconds() / 3600 + 1) * 3600 + (long)lifetime.TotalSeconds
            : time.GetUtcNow().Add(lifetime).ToUnixTimeSeconds();
        return $"/api/v1/{purpose}/{id:N}?exp={expires}&sig={Sign(purpose, id, expires)}";
    }

    private bool Check(string purpose, Guid id, long expires, string? signature)
    {
        if (signature is null || expires < time.GetUtcNow().ToUnixTimeSeconds()) return false;
        var expected = Encoding.ASCII.GetBytes(Sign(purpose, id, expires));
        return CryptographicOperations.FixedTimeEquals(expected, Encoding.ASCII.GetBytes(signature));
    }

    private string Sign(string purpose, Guid id, long expires) =>
        WebEncoders.Base64UrlEncode(HMACSHA256.HashData(key, Encoding.ASCII.GetBytes($"{purpose}.{id:N}.{expires.ToString(CultureInfo.InvariantCulture)}")));
}

using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace DmzMoodle.Domain;

/// <summary>Eingaberegeln für Konten und Kurse. Fehlertexte sind deutsch und gehen direkt an die App.</summary>
public static partial class Validation
{
    public const int UsernameMin = 3;
    public const int UsernameMax = 32;
    public const int PasswordMin = 10;
    public const int PasswordMax = 128;
    public const int DisplayNameMax = 80;
    public const int CourseTitleMax = 120;
    public const int CourseDescriptionMax = 4000;
    public const int SectionTitleMax = 120;
    public const int SectionSummaryMax = 2000;
    public const int EnrollmentKeyLength = 8;
    public const int CircleNameMax = 80;
    public const int CircleDescriptionMax = 500;
    public const int MaterialTitleMax = 120;
    public const int MaterialBodyMax = 50_000;
    public const int UrlMax = 2000;
    /// <summary>Höchstgröße einer Datei (50 MB): genug für Skripte, Hörbeispiele und kurze Videos.</summary>
    public const long FileMaxBytes = 50L * 1024 * 1024;

    /// <summary>Erlaubte Dateitypen für Lernmaterial. Keine ausführbaren Dateien, kein HTML.</summary>
    public static readonly IReadOnlyDictionary<string, string> AllowedFileTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".webp"] = "image/webp",
        [".gif"] = "image/gif",
        [".mp3"] = "audio/mpeg",
        [".m4a"] = "audio/mp4",
        [".wav"] = "audio/wav",
        [".ogg"] = "audio/ogg",
        [".mp4"] = "video/mp4",
        [".webm"] = "video/webm",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".pptx"] = "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        [".txt"] = "text/plain",
    };

    [GeneratedRegex("^[a-z0-9._-]+$")]
    private static partial Regex UsernamePattern();

    /// <summary>Benutzernamen werden kleingeschrieben und ohne Leerzeichen gespeichert.</summary>
    public static string NormalizeUsername(string? username) => (username ?? string.Empty).Trim().ToLowerInvariant();

    public static string? UsernameError(string normalized)
    {
        if (normalized.Length < UsernameMin || normalized.Length > UsernameMax)
            return $"Der Benutzername braucht {UsernameMin} bis {UsernameMax} Zeichen.";
        if (!UsernamePattern().IsMatch(normalized))
            return "Erlaubt sind Kleinbuchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.";
        return null;
    }

    public static string? PasswordError(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < PasswordMin)
            return $"Das Passwort braucht mindestens {PasswordMin} Zeichen.";
        if (password.Length > PasswordMax)
            return $"Das Passwort darf höchstens {PasswordMax} Zeichen haben.";
        return null;
    }

    public static string? DisplayNameError(string? name)
    {
        var trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length == 0) return "Bitte einen Namen angeben.";
        return trimmed.Length > DisplayNameMax ? $"Der Name darf höchstens {DisplayNameMax} Zeichen haben." : null;
    }

    public static string? CourseTitleError(string? title)
    {
        var trimmed = title?.Trim() ?? string.Empty;
        if (trimmed.Length < 3) return "Der Kurstitel braucht mindestens 3 Zeichen.";
        return trimmed.Length > CourseTitleMax ? $"Der Kurstitel darf höchstens {CourseTitleMax} Zeichen haben." : null;
    }

    public static string? CourseDescriptionError(string? description) =>
        (description?.Length ?? 0) > CourseDescriptionMax ? $"Die Beschreibung darf höchstens {CourseDescriptionMax} Zeichen haben." : null;

    public static string? SectionTitleError(string? title)
    {
        var trimmed = title?.Trim() ?? string.Empty;
        if (trimmed.Length == 0) return "Bitte einen Titel für den Abschnitt angeben.";
        return trimmed.Length > SectionTitleMax ? $"Der Titel darf höchstens {SectionTitleMax} Zeichen haben." : null;
    }

    public static string? SectionSummaryError(string? summary) =>
        (summary?.Length ?? 0) > SectionSummaryMax ? $"Die Beschreibung darf höchstens {SectionSummaryMax} Zeichen haben." : null;

    public static string? CircleNameError(string? name)
    {
        var trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length < 2) return "Der Name des Kreises braucht mindestens 2 Zeichen.";
        return trimmed.Length > CircleNameMax ? $"Der Name darf höchstens {CircleNameMax} Zeichen haben." : null;
    }

    public static string? CircleDescriptionError(string? description) =>
        (description?.Length ?? 0) > CircleDescriptionMax ? $"Die Beschreibung darf höchstens {CircleDescriptionMax} Zeichen haben." : null;

    public static string? MaterialTitleError(string? title)
    {
        var trimmed = title?.Trim() ?? string.Empty;
        if (trimmed.Length == 0) return "Bitte einen Titel für das Material angeben.";
        return trimmed.Length > MaterialTitleMax ? $"Der Titel darf höchstens {MaterialTitleMax} Zeichen haben." : null;
    }

    public static string? MaterialBodyError(string? body)
    {
        if (string.IsNullOrWhiteSpace(body)) return "Bitte einen Text eingeben.";
        return body.Length > MaterialBodyMax ? $"Der Text darf höchstens {MaterialBodyMax:N0} Zeichen haben." : null;
    }

    /// <summary>Nur vollständige http(s)-Adressen; keine javascript:- oder data:-Links.</summary>
    public static string? UrlError(string? url)
    {
        var trimmed = url?.Trim() ?? string.Empty;
        if (trimmed.Length == 0) return "Bitte eine Adresse angeben.";
        if (trimmed.Length > UrlMax) return $"Die Adresse darf höchstens {UrlMax} Zeichen haben.";
        return Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp) && uri.Host.Length > 0
            ? null
            : "Bitte eine vollständige Adresse mit https:// angeben.";
    }

    /// <summary>Dateityp aus der Endung bestimmen; null, wenn nicht erlaubt.</summary>
    public static string? ContentTypeFor(string? fileName)
    {
        var ext = Path.GetExtension(fileName ?? string.Empty);
        return AllowedFileTypes.TryGetValue(ext, out var type) ? type : null;
    }

    public static string? FileError(string? fileName, long size)
    {
        if (string.IsNullOrWhiteSpace(fileName) || size <= 0) return "Bitte eine Datei auswählen.";
        if (size > FileMaxBytes) return "Die Datei ist zu groß (höchstens 50 MB).";
        return ContentTypeFor(fileName) is null ? "Dieser Dateityp wird nicht unterstützt. Erlaubt sind PDF, Bilder, Audio, Video und Office-Dokumente." : null;
    }

    /// <summary>Dateiname ohne Pfad und Steuerzeichen, höchstens 120 Zeichen.</summary>
    public static string SafeFileName(string fileName)
    {
        var name = Path.GetFileName(fileName.Replace('\\', '/'));
        var clean = new string(name.Where(c => !char.IsControl(c) && c != '"').ToArray()).Trim();
        if (clean.Length == 0) clean = "datei";
        return clean.Length <= 120 ? clean : string.Concat(clean.AsSpan(0, 100), Path.GetExtension(clean));
    }

    /// <summary>Gemeinschaftscode: genau vier Ziffern.</summary>
    public static bool IsCommunityCode(string? code) => code is { Length: 4 } && code.All(char.IsAsciiDigit);

    // Ohne leicht verwechselbare Zeichen (0/O, 1/I/L), damit Schlüssel gut vorlesbar sind.
    private const string KeyAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    /// <summary>Zufälliger Einschreibeschlüssel, z. B. „K7QM-4XPA“ ohne Bindestrich gespeichert.</summary>
    public static string NewEnrollmentKey()
    {
        Span<char> chars = stackalloc char[EnrollmentKeyLength];
        for (var i = 0; i < chars.Length; i++) chars[i] = KeyAlphabet[RandomNumberGenerator.GetInt32(KeyAlphabet.Length)];
        return new string(chars);
    }

    /// <summary>Eingabe des Schlüssels tolerant normalisieren (Groß-/Kleinschreibung, Bindestriche, Leerzeichen).</summary>
    public static string NormalizeEnrollmentKey(string? key) =>
        new((key ?? string.Empty).Where(char.IsLetterOrDigit).Select(char.ToUpperInvariant).ToArray());
}

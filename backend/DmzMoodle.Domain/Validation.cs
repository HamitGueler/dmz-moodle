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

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
    public const long BannerImageMaxBytes = 5L * 1024 * 1024;
    public const int QuizTitleMax = 120;
    public const int QuizDescriptionMax = 2000;
    public const int QuestionPromptMax = 2000;
    public const int OptionTextMax = 500;
    public const int AnswerTextMax = 4000;
    public const int QuestionsMax = 50;
    public const int OptionsMax = 10;
    public const int PointsMax = 100;
    public const int NoticeTitleMax = 120;
    public const int NoticeBodyMax = 2000;

    /// <summary>Bannerfarben: ruhige Töne passend zu Marineblau und Beige, alle mit weißer Schrift lesbar (Kontrast ≥ 4,5:1).</summary>
    public static readonly IReadOnlyList<string> BannerColors = ["#2F404C", "#3E6B73", "#5B4E7A", "#7A5A3A", "#2E6B47", "#1F5A8A", "#8A4B5C", "#4E5D2E"];

    /// <summary>Erlaubte Bannerbilder.</summary>
    public static readonly IReadOnlyDictionary<string, string> BannerImageTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".webp"] = "image/webp",
    };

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

    public static string? NoticeTitleError(string? title)
    {
        var trimmed = title?.Trim() ?? string.Empty;
        if (trimmed.Length < 3) return "Der Titel braucht mindestens 3 Zeichen.";
        return trimmed.Length > NoticeTitleMax ? $"Der Titel darf höchstens {NoticeTitleMax} Zeichen haben." : null;
    }

    public static string? NoticeBodyError(string? body) =>
        (body?.Length ?? 0) > NoticeBodyMax ? $"Der Text darf höchstens {NoticeBodyMax} Zeichen haben." : null;

    /// <summary>Ablaufdatum muss in der Zukunft und nach dem Termin liegen (sonst wäre der Hinweis sofort weg).</summary>
    public static string? NoticeDatesError(DateTimeOffset? dueAt, DateTimeOffset? expiresAt, DateTimeOffset now)
    {
        if (expiresAt is { } end && end <= now) return "Das Ablaufdatum muss in der Zukunft liegen.";
        if (expiresAt is { } e && dueAt is { } due && e < due) return "Das Ablaufdatum darf nicht vor dem Termin liegen.";
        return null;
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

    public static string? BannerColorError(string? color) =>
        color is null || BannerColors.Contains(color.ToUpperInvariant()) ? null : "Bitte eine Farbe aus der Auswahl nehmen.";

    public static string? BannerImageError(string? fileName, long size)
    {
        if (string.IsNullOrWhiteSpace(fileName) || size <= 0) return "Bitte ein Bild auswählen.";
        if (size > BannerImageMaxBytes) return "Das Bild ist zu groß (höchstens 5 MB).";
        return BannerImageTypes.ContainsKey(Path.GetExtension(fileName)) ? null : "Bitte ein Bild im Format PNG, JPEG oder WebP wählen.";
    }

    /// <summary>Audio-Antworten: nur Audiodateien, bis 50 MB.</summary>
    public static string? AudioAnswerError(string? fileName, long size)
    {
        if (FileError(fileName, size) is { } error) return error;
        return ContentTypeFor(fileName)!.StartsWith("audio/", StringComparison.Ordinal) || Path.GetExtension(fileName!).Equals(".webm", StringComparison.OrdinalIgnoreCase)
            ? null
            : "Bitte eine Audiodatei (MP3, M4A, WAV, OGG, WebM) wählen.";
    }

    public const int TimeLimitMax = 300;
    public const int AttemptsMax = 5;

    /// <summary>Prüfung der Abschlusstest-Optionen eines Quiz.</summary>
    public static string? QuizOptionsError(int? timeLimitMinutes, int maxAttempts, int? passPercent, bool resultAfterDue, DateTimeOffset? dueAt)
    {
        if (timeLimitMinutes is < 1 or > TimeLimitMax) return $"Das Zeitlimit liegt zwischen 1 und {TimeLimitMax} Minuten.";
        if (maxAttempts is < 1 or > AttemptsMax) return $"Erlaubt sind 1 bis {AttemptsMax} Versuche.";
        if (passPercent is < 1 or > 100) return "Die Bestehensgrenze liegt zwischen 1 und 100 Prozent.";
        if (resultAfterDue && dueAt is null) return "„Ergebnis erst nach der Frist“ braucht eine Frist.";
        return null;
    }

    public static string? QuizTitleError(string? title)
    {
        var trimmed = title?.Trim() ?? string.Empty;
        if (trimmed.Length == 0) return "Bitte einen Titel für das Quiz angeben.";
        return trimmed.Length > QuizTitleMax ? $"Der Titel darf höchstens {QuizTitleMax} Zeichen haben." : null;
    }

    /// <summary>Prüft eine Frage; position ist 1-basiert für die Meldung („Frage 3: …“).</summary>
    public static string? QuestionError(int position, QuestionKind kind, string? prompt, int points, IReadOnlyList<(string? Text, bool Correct)> options)
    {
        var prefix = $"Frage {position}: ";
        if (!Enum.IsDefined(kind)) return prefix + "Unbekannter Fragetyp.";
        var p = prompt?.Trim() ?? string.Empty;
        if (p.Length == 0) return prefix + "Bitte eine Frage eingeben.";
        if (p.Length > QuestionPromptMax) return prefix + $"Die Frage darf höchstens {QuestionPromptMax} Zeichen haben.";
        if (points < 0 || points > PointsMax) return prefix + $"Punkte müssen zwischen 0 und {PointsMax} liegen.";
        if (kind == QuestionKind.Text || QuestionScoring.IsFile(kind)) return options.Count == 0 ? null : prefix + "Diese Frage hat keine Antwortoptionen.";
        if (options.Any(o => string.IsNullOrWhiteSpace(o.Text))) return prefix + "Bitte alle Antwortoptionen ausfüllen.";
        if (kind is QuestionKind.Cloze or QuestionKind.Matching or QuestionKind.Ordering or QuestionKind.ShortAnswer)
        {
            if (options.Count > OptionsMax) return prefix + $"Höchstens {OptionsMax} Einträge.";
            if (options.Any(o => o.Text!.Trim().Length > OptionTextMax)) return prefix + $"Ein Eintrag darf höchstens {OptionTextMax} Zeichen haben.";
            switch (kind)
            {
                case QuestionKind.Cloze:
                    var gaps = QuestionScoring.CountGaps(p);
                    if (gaps == 0) return prefix + "Bitte mindestens eine Lücke mit „___“ in den Text setzen.";
                    if (gaps != options.Count) return prefix + $"Der Text hat {gaps} Lücken, aber {options.Count} Lösungen.";
                    break;
                case QuestionKind.Matching:
                    if (options.Count < 2) return prefix + "Bitte mindestens zwei Paare angeben.";
                    if (options.Any(o => QuestionScoring.SplitPair(o.Text!) is null)) return prefix + "Jedes Paar braucht eine linke und eine rechte Seite.";
                    break;
                case QuestionKind.Ordering:
                    if (options.Count < 2) return prefix + "Bitte mindestens zwei Einträge angeben.";
                    break;
                case QuestionKind.ShortAnswer:
                    if (options.Count < 1) return prefix + "Bitte mindestens eine akzeptierte Antwort angeben.";
                    break;
            }
            return null;
        }
        if (options.Any(o => o.Text!.Trim().Length > OptionTextMax)) return prefix + $"Eine Antwort darf höchstens {OptionTextMax} Zeichen haben.";
        var correct = options.Count(o => o.Correct);
        return kind switch
        {
            QuestionKind.TrueFalse when options.Count != 2 || correct != 1 => prefix + "Bitte „Wahr“ oder „Falsch“ als richtige Antwort wählen.",
            QuestionKind.SingleChoice when options.Count < 2 || options.Count > OptionsMax => prefix + $"Bitte 2 bis {OptionsMax} Antwortoptionen angeben.",
            QuestionKind.SingleChoice when correct != 1 => prefix + "Bitte genau eine richtige Antwort markieren.",
            QuestionKind.MultipleChoice when options.Count < 2 || options.Count > OptionsMax => prefix + $"Bitte 2 bis {OptionsMax} Antwortoptionen angeben.",
            QuestionKind.MultipleChoice when correct < 1 => prefix + "Bitte mindestens eine richtige Antwort markieren.",
            _ => null,
        };
    }

    /// <summary>
    /// Automatische Bewertung: volle Punkte nur bei genau den richtigen Optionen (bei Mehrfachauswahl
    /// alle richtigen und keine falsche), sonst 0. Textaufgaben: null (manuell).
    /// </summary>
    public static int? AutoScore(QuestionKind kind, int points, IReadOnlyCollection<Guid> correct, IReadOnlyCollection<Guid> selected) =>
        kind == QuestionKind.Text ? null : correct.Count == selected.Count && correct.All(selected.Contains) ? points : 0;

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

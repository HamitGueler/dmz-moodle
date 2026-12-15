using System.Text.Json;

namespace DmzMoodle.Domain;

/// <summary>Option einer Frage für die Bewertung (unabhängig von der Datenbank).</summary>
public sealed record ScoringOption(Guid Id, string Text, bool IsCorrect, int Position);

/// <summary>
/// Automatische Bewertung der Fragetypen (README, Abschnitt 5 „Quizze“). Rückgabe null = muss die
/// Lehrkraft bewerten. Die App spiegelt die Regeln in <c>src/domain/scoring.ts</c>.
/// </summary>
public static class QuestionScoring
{
    public const string GapMarker = "___";
    public const char PairSeparator = '\t';

    /// <summary>Kann die Lehrkraft Punkte von Hand vergeben?</summary>
    public static bool IsManual(QuestionKind kind) => kind is QuestionKind.Text or QuestionKind.ShortAnswer or QuestionKind.FileUpload or QuestionKind.Audio;

    /// <summary>Antwort ist eine hochgeladene Datei.</summary>
    public static bool IsFile(QuestionKind kind) => kind is QuestionKind.FileUpload or QuestionKind.Audio;

    /// <summary>Nur bei diesen Typen gibt es Optionen mit Lösungen, die verborgen bleiben müssen.</summary>
    public static bool HidesOptionText(QuestionKind kind) => kind is QuestionKind.Cloze or QuestionKind.ShortAnswer;

    public static int CountGaps(string prompt)
    {
        var count = 0;
        for (var i = prompt.IndexOf(GapMarker, StringComparison.Ordinal); i >= 0; i = prompt.IndexOf(GapMarker, i + GapMarker.Length, StringComparison.Ordinal)) count++;
        return count;
    }

    public static (string Left, string Right)? SplitPair(string text)
    {
        var i = text.IndexOf(PairSeparator);
        if (i < 0) return null;
        var left = text[..i].Trim();
        var right = text[(i + 1)..].Trim();
        return left.Length == 0 || right.Length == 0 ? null : (left, right);
    }

    /// <summary>Klein, Leerraum zusammengezogen: „ Tajwid  “ = „tajwid“.</summary>
    public static string Normalize(string? text) =>
        string.Join(' ', (text ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).ToLowerInvariant();

    public static IReadOnlyList<string> ParseGapAnswers(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try { return JsonSerializer.Deserialize<List<string>>(json) ?? []; }
        catch (JsonException) { return []; }
    }

    public static IReadOnlyDictionary<Guid, string> ParseMatches(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new Dictionary<Guid, string>();
        try
        {
            var raw = JsonSerializer.Deserialize<Dictionary<string, string>>(json) ?? [];
            return raw.Where(kv => Guid.TryParse(kv.Key, out _)).ToDictionary(kv => Guid.Parse(kv.Key), kv => kv.Value);
        }
        catch (JsonException) { return new Dictionary<Guid, string>(); }
    }

    private static int Share(int points, int right, int total) => total == 0 ? 0 : points * right / total;

    /// <summary>
    /// Punkte für eine Antwort. Auswahl und Wahr/Falsch: nur genau die richtigen Optionen. Lückentext und
    /// Zuordnung: anteilig nach richtigen Lücken/Paaren, abgerundet. Reihenfolge: nur ganz richtig.
    /// Kurzantwort: volle Punkte bei einer akzeptierten Antwort, sonst null (Lehrkraft bewertet).
    /// Textaufgabe: leer = 0, sonst null.
    /// </summary>
    public static int? Score(QuestionKind kind, int points, IReadOnlyList<ScoringOption> options, IReadOnlyCollection<Guid> selected, string? text)
    {
        switch (kind)
        {
            case QuestionKind.Text:
            case QuestionKind.FileUpload:
            case QuestionKind.Audio:
                // Bei Dateiantworten steht im Text der Dateiname; ohne Datei gibt es 0 Punkte.
                return string.IsNullOrWhiteSpace(text) ? 0 : null;
            case QuestionKind.ShortAnswer:
                if (string.IsNullOrWhiteSpace(text)) return 0;
                var typed = Normalize(text);
                return options.Any(o => o.Text.Split('|').Any(v => Normalize(v) == typed)) ? points : null;
            case QuestionKind.Cloze:
                {
                    var gaps = options.OrderBy(o => o.Position).ToList();
                    var given = ParseGapAnswers(text);
                    var right = gaps.Where((g, i) => i < given.Count && g.Text.Split('|').Any(v => Normalize(v) == Normalize(given[i]) && Normalize(v).Length > 0)).Count();
                    return Share(points, right, gaps.Count);
                }
            case QuestionKind.Matching:
                {
                    var given = ParseMatches(text);
                    var right = options.Count(o => SplitPair(o.Text) is { } p && given.TryGetValue(o.Id, out var g) && Normalize(g) == Normalize(p.Right));
                    return Share(points, right, options.Count);
                }
            case QuestionKind.Ordering:
                {
                    var expected = options.OrderBy(o => o.Position).Select(o => o.Id).ToList();
                    return expected.SequenceEqual(selected) ? points : 0;
                }
            default:
                {
                    var correct = options.Where(o => o.IsCorrect).Select(o => o.Id).ToList();
                    return correct.Count == selected.Count && correct.All(selected.Contains) ? points : 0;
                }
        }
    }
}

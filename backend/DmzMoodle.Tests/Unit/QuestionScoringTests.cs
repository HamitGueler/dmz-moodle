using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Unit;

public class QuestionScoringTests
{
    private static ScoringOption Opt(string text, int pos, bool correct = true) => new(Guid.NewGuid(), text, correct, pos);

    [Fact]
    public void Luckentext_zaehlt_anteilig_und_ignoriert_Gross_und_Kleinschreibung()
    {
        var gaps = new[] { Opt("Fajr|Subh", 0), Opt("Maghrib", 1), Opt("Isha", 2), Opt("Asr", 3) };
        Assert.Equal(8, QuestionScoring.Score(QuestionKind.Cloze, 8, gaps, [], """["  fajr ","MAGHRIB","Isha","Asr"]"""));
        Assert.Equal(4, QuestionScoring.Score(QuestionKind.Cloze, 8, gaps, [], """["Subh","Maghrib","falsch","x"]"""));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Cloze, 8, gaps, [], null));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Cloze, 8, gaps, [], "kein json"));
    }

    [Fact]
    public void Luckentext_leere_Antwort_ist_nie_richtig()
    {
        var gaps = new[] { Opt("a|", 0) };
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Cloze, 2, gaps, [], """[""]"""));
    }

    [Fact]
    public void Zuordnung_zaehlt_richtige_Paare()
    {
        var a = Opt("Fajr\t2 Rakat", 0);
        var b = Opt("Dhuhr\t4 Rakat", 1);
        var c = Opt("Maghrib\t3 Rakat", 2);
        var json = $$"""{"{{a.Id}}":"2 Rakat","{{b.Id}}":"3 rakat","{{c.Id}}":"3 Rakat"}""";
        Assert.Equal(4, QuestionScoring.Score(QuestionKind.Matching, 6, [a, b, c], [], json));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Matching, 6, [a, b, c], [], "{}"));
    }

    [Fact]
    public void Reihenfolge_nur_ganz_richtig()
    {
        var o = new[] { Opt("1", 0), Opt("2", 1), Opt("3", 2) };
        Assert.Equal(3, QuestionScoring.Score(QuestionKind.Ordering, 3, o, o.Select(x => x.Id).ToList(), null));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Ordering, 3, o, [o[1].Id, o[0].Id, o[2].Id], null));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Ordering, 3, o, [], null));
    }

    [Fact]
    public void Kurzantwort_bei_Treffer_voll_sonst_Handbewertung_leer_null_Punkte()
    {
        var o = new[] { Opt("Idgham", 0), Opt("Idgham bi ghunna|Idgham mit Ghunna", 1) };
        Assert.Equal(2, QuestionScoring.Score(QuestionKind.ShortAnswer, 2, o, [], "  idgham MIT  ghunna "));
        Assert.Null(QuestionScoring.Score(QuestionKind.ShortAnswer, 2, o, [], "Ikhfa"));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.ShortAnswer, 2, o, [], "  "));
    }

    [Fact]
    public void Auswahl_wie_bisher_und_Text_manuell()
    {
        var a = Opt("A", 0); var b = Opt("B", 1, false);
        Assert.Equal(1, QuestionScoring.Score(QuestionKind.SingleChoice, 1, [a, b], [a.Id], null));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.SingleChoice, 1, [a, b], [b.Id], null));
        Assert.Null(QuestionScoring.Score(QuestionKind.Text, 3, [], [], "Antwort"));
        Assert.Equal(0, QuestionScoring.Score(QuestionKind.Text, 3, [], [], ""));
    }

    [Fact]
    public void Validierung_der_neuen_Typen()
    {
        static string? V(QuestionKind k, string prompt, params string[] opts) =>
            Validation.QuestionError(1, k, prompt, 1, opts.Select(o => ((string?)o, false)).ToList());
        Assert.Null(V(QuestionKind.Cloze, "Das ___ ist das erste Gebet, das ___ das letzte.", "Fajr", "Isha"));
        Assert.Contains("Lücke", V(QuestionKind.Cloze, "Ohne Lücke", "x")!);
        Assert.Contains("2 Lücken", V(QuestionKind.Cloze, "___ und ___", "x")!);
        Assert.Null(V(QuestionKind.Matching, "Ordne zu", "a\tb", "c\td"));
        Assert.Contains("Paar", V(QuestionKind.Matching, "Ordne zu", "a\tb")!);
        Assert.Contains("linke und eine rechte", V(QuestionKind.Matching, "Ordne zu", "a\tb", "ohne trenner")!);
        Assert.Null(V(QuestionKind.Ordering, "Sortiere", "eins", "zwei"));
        Assert.Contains("zwei", V(QuestionKind.Ordering, "Sortiere", "eins")!);
        Assert.Null(V(QuestionKind.ShortAnswer, "Wie heißt …?", "Antwort"));
        Assert.Contains("akzeptierte", V(QuestionKind.ShortAnswer, "Wie heißt …?")!);
    }
}

using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Unit;

public class ValidationTests
{
    [Theory]
    [InlineData("  Amina.K ", "amina.k")]
    [InlineData(null, "")]
    public void Benutzername_wird_normalisiert(string? input, string expected) =>
        Assert.Equal(expected, Validation.NormalizeUsername(input));

    [Theory]
    [InlineData("ab", false)]
    [InlineData("amina_k-1.2", true)]
    [InlineData("amina k", false)]
    [InlineData("ümit", false)]
    public void Benutzername_Regeln(string normalized, bool valid) =>
        Assert.Equal(valid, Validation.UsernameError(normalized) is null);

    [Theory]
    [InlineData(null, false)]
    [InlineData("kurz", false)]
    [InlineData("lang-genug-123", true)]
    public void Passwort_Regeln(string? password, bool valid) =>
        Assert.Equal(valid, Validation.PasswordError(password) is null);

    [Theory]
    [InlineData("1234", true)]
    [InlineData("123", false)]
    [InlineData("12a4", false)]
    [InlineData(null, false)]
    public void Gemeinschaftscode(string? code, bool valid) => Assert.Equal(valid, Validation.IsCommunityCode(code));

    [Fact]
    public void Einschreibeschluessel_ist_lesbar_und_eindeutig_genug()
    {
        var keys = Enumerable.Range(0, 200).Select(_ => Validation.NewEnrollmentKey()).ToList();
        Assert.All(keys, k =>
        {
            Assert.Equal(Validation.EnrollmentKeyLength, k.Length);
            Assert.DoesNotContain('0', k);
            Assert.DoesNotContain('O', k);
            Assert.DoesNotContain('1', k);
            Assert.DoesNotContain('I', k);
        });
        Assert.True(keys.Distinct().Count() > 195);
    }

    [Theory]
    [InlineData("k7qm-4xpa", "K7QM4XPA")]
    [InlineData(" K7QM 4XPA ", "K7QM4XPA")]
    public void Schluesseleingabe_wird_tolerant_normalisiert(string input, string expected) =>
        Assert.Equal(expected, Validation.NormalizeEnrollmentKey(input));

    [Theory]
    [InlineData("ab", false)]
    [InlineData("Tajwid für Anfänger", true)]
    public void Kurstitel(string title, bool valid) => Assert.Equal(valid, Validation.CourseTitleError(title) is null);
}

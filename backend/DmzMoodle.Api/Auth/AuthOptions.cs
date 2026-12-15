namespace DmzMoodle.Api.Auth;

/// <summary>Einstellungen der Anmeldung (Abschnitt „Auth“ in appsettings bzw. Umgebungsvariablen Auth__…).</summary>
public sealed class AuthOptions
{
    public const string Section = "Auth";

    /// <summary>Schlüssel zum Signieren der Tokens, mindestens 32 Zeichen. Leer nur in Development (dann zufällig je Start).</summary>
    public string? SigningKey { get; set; }

    public TimeSpan TokenLifetime { get; set; } = TimeSpan.FromHours(12);

    /// <summary>Gemeinschaftscode beim ersten Start, falls noch keiner gespeichert ist.</summary>
    public string? InitialCommunityCode { get; set; }

    /// <summary>Erstes Admin-Konto, falls es noch keins gibt. Passwort muss beim ersten Anmelden geändert werden.</summary>
    public string? BootstrapAdminUsername { get; set; }
    public string? BootstrapAdminPassword { get; set; }

    /// <summary>Testkonten admin, lehrer, schueler (nur Development, nie in Produktion).</summary>
    public bool SeedDemoAccounts { get; set; }
    public string? DemoPassword { get; set; }

    /// <summary>Anmelde- und Registrierungsversuche je IP und Minute.</summary>
    public int AuthRequestsPerMinute { get; set; } = 10;

    /// <summary>Fehlermeldungen der App je Konto und Minute.</summary>
    public int ClientErrorsPerMinute { get; set; } = 30;
}

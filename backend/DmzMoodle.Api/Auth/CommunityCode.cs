using System.Security.Cryptography;
using DmzMoodle.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Auth;

/// <summary>
/// Gemeinschaftscode (vier Ziffern) für die Registrierung, wie in DMZ Finanzen:
/// Wer den Code kennt (z. B. aus dem Unterricht), kann ein Schülerkonto anlegen.
/// Admins sehen und erneuern ihn in der Verwaltung. Bestehende Konten bleiben beim Wechsel gültig.
/// </summary>
public sealed class CommunityCodeService(AppDbContext db)
{
    public const string Key = "CommunityCode";

    public async Task<string?> GetAsync(CancellationToken ct) =>
        (await db.Settings.AsNoTracking().FirstOrDefaultAsync(s => s.Key == Key, ct))?.Value;

    public async Task<string> SetAsync(string? code, CancellationToken ct)
    {
        var value = code ?? RandomNumberGenerator.GetInt32(0, 10_000).ToString("D4");
        var existing = await db.Settings.FirstOrDefaultAsync(s => s.Key == Key, ct);
        if (existing is null) db.Settings.Add(new Setting { Key = Key, Value = value });
        else existing.Value = value;
        await db.SaveChangesAsync(ct);
        return value;
    }

    /// <summary>Vergleich in konstanter Zeit, damit die Antwortzeit nichts über den Code verrät.</summary>
    public async Task<bool> MatchesAsync(string? candidate, CancellationToken ct)
    {
        var code = await GetAsync(ct);
        if (code is null || candidate is null) return false;
        return CryptographicOperations.FixedTimeEquals(System.Text.Encoding.UTF8.GetBytes(code), System.Text.Encoding.UTF8.GetBytes(candidate.Trim()));
    }
}

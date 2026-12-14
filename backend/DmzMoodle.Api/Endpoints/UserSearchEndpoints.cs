using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Domain;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record UserSuggestionDto(Guid Id, string Username, string DisplayName, UserRole Role);

/// <summary>
/// Vorschläge beim Hinzufügen von Teilnehmenden (README, Abschnitt 5 „Teilnehmende“). Nur für Lehrkräfte und Admins,
/// nur aktive Konten, höchstens 10 Treffer, nur Name und Benutzername (keine weiteren Daten).
/// </summary>
public static class UserSearchEndpoints
{
    public const int MaxResults = 10;

    public static void MapUserSearchEndpoints(this IEndpointRouteBuilder api)
    {
        api.MapGet("/users/search", Search).WithTags("Konten").RequireAuthorization(Policies.Teacher);
    }

    private static async Task<IResult> Search(string? q, AppDbContext db, CancellationToken ct)
    {
        var s = q?.Trim().ToLowerInvariant() ?? string.Empty;
        if (s.Length == 0) return Results.Ok(Array.Empty<UserSuggestionDto>());
        if (s.Length > 100) s = s[..100];
        var rows = await db.Users.AsNoTracking()
            .Where(u => !u.Disabled && (u.Username.Contains(s) || u.DisplayName.ToLower().Contains(s)))
            // Treffer am Wortanfang zuerst: „Ah“ zeigt Ahmed vor Fatimah.
            .OrderBy(u => u.DisplayName.ToLower().StartsWith(s) || u.Username.StartsWith(s) ? 0 : 1)
            .ThenBy(u => u.DisplayName).ThenBy(u => u.Username)
            .Take(MaxResults)
            .Select(u => new UserSuggestionDto(u.Id, u.Username, u.DisplayName, u.Role))
            .ToListAsync(ct);
        return Results.Ok(rows);
    }
}

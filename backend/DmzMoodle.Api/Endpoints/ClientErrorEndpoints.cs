using System.Text.RegularExpressions;
using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record IncomingClientError(
    DateTimeOffset? At, string? Source, string? Name, string? Message, string? Stack, string? ComponentStack,
    bool? Fatal, string? Action, int? Status);
public sealed record ClientErrorBatch(IReadOnlyList<IncomingClientError>? Entries, string? Platform, string? AppVersion);
public sealed record ClientErrorDto(
    Guid Id, DateTimeOffset At, DateTimeOffset ReceivedAt, Guid? UserId, string UserName, string Role, string Source,
    string Name, string Message, string? Stack, string? ComponentStack, bool Fatal, string? Action, int? Status,
    string? Platform, string? AppVersion);

/// <summary>
/// Fehlerprotokoll (README, Abschnitt 5 „Fehlerprotokoll“), nach dem Vorbild von DMZ Finanzen: Die App meldet technische
/// Fehler, Admins sehen sie in der Verwaltung. Der Server bereinigt und kürzt erneut, Konto und Rolle kommen nur aus
/// dem Token. Grenzen: Rate Limit je Konto, 1–20 Einträge je Anfrage, Aufbewahrung 30 Tage bzw. 2000 Einträge.
/// </summary>
public static partial class ClientErrorEndpoints
{
    public const int MaxBatch = 20, MaxMessage = 500, MaxStack = 4000;
    private static readonly string[] Sources = ["render", "unhandled", "api", "action"];

    public static void MapClientErrorEndpoints(this IEndpointRouteBuilder api)
    {
        var group = api.MapGroup("/client-errors").WithTags("Fehlerprotokoll");
        group.MapPost("/", Report).RequireAuthorization(Policies.SignedIn).RequireRateLimiting(AuthSetup.ClientErrorRateLimit);
        group.MapGet("/", List).RequireAuthorization(Policies.Admin);
        group.MapDelete("/", Clear).RequireAuthorization(Policies.Admin);
    }

    private static async Task<IResult> Report(ClientErrorBatch input, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var entries = input.Entries ?? [];
        if (entries.Count is 0 or > MaxBatch) return Problems.BadRequest($"1 bis {MaxBatch} Einträge je Anfrage.");
        var user = CurrentUser.From(http.User);
        var name = await db.Users.AsNoTracking().Where(u => u.Id == user.Id).Select(u => u.DisplayName).FirstOrDefaultAsync(ct) ?? string.Empty;
        var now = time.GetUtcNow();
        foreach (var e in entries)
        {
            // Zeitstempel des Geräts nur übernehmen, wenn er plausibel ist.
            var at = e.At is { } t && t <= now.AddMinutes(5) && t >= now.AddDays(-30) ? t : now;
            db.ClientErrors.Add(new ClientError
            {
                ReceivedAt = now,
                At = at,
                UserId = user.Id,
                UserName = Cut(name, 100)!,
                Role = user.Role.ToString(),
                Source = Sources.Contains(e.Source) ? e.Source! : "unhandled",
                Name = Cut(Clean(e.Name) ?? "Error", 100)!,
                Message = Cut(Clean(e.Message) ?? "Unbekannter Fehler", MaxMessage)!,
                Stack = Cut(Clean(e.Stack), MaxStack),
                ComponentStack = Cut(Clean(e.ComponentStack), MaxStack),
                Fatal = e.Fatal ?? false,
                Action = Cut(Clean(e.Action), 100),
                Status = e.Status is >= 100 and <= 599 ? e.Status : null,
                Platform = Cut(Clean(input.Platform), 20),
                AppVersion = Cut(Clean(input.AppVersion), 20),
            });
        }
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static async Task<IResult> List(int? limit, AppDbContext db, CancellationToken ct)
    {
        var rows = await db.ClientErrors.AsNoTracking().OrderByDescending(e => e.ReceivedAt).Take(Math.Clamp(limit ?? 200, 1, 1000)).ToListAsync(ct);
        return Results.Ok(rows.Select(e => new ClientErrorDto(
            e.Id, e.At, e.ReceivedAt, e.UserId, e.UserName, e.Role, e.Source, e.Name, e.Message, e.Stack, e.ComponentStack,
            e.Fatal, e.Action, e.Status, e.Platform, e.AppVersion)).ToList());
    }

    private static async Task<IResult> Clear(HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var count = await db.ClientErrors.ExecuteDeleteAsync(ct);
        Audit.Add(db, time, CurrentUser.From(http.User).Id, "client-errors.cleared", "client-errors", Guid.Empty, $"{count} Einträge");
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static string? Cut(string? v, int max) => v is null ? null : v.Length > max ? string.Concat(v.AsSpan(0, max - 1), "…") : v;

    /// <summary>Entfernt Datei-URIs (können Dateinamen enthalten), Bearer-Tokens und JWTs.</summary>
    public static string? Clean(string? v)
    {
        if (string.IsNullOrEmpty(v)) return null;
        v = FileUri().Replace(v, "<Datei-URI>");
        v = Bearer().Replace(v, "Bearer <entfernt>");
        return Jwt().Replace(v, "<Token entfernt>");
    }

    [GeneratedRegex(@"\b(file|content|ph|assets-library|blob)://?[^\s'""),]+", RegexOptions.IgnoreCase)] private static partial Regex FileUri();
    [GeneratedRegex(@"Bearer\s+[A-Za-z0-9\-_.~+/]+=*", RegexOptions.IgnoreCase)] private static partial Regex Bearer();
    [GeneratedRegex(@"eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*")] private static partial Regex Jwt();
}

/// <summary>Räumt das Fehlerprotokoll alle sechs Stunden auf (30 Tage, höchstens 2000 Einträge).</summary>
public sealed class ClientErrorCleanup(IServiceScopeFactory scopes, TimeProvider time, ILogger<ClientErrorCleanup> log) : BackgroundService
{
    public static readonly TimeSpan Retention = TimeSpan.FromDays(30);
    public const int MaxEntries = 2000;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(6), time);
        do
        {
            try
            {
                var deleted = await PruneAsync(stoppingToken);
                if (deleted > 0 && log.IsEnabled(LogLevel.Information)) log.LogInformation("Fehlerprotokoll aufgeräumt: {Count} Einträge entfernt", deleted);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogWarning(ex, "Fehlerprotokoll konnte nicht aufgeräumt werden");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public async Task<int> PruneAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var cutoff = time.GetUtcNow() - Retention;
        var deleted = await db.ClientErrors.Where(e => e.ReceivedAt < cutoff).ExecuteDeleteAsync(ct);
        var keepFrom = await db.ClientErrors.OrderByDescending(e => e.ReceivedAt).Skip(MaxEntries).Select(e => (DateTimeOffset?)e.ReceivedAt).FirstOrDefaultAsync(ct);
        if (keepFrom is { } edge) deleted += await db.ClientErrors.Where(e => e.ReceivedAt <= edge).ExecuteDeleteAsync(ct);
        return deleted;
    }
}

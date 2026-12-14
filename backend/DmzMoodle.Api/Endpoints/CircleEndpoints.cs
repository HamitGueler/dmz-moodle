using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record CircleDto(Guid Id, string Name, string Description, int Position);
public sealed record CircleDetailDto(Guid Id, string Name, string Description, int Position, int MemberCount, int PendingCount, int CourseCount);
public sealed record CircleRequest(string? Name, string? Description);
public sealed record CircleMemberDto(Guid UserId, string Username, string DisplayName, UserRole Role, CircleStatus Status);
public sealed record AssignCircleRequest(string? Username);

/// <summary>
/// Kreise der Gemeinschaft (README, Abschnitt 5 „Kreise“). Admins legen Kreise an; Lehrkräfte und
/// Admins ordnen Personen zu und bestätigen selbst gewählte Kreise.
/// </summary>
public static class CircleEndpoints
{
    private const string CircleNotFound = "Kreis nicht gefunden.";

    public static void MapCircleEndpoints(this IEndpointRouteBuilder api)
    {
        // Öffentlich (ohne Anmeldung): Namen braucht die Registrierung. Keine Personen, keine Zahlen.
        api.MapGet("/circles", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Circles.AsNoTracking().OrderBy(c => c.Position).ThenBy(c => c.Name)
                .Select(c => new CircleDto(c.Id, c.Name, c.Description, c.Position)).ToListAsync(ct)))
            .WithTags("Kreise").AllowAnonymous();

        var circles = api.MapGroup("/circles").WithTags("Kreise").RequireAuthorization(Policies.Teacher);

        circles.MapGet("/overview", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Circles.AsNoTracking().OrderBy(c => c.Position).ThenBy(c => c.Name)
                .Select(c => new CircleDetailDto(
                    c.Id, c.Name, c.Description, c.Position,
                    db.Users.Count(u => u.CircleId == c.Id && u.CircleStatus == CircleStatus.Confirmed),
                    db.Users.Count(u => u.CircleId == c.Id && u.CircleStatus == CircleStatus.Pending),
                    db.CourseCircles.Count(cc => cc.CircleId == c.Id)))
                .ToListAsync(ct)));

        circles.MapPost("/", async (CircleRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (!CourseAccess.CanManageCircles(CurrentUser.From(http.User).Role)) return Problems.Forbidden("Kreise legt die Verwaltung an.");
            if (Problems.FirstError(Validation.CircleNameError(req.Name), Validation.CircleDescriptionError(req.Description)) is { } invalid) return invalid;
            var name = req.Name!.Trim();
            if (await db.Circles.AnyAsync(c => c.Name == name, ct)) return Problems.Conflict("Einen Kreis mit diesem Namen gibt es schon.");
            var position = (await db.Circles.Select(c => (int?)c.Position).MaxAsync(ct) ?? -1) + 1;
            var circle = new Circle { Name = name, Description = req.Description?.Trim() ?? string.Empty, Position = position, CreatedAt = time.GetUtcNow() };
            db.Circles.Add(circle);
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.created", "circle", circle.Id, name);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/v1/circles/{circle.Id}", new CircleDto(circle.Id, circle.Name, circle.Description, circle.Position));
        });

        circles.MapPut("/{id:guid}", async (Guid id, CircleRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (!CourseAccess.CanManageCircles(CurrentUser.From(http.User).Role)) return Problems.Forbidden("Kreise ändert die Verwaltung.");
            var circle = await db.Circles.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (circle is null) return Problems.NotFound(CircleNotFound);
            if (Problems.FirstError(Validation.CircleNameError(req.Name), Validation.CircleDescriptionError(req.Description)) is { } invalid) return invalid;
            var name = req.Name!.Trim();
            if (await db.Circles.AnyAsync(c => c.Name == name && c.Id != id, ct)) return Problems.Conflict("Einen Kreis mit diesem Namen gibt es schon.");
            circle.Name = name;
            circle.Description = req.Description?.Trim() ?? string.Empty;
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.updated", "circle", id, name);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new CircleDto(circle.Id, circle.Name, circle.Description, circle.Position));
        });

        circles.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (!CourseAccess.CanManageCircles(CurrentUser.From(http.User).Role)) return Problems.Forbidden("Kreise löscht die Verwaltung.");
            var circle = await db.Circles.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (circle is null) return Problems.NotFound(CircleNotFound);
            // Nur leere Kreise: sonst verlören Personen oder Kurse stillschweigend ihren Zugang.
            if (await db.Users.AnyAsync(u => u.CircleId == id, ct) || await db.CourseCircles.AnyAsync(cc => cc.CircleId == id, ct))
                return Problems.BadRequest("Der Kreis hat noch Mitglieder oder Kurse. Bitte zuerst alle verschieben.");
            db.Circles.Remove(circle);
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.deleted", "circle", id, circle.Name);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        circles.MapGet("/{id:guid}/members", async (Guid id, AppDbContext db, CancellationToken ct) =>
        {
            if (!await db.Circles.AnyAsync(c => c.Id == id, ct)) return Problems.NotFound(CircleNotFound);
            var members = await db.Users.AsNoTracking().Where(u => u.CircleId == id)
                .OrderBy(u => u.CircleStatus).ThenBy(u => u.DisplayName)
                .Select(u => new CircleMemberDto(u.Id, u.Username, u.DisplayName, u.Role, u.CircleStatus)).ToListAsync(ct);
            return Results.Ok(members);
        });

        // Person in diesen Kreis setzen (auch verschieben); gilt sofort als bestätigt.
        circles.MapPost("/{id:guid}/members", async (Guid id, AssignCircleRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (!await db.Circles.AnyAsync(c => c.Id == id, ct)) return Problems.NotFound(CircleNotFound);
            var username = Validation.NormalizeUsername(req.Username);
            var user = await db.Users.FirstOrDefaultAsync(u => u.Username == username && !u.Disabled, ct);
            if (user is null) return Problems.BadRequest("Kein aktives Konto mit diesem Benutzernamen gefunden.");
            user.CircleId = id;
            user.CircleStatus = CircleStatus.Confirmed;
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.member-assigned", "user", user.Id, id.ToString());
            await db.SaveChangesAsync(ct);
            return Results.Ok(new CircleMemberDto(user.Id, user.Username, user.DisplayName, user.Role, user.CircleStatus));
        });

        circles.MapPost("/{id:guid}/members/{userId:guid}/confirm", async (Guid id, Guid userId, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.CircleId == id, ct);
            if (user is null) return Problems.NotFound("Diese Person hat diesen Kreis nicht gewählt.");
            user.CircleStatus = CircleStatus.Confirmed;
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.member-confirmed", "user", user.Id, id.ToString());
            await db.SaveChangesAsync(ct);
            return Results.Ok(new CircleMemberDto(user.Id, user.Username, user.DisplayName, user.Role, user.CircleStatus));
        });

        // Aus dem Kreis nehmen (oder Wahl ablehnen).
        circles.MapDelete("/{id:guid}/members/{userId:guid}", async (Guid id, Guid userId, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.CircleId == id, ct);
            if (user is null) return Problems.NotFound("Diese Person ist nicht in diesem Kreis.");
            user.CircleId = null;
            user.CircleStatus = CircleStatus.None;
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "circle.member-removed", "user", user.Id, id.ToString());
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
    }
}

using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record LoginRequest(string? Username, string? Password);
public sealed record RegisterRequest(string? Username, string? DisplayName, string? Password, string? CommunityCode, Guid? CircleId = null);
public sealed record ChooseCircleRequest(Guid? CircleId);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record UpdateProfileRequest(string? DisplayName);
public sealed record UserDto(Guid Id, string Username, string DisplayName, UserRole Role, bool Disabled, bool MustChangePassword, DateTimeOffset CreatedAt, Guid? CircleId, CircleStatus CircleStatus)
{
    public static UserDto From(User u) => new(u.Id, u.Username, u.DisplayName, u.Role, u.Disabled, u.MustChangePassword, u.CreatedAt, u.CircleId, u.CircleStatus);
}
public sealed record TokenDto(string Token, DateTimeOffset ExpiresAt, UserDto User);

/// <summary>Anmelden, Registrieren und eigenes Konto (README, Abschnitt 8).</summary>
public static class AuthEndpoints
{
    // Gleiche Meldung für unbekanntes Konto und falsches Passwort: verrät nicht, welche Namen existieren.
    private const string WrongCredentials = "Benutzername oder Passwort ist falsch.";

    public static void MapAuthEndpoints(this IEndpointRouteBuilder api)
    {
        var auth = api.MapGroup("/auth").WithTags("Anmeldung").RequireRateLimiting(AuthSetup.AuthRateLimit);

        auth.MapPost("/login", async (LoginRequest req, AppDbContext db, IPasswordHasher<User> hasher, TokenService tokens, CancellationToken ct) =>
        {
            var username = Validation.NormalizeUsername(req.Username);
            var user = await db.Users.FirstOrDefaultAsync(u => u.Username == username, ct);
            if (user is null || string.IsNullOrEmpty(req.Password))
                return Problems.Unauthorized(WrongCredentials);
            var check = hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password);
            if (check == PasswordVerificationResult.Failed) return Problems.Unauthorized(WrongCredentials);
            if (user.Disabled) return Problems.Forbidden("Dieses Konto ist gesperrt. Bitte wende dich an die Verwaltung.");
            if (check == PasswordVerificationResult.SuccessRehashNeeded)
            {
                user.PasswordHash = hasher.HashPassword(user, req.Password);
                await db.SaveChangesAsync(ct);
            }
            var (token, expires) = tokens.Issue(user);
            return Results.Ok(new TokenDto(token, expires, UserDto.From(user)));
        });

        auth.MapPost("/register", async (RegisterRequest req, AppDbContext db, IPasswordHasher<User> hasher, TokenService tokens, CommunityCodeService codes, TimeProvider time, CancellationToken ct) =>
        {
            var username = Validation.NormalizeUsername(req.Username);
            if (Problems.FirstError(Validation.UsernameError(username), Validation.DisplayNameError(req.DisplayName), Validation.PasswordError(req.Password)) is { } invalid)
                return invalid;
            if (!await codes.MatchesAsync(req.CommunityCode, ct))
                return Problems.BadRequest("Der Gemeinschaftscode stimmt nicht. Du erhältst ihn von deiner Lehrkraft.");
            if (await db.Users.AnyAsync(u => u.Username == username, ct))
                return Problems.Conflict("Dieser Benutzername ist schon vergeben.");
            if (req.CircleId is { } circleId && !await db.Circles.AnyAsync(c => c.Id == circleId, ct))
                return Problems.BadRequest("Diesen Kreis gibt es nicht (mehr). Bitte neu auswählen.");

            // Selbst gewählter Kreis gilt erst nach Bestätigung durch Lehrkraft oder Admin.
            var user = new User
            {
                Username = username,
                DisplayName = req.DisplayName!.Trim(),
                Role = UserRole.Student,
                CreatedAt = time.GetUtcNow(),
                CircleId = req.CircleId,
                CircleStatus = req.CircleId is null ? CircleStatus.None : CircleStatus.Pending,
            };
            user.PasswordHash = hasher.HashPassword(user, req.Password!);
            db.Users.Add(user);
            Audit.Add(db, time, user.Id, "user.registered", "user", user.Id);
            await db.SaveChangesAsync(ct);
            var (token, expires) = tokens.Issue(user);
            return Results.Created("/api/v1/me", new TokenDto(token, expires, UserDto.From(user)));
        });

        auth.MapGet("/username-available", async (string? username, AppDbContext db, CancellationToken ct) =>
        {
            var normalized = Validation.NormalizeUsername(username);
            if (Validation.UsernameError(normalized) is { } error) return Results.Ok(new { available = false, reason = error });
            var taken = await db.Users.AnyAsync(u => u.Username == normalized, ct);
            return Results.Ok(new { available = !taken, reason = taken ? "Dieser Benutzername ist schon vergeben." : null });
        });

        var me = api.MapGroup("/me").WithTags("Eigenes Konto").RequireAuthorization(Policies.SignedIn);

        me.MapGet("/", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var current = CurrentUser.From(http.User);
            var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == current.Id, ct);
            return Results.Ok(UserDto.From(user));
        });

        me.MapPut("/", async (UpdateProfileRequest req, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            if (Validation.DisplayNameError(req.DisplayName) is { } error) return Problems.BadRequest(error);
            var current = CurrentUser.From(http.User);
            var user = await db.Users.FirstAsync(u => u.Id == current.Id, ct);
            user.DisplayName = req.DisplayName!.Trim();
            await db.SaveChangesAsync(ct);
            return Results.Ok(UserDto.From(user));
        });

        // Eigenen Kreis wählen oder wechseln: wird wieder „ausstehend“, bis Lehrkraft oder Admin bestätigt.
        me.MapPut("/circle", async (ChooseCircleRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var current = CurrentUser.From(http.User);
            var user = await db.Users.FirstAsync(u => u.Id == current.Id, ct);
            if (req.CircleId == user.CircleId) return Results.Ok(UserDto.From(user));
            if (req.CircleId is { } circleId && !await db.Circles.AnyAsync(c => c.Id == circleId, ct))
                return Problems.BadRequest("Diesen Kreis gibt es nicht (mehr). Bitte neu auswählen.");
            user.CircleId = req.CircleId;
            user.CircleStatus = req.CircleId is null ? CircleStatus.None : CircleStatus.Pending;
            Audit.Add(db, time, user.Id, "user.circle-requested", "user", user.Id, req.CircleId?.ToString());
            await db.SaveChangesAsync(ct);
            return Results.Ok(UserDto.From(user));
        });

        me.MapPut("/password", async (ChangePasswordRequest req, HttpContext http, AppDbContext db, IPasswordHasher<User> hasher, TokenService tokens, TimeProvider time, CancellationToken ct) =>
        {
            var current = CurrentUser.From(http.User);
            var user = await db.Users.FirstAsync(u => u.Id == current.Id, ct);
            if (string.IsNullOrEmpty(req.CurrentPassword) || hasher.VerifyHashedPassword(user, user.PasswordHash, req.CurrentPassword) == PasswordVerificationResult.Failed)
                return Problems.BadRequest("Das aktuelle Passwort stimmt nicht.");
            if (Validation.PasswordError(req.NewPassword) is { } error) return Problems.BadRequest(error);
            if (req.NewPassword == req.CurrentPassword) return Problems.BadRequest("Das neue Passwort muss sich vom alten unterscheiden.");
            user.PasswordHash = hasher.HashPassword(user, req.NewPassword!);
            user.MustChangePassword = false;
            user.SecurityStamp = Guid.NewGuid().ToString("N");
            Audit.Add(db, time, user.Id, "user.password-changed", "user", user.Id);
            await db.SaveChangesAsync(ct);
            // Neues Token, weil der SecurityStamp alle bisherigen ungültig macht.
            var (token, expires) = tokens.Issue(user);
            return Results.Ok(new TokenDto(token, expires, UserDto.From(user)));
        });
    }
}

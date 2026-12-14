using System.Security.Cryptography;
using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record CreateUserRequest(string? Username, string? DisplayName, UserRole Role);
public sealed record CreatedUserDto(UserDto User, string TemporaryPassword);
public sealed record UpdateUserRequest(UserRole? Role, bool? Disabled, string? DisplayName);
public sealed record CommunityCodeDto(string? Code);
public sealed record SetCommunityCodeRequest(string? Code);

/// <summary>Kontenverwaltung und Gemeinschaftscode, nur für Admins (README, Abschnitt 4).</summary>
public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this IEndpointRouteBuilder api)
    {
        var admin = api.MapGroup("/admin").WithTags("Verwaltung").RequireAuthorization(Policies.Admin);

        admin.MapGet("/users", async (string? search, UserRole? role, int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
        {
            var (p, size) = Paging.Normalize(page, pageSize);
            var query = db.Users.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLowerInvariant();
                query = query.Where(u => u.Username.Contains(s) || u.DisplayName.ToLower().Contains(s));
            }
            if (role is not null) query = query.Where(u => u.Role == role);
            var total = await query.CountAsync(ct);
            var items = await query.OrderBy(u => u.DisplayName).ThenBy(u => u.Username).Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new PagedResult<UserDto>(items.Select(UserDto.From).ToList(), total, p, size));
        });

        admin.MapPost("/users", async (CreateUserRequest req, HttpContext http, AppDbContext db, IPasswordHasher<User> hasher, TimeProvider time, CancellationToken ct) =>
        {
            var username = Validation.NormalizeUsername(req.Username);
            if (Problems.FirstError(Validation.UsernameError(username), Validation.DisplayNameError(req.DisplayName)) is { } invalid) return invalid;
            if (!Enum.IsDefined(req.Role)) return Problems.BadRequest("Unbekannte Rolle.");
            if (await db.Users.AnyAsync(u => u.Username == username, ct)) return Problems.Conflict("Dieser Benutzername ist schon vergeben.");
            var password = TemporaryPassword();
            var user = new User { Username = username, DisplayName = req.DisplayName!.Trim(), Role = req.Role, MustChangePassword = true, CreatedAt = time.GetUtcNow() };
            user.PasswordHash = hasher.HashPassword(user, password);
            db.Users.Add(user);
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "user.created", "user", user.Id, req.Role.ToString());
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/v1/admin/users/{user.Id}", new CreatedUserDto(UserDto.From(user), password));
        });

        admin.MapPatch("/users/{id:guid}", async (Guid id, UpdateUserRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var current = CurrentUser.From(http.User);
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct);
            if (user is null) return Problems.NotFound("Konto nicht gefunden.");
            if (id == current.Id && ((req.Role is { } r && r != UserRole.Admin) || req.Disabled == true))
                return Problems.BadRequest("Du kannst dir die Admin-Rolle nicht selbst entziehen oder dich selbst sperren.");
            // Erst alles prüfen, dann ändern: eine abgelehnte Anfrage hinterlässt keine halben Änderungen.
            if (req.Role is { } requested && !Enum.IsDefined(requested)) return Problems.BadRequest("Unbekannte Rolle.");
            if (req.DisplayName is not null && Validation.DisplayNameError(req.DisplayName) is { } nameError) return Problems.BadRequest(nameError);
            if (req.Role is { } role && role != user.Role)
            {
                List<CourseMember> teaching = [];
                // Wer keine Lehrkraft mehr ist, verliert die Lehrrolle in Kursen. Kein Kurs darf dadurch ohne Lehrkraft bleiben.
                if (role == UserRole.Student)
                {
                    teaching = await db.CourseMembers.Where(m => m.UserId == id && m.Role == CourseRole.Teacher).ToListAsync(ct);
                    var courseIds = teaching.Select(m => m.CourseId).ToList();
                    var orphaned = await db.CourseMembers
                        .Where(m => courseIds.Contains(m.CourseId) && m.Role == CourseRole.Teacher)
                        .GroupBy(m => m.CourseId)
                        .CountAsync(g => g.Count() == 1, ct);
                    if (orphaned > 0)
                        return Problems.BadRequest($"{orphaned} Kurs(e) hätten dann keine Lehrkraft mehr. Bitte dort zuerst eine andere Lehrkraft eintragen.");
                }
                Audit.Add(db, time, current.Id, "user.role-changed", "user", user.Id, $"{user.Role} → {role}");
                user.Role = role;
                user.SecurityStamp = Guid.NewGuid().ToString("N");
                foreach (var m in teaching) m.Role = CourseRole.Student;
            }
            if (req.Disabled is { } disabled && disabled != user.Disabled)
            {
                user.Disabled = disabled;
                user.SecurityStamp = Guid.NewGuid().ToString("N");
                Audit.Add(db, time, current.Id, disabled ? "user.disabled" : "user.enabled", "user", user.Id);
            }
            if (req.DisplayName is not null) user.DisplayName = req.DisplayName.Trim();
            await db.SaveChangesAsync(ct);
            return Results.Ok(UserDto.From(user));
        });

        admin.MapPost("/users/{id:guid}/reset-password", async (Guid id, HttpContext http, AppDbContext db, IPasswordHasher<User> hasher, TimeProvider time, CancellationToken ct) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct);
            if (user is null) return Problems.NotFound("Konto nicht gefunden.");
            var password = TemporaryPassword();
            user.PasswordHash = hasher.HashPassword(user, password);
            user.MustChangePassword = true;
            user.SecurityStamp = Guid.NewGuid().ToString("N");
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "user.password-reset", "user", user.Id);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new CreatedUserDto(UserDto.From(user), password));
        });

        admin.MapGet("/community-code", async (CommunityCodeService codes, CancellationToken ct) =>
            Results.Ok(new CommunityCodeDto(await codes.GetAsync(ct))));

        admin.MapPut("/community-code", async (SetCommunityCodeRequest req, HttpContext http, CommunityCodeService codes, AppDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (req.Code is not null && !Validation.IsCommunityCode(req.Code)) return Problems.BadRequest("Der Code besteht aus genau vier Ziffern.");
            Audit.Add(db, time, CurrentUser.From(http.User).Id, "community-code.changed", "setting", CommunityCodeService.Key);
            var code = await codes.SetAsync(req.Code, ct);
            return Results.Ok(new CommunityCodeDto(code));
        });
    }

    /// <summary>Zufälliges Startpasswort (12 Zeichen); muss beim ersten Anmelden geändert werden.</summary>
    internal static string TemporaryPassword()
    {
        const string alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
        return string.Create(12, alphabet, (span, a) =>
        {
            for (var i = 0; i < span.Length; i++) span[i] = a[RandomNumberGenerator.GetInt32(a.Length)];
        });
    }
}

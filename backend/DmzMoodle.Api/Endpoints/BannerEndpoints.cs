using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

/// <summary>Color null = automatische Farbe.</summary>
public sealed record BannerColorRequest(string? Color);

/// <summary>
/// Kursbanner (README, Abschnitt 5 „Kursbanner“): Farbe aus fester Palette oder eigenes Bild.
/// Ändern darf, wer Inhalte bearbeiten darf (<see cref="CourseAccess.CanEditContent"/>); Bilder nur über signierte Adressen.
/// </summary>
public static class BannerEndpoints
{
    private const string CourseNotFound = "Kurs nicht gefunden.";

    public static void MapBannerEndpoints(this IEndpointRouteBuilder api)
    {
        var banner = api.MapGroup("/courses/{id:guid}/banner").WithTags("Kurse").RequireAuthorization(Policies.SignedIn);
        banner.MapPut("/", SetColor);
        banner.MapPost("/image", UploadImage)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(Validation.BannerImageMaxBytes + 1024 * 1024));
        banner.MapDelete("/image", DeleteImage);

        // Ohne Anmeldung, aber nur mit gültiger Signatur (Bild-Tags senden keinen Token).
        api.MapGet("/banners/{courseId:guid}", Download).WithTags("Kurse").AllowAnonymous();
    }

    private static async Task<(CourseEndpoints.Access? Access, IResult? Error)> LoadAsync(AppDbContext db, Guid id, HttpContext http, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return (null, Problems.NotFound(CourseNotFound));
        if (!access.CanEditContent) return (access, Problems.Forbidden());
        if (!ETags.Matches(http, access.Course.Version)) return (access, Problems.Conflict());
        return (access, null);
    }

    private static async Task<IResult> Detail(HttpContext http, AppDbContext db, CourseEndpoints.Access access, FileLinks links, CancellationToken ct)
    {
        ETags.Set(http, access.Course.Version);
        return Results.Ok(await CourseEndpoints.DetailAsync(db, access, links, ct));
    }

    private static async Task<IResult> SetColor(Guid id, BannerColorRequest req, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var (access, error) = await LoadAsync(db, id, http, ct);
        if (error is not null) return error;
        if (Validation.BannerColorError(req.Color) is { } colorError) return Problems.BadRequest(colorError);
        access!.Course.BannerColor = req.Color?.ToUpperInvariant();
        CourseEndpoints.Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "course.banner", "course", id, access.Course.BannerColor ?? "automatisch");
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        return await Detail(http, db, access, links, ct);
    }

    private static async Task<IResult> UploadImage(
        Guid id, IFormFile? file, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (access, error) = await LoadAsync(db, id, http, ct);
        if (error is not null) return error;
        if (file is null) return Problems.BadRequest("Bitte ein Bild auswählen.");
        var fileName = Validation.SafeFileName(file.FileName);
        if (Validation.BannerImageError(fileName, file.Length) is { } imageError) return Problems.BadRequest(imageError);

        var key = Guid.NewGuid().ToString("N");
        await using (var stream = file.OpenReadStream())
            await files.SaveAsync(key, stream, ct);
        var course = access!.Course;
        var old = course.BannerImageKey;
        course.BannerImageKey = key;
        // Typ nur aus der Endung der erlaubten Liste, nie aus dem Header des Uploads.
        course.BannerImageType = Validation.BannerImageTypes[Path.GetExtension(fileName)];
        CourseEndpoints.Touch(course, time);
        Audit.Add(db, time, access.User.Id, "course.banner.image", "course", id, $"{fileName} ({file.Length} B)");
        if (!await CourseEndpoints.TrySaveAsync(db, ct))
        {
            await MaterialEndpoints.DeleteFilesAsync(files, [key], logs);
            return Problems.Conflict();
        }
        if (old is not null) await MaterialEndpoints.DeleteFilesAsync(files, [old], logs);
        return await Detail(http, db, access, links, ct);
    }

    private static async Task<IResult> DeleteImage(Guid id, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (access, error) = await LoadAsync(db, id, http, ct);
        if (error is not null) return error;
        var course = access!.Course;
        var old = course.BannerImageKey;
        course.BannerImageKey = null;
        course.BannerImageType = null;
        CourseEndpoints.Touch(course, time);
        Audit.Add(db, time, access.User.Id, "course.banner.image.removed", "course", id, null);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        if (old is not null) await MaterialEndpoints.DeleteFilesAsync(files, [old], logs);
        return await Detail(http, db, access, links, ct);
    }

    private static async Task<IResult> Download(Guid courseId, long? exp, string? sig, HttpContext http, AppDbContext db, FileLinks links, IFileStore files, CancellationToken ct)
    {
        const string gone = "Bild nicht gefunden oder Link abgelaufen.";
        if (exp is null || !links.IsValidBanner(courseId, exp.Value, sig)) return Problems.NotFound(gone);
        var course = await db.Courses.AsNoTracking().Where(c => c.Id == courseId).Select(c => new { c.BannerImageKey, c.BannerImageType }).FirstOrDefaultAsync(ct);
        if (course?.BannerImageKey is null || course.BannerImageType is null) return Problems.NotFound(gone);
        var stream = await files.OpenAsync(course.BannerImageKey, ct);
        if (stream is null) return Problems.NotFound(gone);
        var headers = http.Response.Headers;
        headers.XContentTypeOptions = "nosniff";
        headers.ContentSecurityPolicy = "sandbox; default-src 'none'";
        headers.CacheControl = "private, max-age=3600";
        return Results.File(stream, course.BannerImageType);
    }
}

using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Net.Http.Headers;

namespace DmzMoodle.Api.Endpoints;

/// <summary>Text (Markdown) oder Link anlegen bzw. ändern. Art ist nach dem Anlegen fest.</summary>
public sealed record MaterialRequest(MaterialKind? Kind, string? Title, string? Body, string? Url);
public sealed record MaterialOrderRequest(IReadOnlyList<Guid>? MaterialIds);
public sealed record FileLinkDto(string Url, DateTimeOffset ExpiresAt);

/// <summary>
/// Lernmaterial je Abschnitt (README, Abschnitt 5 „Material“): Markdown-Texte, Links und Dateien.
/// Rechte wie bei Abschnitten über <see cref="CourseAccess"/>; Dateien nur über signierte, kurzlebige Adressen.
/// </summary>
public static class MaterialEndpoints
{
    private const string SectionNotFound = "Abschnitt nicht gefunden.";
    private const string MaterialNotFound = "Material nicht gefunden.";

    public static void MapMaterialEndpoints(this IEndpointRouteBuilder api)
    {
        var materials = api.MapGroup("/courses/{id:guid}/sections/{sectionId:guid}/materials").WithTags("Material").RequireAuthorization(Policies.SignedIn);
        materials.MapPost("/", Create);
        materials.MapPost("/files", Upload)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(Validation.FileMaxBytes + 1024 * 1024));
        materials.MapPut("/order", Reorder);
        materials.MapPut("/{materialId:guid}", Update);
        materials.MapDelete("/{materialId:guid}", Delete);
        materials.MapGet("/{materialId:guid}/link", Link);

        // Ohne Anmeldung, aber nur mit gültiger Signatur: Browser, Bild- und Mediaplayer senden keinen Token.
        api.MapGet("/files/{materialId:guid}", Download).WithTags("Material").AllowAnonymous();
    }

    private static async Task<(CourseEndpoints.Access? Access, Section? Section, IResult? Error)> LoadSectionAsync(
        AppDbContext db, Guid id, Guid sectionId, HttpContext http, bool forEdit, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return (null, null, Problems.NotFound("Kurs nicht gefunden."));
        if (forEdit && !access.CanEditContent) return (access, null, Problems.Forbidden());
        var section = await db.Sections.FirstOrDefaultAsync(s => s.Id == sectionId && s.CourseId == id, ct);
        if (section is null || !CourseAccess.CanSeeSection(access.CanManage, section.Visible)) return (access, null, Problems.NotFound(SectionNotFound));
        return (access, section, null);
    }

    private static async Task<int> NextPositionAsync(AppDbContext db, Guid sectionId, CancellationToken ct) =>
        (await db.Materials.Where(m => m.SectionId == sectionId).Select(m => (int?)m.Position).MaxAsync(ct) ?? -1) + 1;

    private static IResult Created(HttpContext http, Guid id, Guid sectionId, Material m)
    {
        ETags.Set(http, m.Version);
        return Results.Created($"/api/v1/courses/{id}/sections/{sectionId}/materials/{m.Id}", MaterialDto.From(m));
    }

    private static async Task<IResult> Create(Guid id, Guid sectionId, MaterialRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var (access, section, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: true, ct);
        if (error is not null) return error;
        var kind = req.Kind ?? MaterialKind.Text;
        if (kind == MaterialKind.File) return Problems.BadRequest("Dateien bitte über den Datei-Upload hinzufügen.");
        if (!Enum.IsDefined(kind)) return Problems.BadRequest("Unbekannte Materialart.");
        if (Problems.FirstError(Validation.MaterialTitleError(req.Title),
                kind == MaterialKind.Text ? Validation.MaterialBodyError(req.Body) : Validation.UrlError(req.Url)) is { } invalid) return invalid;
        var now = time.GetUtcNow();
        var material = new Material
        {
            SectionId = section!.Id,
            Kind = kind,
            Title = req.Title!.Trim(),
            Body = kind == MaterialKind.Text ? req.Body!.Trim() : null,
            Url = kind == MaterialKind.Link ? req.Url!.Trim() : null,
            Position = await NextPositionAsync(db, sectionId, ct),
            CreatedById = access!.User.Id,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Materials.Add(material);
        CourseEndpoints.Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "material.created", "material", material.Id, kind.ToString());
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        return Created(http, id, sectionId, material);
    }

    private static async Task<IResult> Upload(
        Guid id, Guid sectionId, IFormFile? file, [FromForm] string? title,
        HttpContext http, AppDbContext db, TimeProvider time, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (access, section, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: true, ct);
        if (error is not null) return error;
        if (file is null) return Problems.BadRequest("Bitte eine Datei auswählen.");
        var fileName = Validation.SafeFileName(file.FileName);
        if (Validation.FileError(fileName, file.Length) is { } fileError) return Problems.BadRequest(fileError);
        var displayTitle = string.IsNullOrWhiteSpace(title) ? Path.GetFileNameWithoutExtension(fileName) : title.Trim();
        if (Validation.MaterialTitleError(displayTitle) is { } titleError) return Problems.BadRequest(titleError);

        var key = Guid.NewGuid().ToString("N");
        await using (var stream = file.OpenReadStream())
            await files.SaveAsync(key, stream, ct);
        var now = time.GetUtcNow();
        var material = new Material
        {
            SectionId = section!.Id,
            Kind = MaterialKind.File,
            Title = displayTitle,
            StorageKey = key,
            FileName = fileName,
            // Typ nur aus der Endung der erlaubten Liste, nie aus dem Header des Uploads.
            ContentType = Validation.ContentTypeFor(fileName),
            Size = file.Length,
            Position = await NextPositionAsync(db, sectionId, ct),
            CreatedById = access!.User.Id,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Materials.Add(material);
        CourseEndpoints.Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "material.uploaded", "material", material.Id, $"{fileName} ({file.Length} B)");
        if (!await CourseEndpoints.TrySaveAsync(db, ct))
        {
            await DeleteFilesAsync(files, [key], logs);
            return Problems.Conflict();
        }
        return Created(http, id, sectionId, material);
    }

    private static async Task<IResult> Update(Guid id, Guid sectionId, Guid materialId, MaterialRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var (access, _, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: true, ct);
        if (error is not null) return error;
        var material = await db.Materials.FirstOrDefaultAsync(m => m.Id == materialId && m.SectionId == sectionId, ct);
        if (material is null) return Problems.NotFound(MaterialNotFound);
        if (!ETags.Matches(http, material.Version)) return Problems.Conflict();
        if (req.Kind is { } kind && kind != material.Kind) return Problems.BadRequest("Die Art eines Materials lässt sich nicht ändern.");
        var contentError = material.Kind switch
        {
            MaterialKind.Text => Validation.MaterialBodyError(req.Body),
            MaterialKind.Link => Validation.UrlError(req.Url),
            _ => null,
        };
        if (Problems.FirstError(Validation.MaterialTitleError(req.Title), contentError) is { } invalid) return invalid;
        material.Title = req.Title!.Trim();
        if (material.Kind == MaterialKind.Text) material.Body = req.Body!.Trim();
        if (material.Kind == MaterialKind.Link) material.Url = req.Url!.Trim();
        material.UpdatedAt = time.GetUtcNow();
        material.Version = Guid.NewGuid();
        CourseEndpoints.Touch(access!.Course, time);
        Audit.Add(db, time, access.User.Id, "material.updated", "material", materialId);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        ETags.Set(http, material.Version);
        return Results.Ok(MaterialDto.From(material));
    }

    private static async Task<IResult> Delete(Guid id, Guid sectionId, Guid materialId, HttpContext http, AppDbContext db, TimeProvider time, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (access, _, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: true, ct);
        if (error is not null) return error;
        var material = await db.Materials.FirstOrDefaultAsync(m => m.Id == materialId && m.SectionId == sectionId, ct);
        if (material is null) return Problems.NotFound(MaterialNotFound);
        db.Materials.Remove(material);
        CourseEndpoints.Touch(access!.Course, time);
        Audit.Add(db, time, access.User.Id, "material.deleted", "material", materialId, material.Title);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        if (material.StorageKey is { } key) await DeleteFilesAsync(files, [key], logs);
        return Results.NoContent();
    }

    private static async Task<IResult> Reorder(Guid id, Guid sectionId, MaterialOrderRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var (access, _, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: true, ct);
        if (error is not null) return error;
        var materials = await db.Materials.Where(m => m.SectionId == sectionId).ToListAsync(ct);
        var ids = req.MaterialIds ?? [];
        if (ids.Count != materials.Count || ids.Distinct().Count() != ids.Count || !materials.All(m => ids.Contains(m.Id)))
            return Problems.Conflict("Das Material hat sich inzwischen geändert. Bitte neu laden.");
        for (var i = 0; i < ids.Count; i++)
        {
            var material = materials.First(m => m.Id == ids[i]);
            if (material.Position != i)
            {
                material.Position = i;
                material.Version = Guid.NewGuid();
            }
        }
        CourseEndpoints.Touch(access!.Course, time);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Ok(materials.OrderBy(m => m.Position).Select(MaterialDto.From).ToList());
    }

    private static async Task<IResult> Link(Guid id, Guid sectionId, Guid materialId, HttpContext http, AppDbContext db, FileLinks links, TimeProvider time, CancellationToken ct)
    {
        var (_, _, error) = await LoadSectionAsync(db, id, sectionId, http, forEdit: false, ct);
        if (error is not null) return error;
        var exists = await db.Materials.AnyAsync(m => m.Id == materialId && m.SectionId == sectionId && m.Kind == MaterialKind.File, ct);
        if (!exists) return Problems.NotFound(MaterialNotFound);
        return Results.Ok(new FileLinkDto(links.Create(materialId), time.GetUtcNow().Add(FileLinks.Lifetime)));
    }

    private static readonly string[] InlinePrefixes = ["image/", "audio/", "video/", "application/pdf", "text/plain"];

    private static async Task<IResult> Download(Guid materialId, long? exp, string? sig, HttpContext http, AppDbContext db, FileLinks links, IFileStore files, CancellationToken ct)
    {
        // Ungültige, abgelaufene und unbekannte Adressen sehen gleich aus.
        if (exp is null || !links.IsValid(materialId, exp.Value, sig)) return Problems.NotFound("Datei nicht gefunden oder Link abgelaufen.");
        var material = await db.Materials.AsNoTracking().FirstOrDefaultAsync(m => m.Id == materialId && m.Kind == MaterialKind.File, ct);
        if (material?.StorageKey is null) return Problems.NotFound("Datei nicht gefunden oder Link abgelaufen.");
        return await ServeAsync(http, files, material.StorageKey, material.ContentType ?? "application/octet-stream", material.FileName ?? "datei", ct)
            ?? Problems.NotFound("Datei nicht gefunden oder Link abgelaufen.");
    }

    /// <summary>Datei ausliefern; null, wenn sie im Speicher fehlt. Hochgeladene Inhalte laufen nie als aktive Seite.</summary>
    internal static async Task<IResult?> ServeAsync(HttpContext http, IFileStore files, string storageKey, string contentType, string fileName, CancellationToken ct)
    {
        var stream = await files.OpenAsync(storageKey, ct);
        if (stream is null) return null;
        var inline = InlinePrefixes.Any(p => contentType.StartsWith(p, StringComparison.Ordinal));
        var disposition = new ContentDispositionHeaderValue(inline ? "inline" : "attachment");
        disposition.SetHttpFileName(fileName);
        var headers = http.Response.Headers;
        headers.ContentDisposition = disposition.ToString();
        headers.XContentTypeOptions = "nosniff";
        // Hochgeladene Inhalte dürfen nie als aktive Seite unserer Domain laufen.
        headers.ContentSecurityPolicy = "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'";
        headers.CacheControl = "private, max-age=600";
        return Results.File(stream, contentType, enableRangeProcessing: true);
    }

    /// <summary>Dateien nach erfolgreichem Löschen in der Datenbank entfernen; Fehler nur protokollieren.</summary>
    internal static async Task DeleteFilesAsync(IFileStore files, IEnumerable<string> keys, ILoggerFactory logs)
    {
        foreach (var key in keys)
        {
            try
            {
                await files.DeleteAsync(key, CancellationToken.None);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                logs.CreateLogger("DmzMoodle.Files").LogWarning(e, "Datei {Key} konnte nicht gelöscht werden.", key);
            }
        }
    }
}

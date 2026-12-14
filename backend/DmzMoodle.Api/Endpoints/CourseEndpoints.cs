using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record CourseSummaryDto(
    Guid Id, string Title, string Description, CourseStatus Status, CourseRole? MyRole,
    IReadOnlyList<string> Teachers, int StudentCount, int SectionCount, DateTimeOffset UpdatedAt);

public sealed record CoursePermissionsDto(bool CanManage, bool CanEditContent, bool CanDelete);

public sealed record SectionDto(Guid Id, string Title, string Summary, int Position, bool Visible, string Version)
{
    public static SectionDto From(Section s) => new(s.Id, s.Title, s.Summary, s.Position, s.Visible, ETags.Format(s.Version));
}

public sealed record CourseDetailDto(
    Guid Id, string Title, string Description, CourseStatus Status, CourseRole? MyRole,
    IReadOnlyList<string> Teachers, int StudentCount, string? EnrollmentKey,
    CoursePermissionsDto Permissions, IReadOnlyList<SectionDto> Sections,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, string Version);

public sealed record CourseRequest(string? Title, string? Description);
public sealed record StatusRequest(CourseStatus Status);
public sealed record EnrollRequest(string? Key);
public sealed record EnrollmentKeyDto(string? EnrollmentKey);
public sealed record MemberDto(Guid UserId, string Username, string DisplayName, CourseRole Role, DateTimeOffset JoinedAt);
public sealed record AddMemberRequest(string? Username, CourseRole Role);
public sealed record SectionRequest(string? Title, string? Summary, bool? Visible);
public sealed record SectionOrderRequest(IReadOnlyList<Guid>? SectionIds);

/// <summary>Kurse, Abschnitte und Einschreibung (README, Abschnitt 5). Berechtigungen nur über <see cref="CourseAccess"/>.</summary>
public static class CourseEndpoints
{
    private const string CourseNotFound = "Kurs nicht gefunden.";

    public static void MapCourseEndpoints(this IEndpointRouteBuilder api)
    {
        var courses = api.MapGroup("/courses").WithTags("Kurse").RequireAuthorization(Policies.SignedIn);

        courses.MapGet("/", ListCourses);
        courses.MapPost("/", CreateCourse).RequireAuthorization(Policies.Teacher);
        courses.MapGet("/{id:guid}", GetCourse);
        courses.MapPut("/{id:guid}", UpdateCourse);
        courses.MapPost("/{id:guid}/status", ChangeStatus);
        courses.MapDelete("/{id:guid}", DeleteCourse);

        courses.MapPost("/{id:guid}/enrollment-key", NewEnrollmentKey);
        courses.MapDelete("/{id:guid}/enrollment-key", DisableEnrollmentKey);
        courses.MapGet("/{id:guid}/members", ListMembers);
        courses.MapPost("/{id:guid}/members", AddMember);
        courses.MapDelete("/{id:guid}/members/{userId:guid}", RemoveMember);

        courses.MapPost("/{id:guid}/sections", AddSection);
        courses.MapPut("/{id:guid}/sections/order", ReorderSections);
        courses.MapPut("/{id:guid}/sections/{sectionId:guid}", UpdateSection);
        courses.MapDelete("/{id:guid}/sections/{sectionId:guid}", DeleteSection);

        api.MapPost("/enrollments", Enroll).WithTags("Kurse").RequireAuthorization(Policies.SignedIn).RequireRateLimiting(AuthSetup.AuthRateLimit);
    }

    // ---------- Hilfen ----------

    private sealed record Access(Course Course, CourseRole? Membership, CurrentUser User)
    {
        public bool CanView => CourseAccess.CanView(User.Role, Membership, Course.Status);
        public bool CanManage => CourseAccess.CanManage(User.Role, Membership);
        public bool CanEditContent => CourseAccess.CanEditContent(User.Role, Membership, Course.Status);
        public bool CanDelete => CourseAccess.CanDelete(User.Role, Membership, Course.Status);
    }

    private static async Task<Access?> LoadAsync(AppDbContext db, Guid id, HttpContext http, CancellationToken ct, bool requireView = true)
    {
        var user = CurrentUser.From(http.User);
        var course = await db.Courses.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (course is null) return null;
        var membership = await db.CourseMembers.Where(m => m.CourseId == id && m.UserId == user.Id).Select(m => (CourseRole?)m.Role).FirstOrDefaultAsync(ct);
        var access = new Access(course, membership, user);
        // Wer den Kurs nicht sehen darf, erfährt auch nicht, dass es ihn gibt.
        // Ohne Sichtrecht nur für Mitglieder (eigenes Austreten), nie für Fremde.
        return access.CanView || (!requireView && membership is not null) ? access : null;
    }

    private const string LastTeacher = "Ein Kurs braucht mindestens eine Lehrkraft.";

    private static async Task<bool> IsLastTeacherAsync(AppDbContext db, Guid courseId, CancellationToken ct) =>
        await db.CourseMembers.CountAsync(m => m.CourseId == courseId && m.Role == CourseRole.Teacher, ct) == 1;

    private static void Touch(Course course, TimeProvider time)
    {
        course.UpdatedAt = time.GetUtcNow();
        course.Version = Guid.NewGuid();
    }

    private static async Task<CourseDetailDto> DetailAsync(AppDbContext db, Access access, CancellationToken ct)
    {
        var c = access.Course;
        var teachers = await db.CourseMembers.Where(m => m.CourseId == c.Id && m.Role == CourseRole.Teacher)
            .OrderBy(m => m.User!.DisplayName).Select(m => m.User!.DisplayName).ToListAsync(ct);
        var students = await db.CourseMembers.CountAsync(m => m.CourseId == c.Id && m.Role == CourseRole.Student, ct);
        var sections = await db.Sections.AsNoTracking().Where(s => s.CourseId == c.Id).OrderBy(s => s.Position).ToListAsync(ct);
        var visible = sections.Where(s => CourseAccess.CanSeeSection(access.CanManage, s.Visible)).Select(SectionDto.From).ToList();
        return new CourseDetailDto(
            c.Id, c.Title, c.Description, c.Status, access.Membership, teachers, students,
            access.CanManage ? c.EnrollmentKey : null,
            new CoursePermissionsDto(access.CanManage, access.CanEditContent, access.CanDelete),
            visible, c.CreatedAt, c.UpdatedAt, ETags.Format(c.Version));
    }

    private static IResult DetailResult(HttpContext http, Course course, CourseDetailDto dto)
    {
        ETags.Set(http, course.Version);
        return Results.Ok(dto);
    }

    // ---------- Kurse ----------

    private static async Task<IResult> ListCourses(
        string? search, CourseStatus? status, string? scope, int? page, int? pageSize,
        HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        var (p, size) = Paging.Normalize(page, pageSize);
        var query = db.Courses.AsNoTracking();
        var all = scope == "all" && user.IsAdmin;
        if (!all)
        {
            query = query.Where(c => c.Members.Any(m => m.UserId == user.Id
                && (m.Role == CourseRole.Teacher || c.Status != CourseStatus.Draft)));
        }
        if (status is not null) query = query.Where(c => c.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c => c.Title.ToLower().Contains(s) || c.Description.ToLower().Contains(s));
        }
        var total = await query.CountAsync(ct);
        var rows = await query
            .OrderBy(c => c.Status == CourseStatus.Archived)
            .ThenByDescending(c => c.UpdatedAt)
            .Skip((p - 1) * size).Take(size)
            .Select(c => new
            {
                c.Id,
                c.Title,
                c.Description,
                c.Status,
                c.UpdatedAt,
                MyRole = c.Members.Where(m => m.UserId == user.Id).Select(m => (CourseRole?)m.Role).FirstOrDefault(),
                Teachers = c.Members.Where(m => m.Role == CourseRole.Teacher).OrderBy(m => m.User!.DisplayName).Select(m => m.User!.DisplayName).ToList(),
                Students = c.Members.Count(m => m.Role == CourseRole.Student),
                Sections = c.Sections.Count(s => s.Visible || c.Members.Any(m => m.UserId == user.Id && m.Role == CourseRole.Teacher) || user.Role == UserRole.Admin),
            })
            .ToListAsync(ct);
        var items = rows.Select(r => new CourseSummaryDto(r.Id, r.Title, Shorten(r.Description), r.Status, r.MyRole, r.Teachers, r.Students, r.Sections, r.UpdatedAt)).ToList();
        return Results.Ok(new PagedResult<CourseSummaryDto>(items, total, p, size));
    }

    private static string Shorten(string text) => text.Length <= 280 ? text : string.Concat(text.AsSpan(0, 277), "…");

    private static async Task<IResult> CreateCourse(CourseRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        if (Problems.FirstError(Validation.CourseTitleError(req.Title), Validation.CourseDescriptionError(req.Description)) is { } invalid) return invalid;
        var user = CurrentUser.From(http.User);
        if (!CourseAccess.CanCreateCourse(user.Role)) return Problems.Forbidden();
        var now = time.GetUtcNow();
        var course = new Course
        {
            Title = req.Title!.Trim(),
            Description = req.Description?.Trim() ?? string.Empty,
            CreatedById = user.Id,
            CreatedAt = now,
            UpdatedAt = now,
        };
        course.Members.Add(new CourseMember { UserId = user.Id, Role = CourseRole.Teacher, JoinedAt = now });
        // Ein leerer erster Abschnitt, damit der Kurs sofort strukturiert befüllt werden kann.
        course.Sections.Add(new Section { Title = "Allgemeines", Position = 0 });
        db.Courses.Add(course);
        Audit.Add(db, time, user.Id, "course.created", "course", course.Id);
        await db.SaveChangesAsync(ct);
        var access = new Access(course, CourseRole.Teacher, user);
        ETags.Set(http, course.Version);
        return Results.Created($"/api/v1/courses/{course.Id}", await DetailAsync(db, access, ct));
    }

    private static async Task<IResult> GetCourse(Guid id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        return access is null ? Problems.NotFound(CourseNotFound) : DetailResult(http, access.Course, await DetailAsync(db, access, ct));
    }

    private static async Task<IResult> UpdateCourse(Guid id, CourseRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden(access.CanManage ? "Archivierte Kurse können nicht bearbeitet werden. Stelle den Kurs zuerst wieder her." : "Dafür fehlt dir die Berechtigung.");
        if (!ETags.Matches(http, access.Course.Version)) return Problems.Conflict();
        if (Problems.FirstError(Validation.CourseTitleError(req.Title), Validation.CourseDescriptionError(req.Description)) is { } invalid) return invalid;
        access.Course.Title = req.Title!.Trim();
        access.Course.Description = req.Description?.Trim() ?? string.Empty;
        Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "course.updated", "course", id);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return DetailResult(http, access.Course, await DetailAsync(db, access, ct));
    }

    private static async Task<IResult> ChangeStatus(Guid id, StatusRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanManage) return Problems.Forbidden();
        if (!ETags.Matches(http, access.Course.Version)) return Problems.Conflict();
        if (!Enum.IsDefined(req.Status) || !CourseAccess.IsAllowedTransition(access.Course.Status, req.Status))
            return Problems.BadRequest("Dieser Statuswechsel ist nicht möglich.");
        Audit.Add(db, time, access.User.Id, "course.status", "course", id, $"{access.Course.Status} → {req.Status}");
        access.Course.Status = req.Status;
        Touch(access.Course, time);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        // Rechte werden aus dem neuen Status berechnet (Access liest Course.Status).
        return DetailResult(http, access.Course, await DetailAsync(db, access, ct));
    }

    private static async Task<IResult> DeleteCourse(Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanManage) return Problems.Forbidden();
        if (!access.CanDelete) return Problems.BadRequest("Veröffentlichte Kurse bitte zuerst archivieren. Löschen geht nur bei Entwürfen und archivierten Kursen.");
        if (!ETags.Matches(http, access.Course.Version)) return Problems.Conflict();
        db.Courses.Remove(access.Course);
        Audit.Add(db, time, access.User.Id, "course.deleted", "course", id, access.Course.Title);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.NoContent();
    }

    // ---------- Einschreibung ----------

    private static async Task<IResult> NewEnrollmentKey(Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        string key;
        do key = Validation.NewEnrollmentKey();
        while (await db.Courses.AnyAsync(c => c.EnrollmentKey == key, ct));
        access.Course.EnrollmentKey = key;
        Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "course.enrollment-key", "course", id);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Ok(new EnrollmentKeyDto(key));
    }

    private static async Task<IResult> DisableEnrollmentKey(Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanManage) return Problems.Forbidden();
        access.Course.EnrollmentKey = null;
        Touch(access.Course, time);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Ok(new EnrollmentKeyDto(null));
    }

    private static async Task<IResult> Enroll(EnrollRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        var key = Validation.NormalizeEnrollmentKey(req.Key);
        var course = key.Length == Validation.EnrollmentKeyLength ? await db.Courses.FirstOrDefaultAsync(c => c.EnrollmentKey == key, ct) : null;
        if (course is null || !CourseAccess.CanSelfEnroll(course.Status))
            return Problems.BadRequest("Zu diesem Schlüssel gibt es keinen offenen Kurs. Bitte prüfe die Eingabe.");
        if (!await db.CourseMembers.AnyAsync(m => m.CourseId == course.Id && m.UserId == user.Id, ct))
        {
            db.CourseMembers.Add(new CourseMember { CourseId = course.Id, UserId = user.Id, Role = CourseRole.Student, JoinedAt = time.GetUtcNow() });
            Audit.Add(db, time, user.Id, "course.enrolled", "course", course.Id);
            await db.SaveChangesAsync(ct);
        }
        return Results.Ok(new { courseId = course.Id, title = course.Title });
    }

    private static async Task<IResult> ListMembers(Guid id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        // Schüler sehen die Lehrkräfte, aber keine Mitschüler (Datenschutz, Minderjährige).
        var query = db.CourseMembers.AsNoTracking().Where(m => m.CourseId == id);
        if (!access.CanManage) query = query.Where(m => m.Role == CourseRole.Teacher || m.UserId == access.User.Id);
        var members = await query
            .OrderByDescending(m => m.Role).ThenBy(m => m.User!.DisplayName)
            .Select(m => new MemberDto(m.UserId, m.User!.Username, m.User.DisplayName, m.Role, m.JoinedAt))
            .ToListAsync(ct);
        return Results.Ok(members);
    }

    private static async Task<IResult> AddMember(Guid id, AddMemberRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        if (!Enum.IsDefined(req.Role)) return Problems.BadRequest("Unbekannte Rolle.");
        var username = Validation.NormalizeUsername(req.Username);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Username == username && !u.Disabled, ct);
        if (user is null) return Problems.BadRequest("Kein aktives Konto mit diesem Benutzernamen gefunden.");
        if (req.Role == CourseRole.Teacher && user.Role == UserRole.Student)
            return Problems.BadRequest("Nur Konten mit der Rolle Lehrkraft können einen Kurs leiten.");
        var existing = await db.CourseMembers.FirstOrDefaultAsync(m => m.CourseId == id && m.UserId == user.Id, ct);
        if (existing is null)
        {
            db.CourseMembers.Add(new CourseMember { CourseId = id, UserId = user.Id, Role = req.Role, JoinedAt = time.GetUtcNow() });
        }
        else
        {
            if (existing.Role == CourseRole.Teacher && req.Role == CourseRole.Student && await IsLastTeacherAsync(db, id, ct))
                return Problems.BadRequest(LastTeacher);
            existing.Role = req.Role;
        }
        Audit.Add(db, time, access.User.Id, "course.member-added", "course", id, $"{user.Username} ({req.Role})");
        await db.SaveChangesAsync(ct);
        return Results.Ok(new MemberDto(user.Id, user.Username, user.DisplayName, req.Role, existing?.JoinedAt ?? time.GetUtcNow()));
    }

    private static async Task<IResult> RemoveMember(Guid id, Guid userId, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        // Austreten geht auch, wenn der Kurs inzwischen wieder ein Entwurf ist und darum nicht mehr sichtbar.
        var access = userId == CurrentUser.From(http.User).Id ? await LoadAsync(db, id, http, ct, requireView: false) : await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        var leavingSelf = userId == access.User.Id;
        if (!leavingSelf && !access.CanManage) return Problems.Forbidden();
        var member = await db.CourseMembers.FirstOrDefaultAsync(m => m.CourseId == id && m.UserId == userId, ct);
        if (member is null) return Problems.NotFound("Diese Person ist nicht im Kurs.");
        if (member.Role == CourseRole.Teacher && await IsLastTeacherAsync(db, id, ct)) return Problems.BadRequest(LastTeacher);
        db.CourseMembers.Remove(member);
        Audit.Add(db, time, access.User.Id, leavingSelf ? "course.left" : "course.member-removed", "course", id, userId.ToString());
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    // ---------- Abschnitte ----------

    private static async Task<IResult> AddSection(Guid id, SectionRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        if (Problems.FirstError(Validation.SectionTitleError(req.Title), Validation.SectionSummaryError(req.Summary)) is { } invalid) return invalid;
        var next = await db.Sections.Where(s => s.CourseId == id).Select(s => (int?)s.Position).MaxAsync(ct) ?? -1;
        var section = new Section { CourseId = id, Title = req.Title!.Trim(), Summary = req.Summary?.Trim() ?? string.Empty, Visible = req.Visible ?? true, Position = next + 1 };
        db.Sections.Add(section);
        Touch(access.Course, time);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Created($"/api/v1/courses/{id}/sections/{section.Id}", SectionDto.From(section));
    }

    private static async Task<IResult> UpdateSection(Guid id, Guid sectionId, SectionRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        var section = await db.Sections.FirstOrDefaultAsync(s => s.Id == sectionId && s.CourseId == id, ct);
        if (section is null) return Problems.NotFound("Abschnitt nicht gefunden.");
        if (!ETags.Matches(http, section.Version)) return Problems.Conflict();
        if (req.Title is not null || req.Summary is not null)
        {
            if (Problems.FirstError(Validation.SectionTitleError(req.Title ?? section.Title), Validation.SectionSummaryError(req.Summary)) is { } invalid) return invalid;
            section.Title = (req.Title ?? section.Title).Trim();
            if (req.Summary is not null) section.Summary = req.Summary.Trim();
        }
        if (req.Visible is { } visible) section.Visible = visible;
        section.Version = Guid.NewGuid();
        Touch(access.Course, time);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Ok(SectionDto.From(section));
    }

    private static async Task<IResult> DeleteSection(Guid id, Guid sectionId, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        var section = await db.Sections.FirstOrDefaultAsync(s => s.Id == sectionId && s.CourseId == id, ct);
        if (section is null) return Problems.NotFound("Abschnitt nicht gefunden.");
        db.Sections.Remove(section);
        Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "section.deleted", "section", sectionId, section.Title);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.NoContent();
    }

    private static async Task<IResult> ReorderSections(Guid id, SectionOrderRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound(CourseNotFound);
        if (!access.CanEditContent) return Problems.Forbidden();
        var sections = await db.Sections.Where(s => s.CourseId == id).ToListAsync(ct);
        var ids = req.SectionIds ?? [];
        if (ids.Count != sections.Count || ids.Distinct().Count() != ids.Count || !sections.All(s => ids.Contains(s.Id)))
            return Problems.Conflict("Die Abschnitte haben sich inzwischen geändert. Bitte neu laden.");
        for (var i = 0; i < ids.Count; i++)
        {
            var section = sections.First(s => s.Id == ids[i]);
            if (section.Position != i)
            {
                section.Position = i;
                section.Version = Guid.NewGuid();
            }
        }
        Touch(access.Course, time);
        if (!await TrySaveAsync(db, ct)) return Problems.Conflict();
        return Results.Ok(sections.OrderBy(s => s.Position).Select(SectionDto.From).ToList());
    }

    private static async Task<bool> TrySaveAsync(AppDbContext db, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            return false;
        }
    }
}

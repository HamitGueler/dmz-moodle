using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record NoticeDto(
    Guid Id, string Title, string Body, DateTimeOffset? DueAt, DateTimeOffset? ExpiresAt,
    Guid? CourseId, string? CourseTitle, Guid? CircleId, string? CircleName,
    string CreatedBy, DateTimeOffset CreatedAt, string Version, bool CanEdit, bool Expired);
public sealed record NoticeRequest(string? Title, string? Body, DateTimeOffset? DueAt, DateTimeOffset? ExpiresAt);
public sealed record DeadlineDto(Guid QuizId, string QuizTitle, Guid CourseId, string CourseTitle, DateTimeOffset DueAt, bool Required, bool Submitted, bool Manage);
public sealed record AgendaDto(IReadOnlyList<NoticeDto> Notices, IReadOnlyList<DeadlineDto> Deadlines);

/// <summary>
/// Hinweise und Fristen (README, Abschnitt 5 „Hinweise und Fristen“). Hinweise gehören zu einem Kurs oder
/// einem Kreis, haben optional einen Termin und ein Ablaufdatum und verschwinden danach von selbst. Die
/// Übersicht (/agenda) zeigt aktive Hinweise und anstehende Quizfristen der eigenen Kurse.
/// </summary>
public static class NoticeEndpoints
{
    private const string NoticeNotFound = "Hinweis nicht gefunden.";
    private const int AgendaMax = 30;

    public static void MapNoticeEndpoints(this IEndpointRouteBuilder api)
    {
        var signedIn = api.MapGroup("/").WithTags("Hinweise").RequireAuthorization(Policies.SignedIn);
        signedIn.MapGet("/agenda", Agenda);
        signedIn.MapGet("/courses/{id:guid}/notices", ListForCourse);
        signedIn.MapPost("/courses/{id:guid}/notices", CreateForCourse);
        signedIn.MapGet("/circles/{id:guid}/notices", ListForCircle);
        signedIn.MapPost("/circles/{id:guid}/notices", CreateForCircle);
        signedIn.MapPut("/notices/{noticeId:guid}", Update);
        signedIn.MapDelete("/notices/{noticeId:guid}", Delete);
    }

    // ---------- Übersicht ----------

    private static async Task<IResult> Agenda(HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        var now = time.GetUtcNow();
        var me = await db.Users.AsNoTracking().Where(u => u.Id == user.Id).Select(u => new { u.CircleId, u.CircleStatus }).FirstAsync(ct);
        var circleId = me.CircleStatus == CircleStatus.Confirmed ? me.CircleId : null;

        // Eigene Kurse: eingeschrieben oder über den bestätigten Kreis erreicht.
        var memberships = await db.CourseMembers.AsNoTracking().Where(m => m.UserId == user.Id).ToDictionaryAsync(m => m.CourseId, m => m.Role, ct);
        var circleCourses = circleId is { } cid
            ? await db.CourseCircles.AsNoTracking().Where(cc => cc.CircleId == cid).Select(cc => cc.CourseId).ToListAsync(ct)
            : [];
        var candidateIds = memberships.Keys.Concat(circleCourses).Distinct().ToList();
        var courses = (await db.Courses.AsNoTracking().Where(c => candidateIds.Contains(c.Id)).Select(c => new { c.Id, c.Title, c.Status, c.Audience }).ToListAsync(ct))
            .Where(c =>
            {
                var membership = memberships.TryGetValue(c.Id, out var r) ? r : (CourseRole?)null;
                var reaches = CourseAccess.Reaches(c.Audience, me.CircleStatus, circleCourses.Contains(c.Id));
                return CourseAccess.CanView(user.Role, membership, c.Status, reaches);
            })
            .ToDictionary(c => c.Id);
        var courseIds = courses.Keys.ToList();
        bool Manages(Guid courseId) => CourseAccess.CanManage(user.Role, memberships.TryGetValue(courseId, out var r) ? r : null);

        var notices = await LoadNoticesAsync(db, db.Notices.Where(n => (n.CourseId != null && courseIds.Contains(n.CourseId.Value)) || (circleId != null && n.CircleId == circleId)), ct);
        var active = notices
            .Where(n => NoticeRules.IsActive(n.Notice.ExpiresAt, now))
            .OrderBy(n => n.Notice.DueAt ?? DateTimeOffset.MaxValue).ThenByDescending(n => n.Notice.CreatedAt)
            .Take(AgendaMax)
            .Select(n => ToDto(n, now, n.Notice.CourseId is { } id ? CourseCanPost(user, memberships, id, courses[id].Status) : NoticeRules.CanPostToCircle(user.Role)))
            .ToList();

        // Quizfristen: sichtbare Quizze in sichtbaren Abschnitten veröffentlichter Kurse, Frist in der Zukunft.
        var quizzes = await (
            from q in db.Quizzes.AsNoTracking()
            join s in db.Sections.AsNoTracking() on q.SectionId equals s.Id
            where courseIds.Contains(s.CourseId) && q.DueAt != null
            select new { q.Id, q.Title, q.DueAt, q.Required, q.Visible, SectionVisible = s.Visible, s.CourseId }).ToListAsync(ct);
        var upcoming = quizzes.Where(q => q.DueAt > now).ToList();
        var quizIds = upcoming.Select(q => q.Id).ToList();
        var submitted = await db.QuizSubmissions.AsNoTracking().Where(x => x.UserId == user.Id && quizIds.Contains(x.QuizId)).Select(x => x.QuizId).ToListAsync(ct);
        var deadlines = upcoming
            .Where(q => courses[q.CourseId].Status == CourseStatus.Published && QuizRules.CanSee(Manages(q.CourseId), q.SectionVisible, q.Visible))
            .Where(q => Manages(q.CourseId) || !submitted.Contains(q.Id))
            .OrderBy(q => q.DueAt)
            .Take(AgendaMax)
            .Select(q => new DeadlineDto(q.Id, q.Title, q.CourseId, courses[q.CourseId].Title, q.DueAt!.Value, q.Required, submitted.Contains(q.Id), Manages(q.CourseId)))
            .ToList();
        return Results.Ok(new AgendaDto(active, deadlines));
    }

    private static bool CourseCanPost(CurrentUser user, Dictionary<Guid, CourseRole> memberships, Guid courseId, CourseStatus status) =>
        NoticeRules.CanPostToCourse(user.Role, memberships.TryGetValue(courseId, out var r) ? r : null, status);

    // ---------- Kurs ----------

    private static async Task<IResult> ListForCourse(Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound("Kurs nicht gefunden.");
        var now = time.GetUtcNow();
        var canPost = NoticeRules.CanPostToCourse(access.User.Role, access.Membership, access.Course.Status);
        var notices = await LoadNoticesAsync(db, db.Notices.Where(n => n.CourseId == id), ct);
        // Abgelaufene sieht nur, wer schreiben darf (zum Aufräumen oder Verlängern).
        return Results.Ok(notices.Where(n => canPost || NoticeRules.IsActive(n.Notice.ExpiresAt, now)).OrderBy(n => n.Notice.DueAt ?? DateTimeOffset.MaxValue).ThenByDescending(n => n.Notice.CreatedAt).Select(n => ToDto(n, now, canPost)).ToList());
    }

    private static async Task<IResult> CreateForCourse(Guid id, NoticeRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound("Kurs nicht gefunden.");
        if (!NoticeRules.CanPostToCourse(access.User.Role, access.Membership, access.Course.Status)) return Problems.Forbidden("Hinweise schreibt die Kursleitung.");
        return await CreateAsync(db, time, access.User, req, courseId: id, circleId: null, ct);
    }

    // ---------- Kreis ----------

    private static async Task<IResult> ListForCircle(Guid id, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        if (!await db.Circles.AnyAsync(c => c.Id == id, ct)) return Problems.NotFound("Kreis nicht gefunden.");
        var member = await db.Users.AnyAsync(u => u.Id == user.Id && u.CircleId == id && u.CircleStatus == CircleStatus.Confirmed, ct);
        if (!NoticeRules.CanSeeCircleNotice(user.Role, member)) return Problems.NotFound("Kreis nicht gefunden.");
        var now = time.GetUtcNow();
        var canPost = NoticeRules.CanPostToCircle(user.Role);
        var notices = await LoadNoticesAsync(db, db.Notices.Where(n => n.CircleId == id), ct);
        return Results.Ok(notices.Where(n => canPost || NoticeRules.IsActive(n.Notice.ExpiresAt, now)).OrderBy(n => n.Notice.DueAt ?? DateTimeOffset.MaxValue).ThenByDescending(n => n.Notice.CreatedAt).Select(n => ToDto(n, now, canPost)).ToList());
    }

    private static async Task<IResult> CreateForCircle(Guid id, NoticeRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        if (!NoticeRules.CanPostToCircle(user.Role)) return Problems.Forbidden("Kreis-Hinweise schreiben Lehrkräfte.");
        if (!await db.Circles.AnyAsync(c => c.Id == id, ct)) return Problems.NotFound("Kreis nicht gefunden.");
        return await CreateAsync(db, time, user, req, courseId: null, circleId: id, ct);
    }

    // ---------- Ändern, löschen ----------

    private static async Task<IResult> Update(Guid noticeId, NoticeRequest req, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var (notice, error) = await LoadForEditAsync(db, noticeId, http, ct);
        if (error is not null) return error;
        if (!ETags.Matches(http, notice!.Version)) return Problems.Conflict();
        var now = time.GetUtcNow();
        if (Validate(req, now) is { } invalid) return invalid;
        notice.Title = req.Title!.Trim();
        notice.Body = req.Body?.Trim() ?? string.Empty;
        notice.DueAt = req.DueAt;
        notice.ExpiresAt = req.ExpiresAt;
        notice.UpdatedAt = now;
        notice.Version = Guid.NewGuid();
        Audit.Add(db, time, CurrentUser.From(http.User).Id, "notice.updated", "notice", notice.Id, notice.Title);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        var loaded = await LoadNoticesAsync(db, db.Notices.Where(n => n.Id == noticeId), ct);
        return Results.Ok(ToDto(loaded[0], now, canEdit: true));
    }

    private static async Task<IResult> Delete(Guid noticeId, HttpContext http, AppDbContext db, TimeProvider time, CancellationToken ct)
    {
        var (notice, error) = await LoadForEditAsync(db, noticeId, http, ct);
        if (error is not null) return error;
        db.Notices.Remove(notice!);
        Audit.Add(db, time, CurrentUser.From(http.User).Id, "notice.deleted", "notice", noticeId, notice!.Title);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    // ---------- Hilfen ----------

    private sealed record Loaded(Notice Notice, string? CourseTitle, string? CircleName, string CreatedBy);

    private static Task<List<Loaded>> LoadNoticesAsync(AppDbContext db, IQueryable<Notice> query, CancellationToken ct) =>
        (from n in query.AsNoTracking()
         join u in db.Users.AsNoTracking() on n.CreatedById equals u.Id
         select new Loaded(
             n,
             n.CourseId == null ? null : db.Courses.Where(c => c.Id == n.CourseId).Select(c => c.Title).FirstOrDefault(),
             n.CircleId == null ? null : db.Circles.Where(c => c.Id == n.CircleId).Select(c => c.Name).FirstOrDefault(),
             u.DisplayName)).ToListAsync(ct);

    private static NoticeDto ToDto(Loaded l, DateTimeOffset now, bool canEdit) => new(
        l.Notice.Id, l.Notice.Title, l.Notice.Body, l.Notice.DueAt, l.Notice.ExpiresAt,
        l.Notice.CourseId, l.CourseTitle, l.Notice.CircleId, l.CircleName,
        l.CreatedBy, l.Notice.CreatedAt, ETags.Format(l.Notice.Version), canEdit, !NoticeRules.IsActive(l.Notice.ExpiresAt, now));

    private static IResult? Validate(NoticeRequest req, DateTimeOffset now) =>
        Problems.FirstError(Validation.NoticeTitleError(req.Title), Validation.NoticeBodyError(req.Body), Validation.NoticeDatesError(req.DueAt, req.ExpiresAt, now));

    private static async Task<IResult> CreateAsync(AppDbContext db, TimeProvider time, CurrentUser user, NoticeRequest req, Guid? courseId, Guid? circleId, CancellationToken ct)
    {
        var now = time.GetUtcNow();
        if (Validate(req, now) is { } invalid) return invalid;
        var notice = new Notice
        {
            CourseId = courseId,
            CircleId = circleId,
            Title = req.Title!.Trim(),
            Body = req.Body?.Trim() ?? string.Empty,
            DueAt = req.DueAt,
            ExpiresAt = req.ExpiresAt,
            CreatedById = user.Id,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Notices.Add(notice);
        Audit.Add(db, time, user.Id, "notice.created", "notice", notice.Id, notice.Title);
        await db.SaveChangesAsync(ct);
        var loaded = await LoadNoticesAsync(db, db.Notices.Where(n => n.Id == notice.Id), ct);
        return Results.Created($"/api/v1/notices/{notice.Id}", ToDto(loaded[0], now, canEdit: true));
    }

    /// <summary>Ändern und Löschen: Kurs-Hinweise wie Kursinhalt, Kreis-Hinweise Lehrkräfte und Admins. Fremde erfahren nichts.</summary>
    private static async Task<(Notice? Notice, IResult? Error)> LoadForEditAsync(AppDbContext db, Guid noticeId, HttpContext http, CancellationToken ct)
    {
        var user = CurrentUser.From(http.User);
        var notice = await db.Notices.FirstOrDefaultAsync(n => n.Id == noticeId, ct);
        if (notice is null) return (null, Problems.NotFound(NoticeNotFound));
        if (notice.CourseId is { } courseId)
        {
            var access = await CourseEndpoints.LoadAsync(db, courseId, http, ct);
            if (access is null) return (null, Problems.NotFound(NoticeNotFound));
            if (!NoticeRules.CanPostToCourse(access.User.Role, access.Membership, access.Course.Status)) return (null, Problems.Forbidden("Hinweise ändert die Kursleitung."));
            return (notice, null);
        }
        if (!NoticeRules.CanPostToCircle(user.Role)) return (null, Problems.NotFound(NoticeNotFound));
        return (notice, null);
    }
}

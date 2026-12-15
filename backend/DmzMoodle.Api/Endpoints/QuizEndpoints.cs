using Microsoft.AspNetCore.Mvc;
using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Infrastructure;
using DmzMoodle.Domain;
using Microsoft.EntityFrameworkCore;

namespace DmzMoodle.Api.Endpoints;

public sealed record SubmissionSummaryDto(SubmissionStatus Status, int Score, int MaxScore, DateTimeOffset SubmittedAt, bool? Passed = null, bool ResultHidden = false);

public sealed record QuizSummaryDto(
    Guid Id, string Title, bool Required, DateTimeOffset? DueAt, bool Visible, int QuestionCount, int MaxScore,
    SubmissionSummaryDto? MySubmission, int? SubmissionCount, int? AwaitingReviewCount);

/// <summary>Option; IsCorrect nur für Verwaltende oder nach der eigenen Abgabe, sonst null.</summary>
public sealed record OptionDto(Guid Id, string Text, bool? IsCorrect);
/// <summary>Choices: bei Zuordnung die rechten Seiten, alphabetisch (verrät die Paare nicht).</summary>
public sealed record QuestionDto(
    Guid Id, QuestionKind Kind, string Prompt, int Points, IReadOnlyList<OptionDto> Options, string? SampleAnswer, IReadOnlyList<string> Choices,
    Guid? ImageId, string? ImageUrl);
/// <summary>FileUrl: signierte Adresse der abgegebenen Datei (nur für die Person selbst und Verwaltende).</summary>
public sealed record AnswerDto(Guid QuestionId, IReadOnlyList<Guid> OptionIds, string? Text, int? Points, string? FileName, long? FileSize, string? FileUrl);
public sealed record QuizImageDto(Guid Id, string Url, string FileName);
/// <summary>CircleId/CircleName: der aktuell bestätigte Kreis der Person (zum Gruppieren der Abgaben), sonst null.</summary>
public sealed record SubmissionDto(
    Guid Id, Guid UserId, string DisplayName, string Username, SubmissionStatus Status, int Score, int MaxScore,
    DateTimeOffset SubmittedAt, DateTimeOffset? GradedAt, IReadOnlyList<AnswerDto> Answers, Guid? CircleId, string? CircleName, int Attempt = 1);

public sealed record QuizDetailDto(
    Guid Id, Guid SectionId, string Title, string Description, bool Required, DateTimeOffset? DueAt, bool Visible,
    int MaxScore, IReadOnlyList<QuestionDto> Questions, bool CanManage, bool CanSubmit, bool HasSubmissions,
    SubmissionDto? MySubmission, string Version,
    int? TimeLimitMinutes = null, bool ShuffleQuestions = false, int MaxAttempts = 1, int? PassPercent = null, bool ResultAfterDue = false,
    int AttemptsUsed = 0, DateTimeOffset? StartedAt = null, bool ResultHidden = false, bool SolutionsVisible = false, bool? Passed = null);

public sealed record OptionInput(string? Text, bool Correct);
public sealed record QuestionInput(QuestionKind Kind, string? Prompt, int? Points, IReadOnlyList<OptionInput>? Options, string? SampleAnswer, Guid? ImageId = null);
/// <summary>Questions null = Fragen unverändert lassen (z. B. nur Sichtbarkeit oder Frist ändern).</summary>
public sealed record QuizRequest(
    string? Title, string? Description, bool Required, DateTimeOffset? DueAt, bool Visible, IReadOnlyList<QuestionInput>? Questions,
    int? TimeLimitMinutes = null, bool ShuffleQuestions = false, int? MaxAttempts = null, int? PassPercent = null, bool ResultAfterDue = false);
/// <summary>Text: Freitext/Kurzantwort; Lückentext = JSON-Liste der Lücken; Zuordnung = JSON {optionId: rechts}.</summary>
public sealed record AnswerInput(Guid QuestionId, IReadOnlyList<Guid>? OptionIds, string? Text);
public sealed record SubmitRequest(IReadOnlyList<AnswerInput>? Answers);
public sealed record GradeInput(Guid QuestionId, int Points);
public sealed record GradeRequest(IReadOnlyList<GradeInput>? Grades);

/// <summary>
/// Quizze und Aufgaben je Abschnitt (README, Abschnitt 5 „Quizze“). Lehrkräfte erstellen und bewerten,
/// Teilnehmende geben einmal ab. Automatische Bewertung für Auswahlfragen, Textaufgaben manuell.
/// Rechte über <see cref="CourseAccess"/> und <see cref="QuizRules"/>.
/// </summary>
public static class QuizEndpoints
{
    private const string QuizNotFound = "Quiz nicht gefunden.";

    public static void MapQuizEndpoints(this IEndpointRouteBuilder api)
    {
        var group = api.MapGroup("/courses/{id:guid}").WithTags("Quizze").RequireAuthorization(Policies.SignedIn);
        group.MapPost("/sections/{sectionId:guid}/quizzes", Create);
        group.MapGet("/quizzes/{quizId:guid}", Get);
        group.MapPut("/quizzes/{quizId:guid}", Update);
        group.MapDelete("/quizzes/{quizId:guid}", Delete);
        group.MapPost("/quizzes/{quizId:guid}/start", Start);
        group.MapPost("/quizzes/{quizId:guid}/submissions", Submit)
            .DisableAntiforgery()
            .WithMetadata(new RequestSizeLimitAttribute(Validation.FileMaxBytes * 4 + 1024 * 1024));
        group.MapGet("/quizzes/{quizId:guid}/submissions", ListSubmissions);
        group.MapPut("/quizzes/{quizId:guid}/submissions/{submissionId:guid}/grades", Grade);
        group.MapPost("/quiz-images", UploadImage).DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(Validation.BannerImageMaxBytes + 1024 * 1024));

        // Ohne Anmeldung, aber nur mit gültiger Signatur (Browser und Mediaplayer senden keinen Token).
        api.MapGet("/quiz-images/{imageId:guid}", DownloadImage).WithTags("Quizze").AllowAnonymous();
        api.MapGet("/quiz-files/{answerId:guid}", DownloadAnswerFile).WithTags("Quizze").AllowAnonymous();
    }

    // ---------- Laden ----------

    private sealed record Loaded(CourseEndpoints.Access Access, Section Section, Quiz Quiz);

    private static async Task<(Loaded? Value, IResult? Error)> LoadAsync(AppDbContext db, Guid id, Guid quizId, HttpContext http, CancellationToken ct, bool tracked = false)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return (null, Problems.NotFound("Kurs nicht gefunden."));
        var query = db.Quizzes.Include(q => q.Questions).ThenInclude(q => q.Options).AsSplitQuery();
        var quiz = await (tracked ? query : query.AsNoTracking()).FirstOrDefaultAsync(q => q.Id == quizId, ct);
        var section = quiz is null ? null : await db.Sections.AsNoTracking().FirstOrDefaultAsync(s => s.Id == quiz.SectionId && s.CourseId == id, ct);
        // Unsichtbare Quizze und Abschnitte gibt es für Teilnehmende nicht.
        if (quiz is null || section is null || !QuizRules.CanSee(access.CanManage, section.Visible, quiz.Visible))
            return (null, Problems.NotFound(QuizNotFound));
        return (new Loaded(access, section, quiz), null);
    }

    private static int MaxScore(Quiz quiz) => quiz.Questions.Sum(q => q.Points);

    /// <summary>Kurzfassungen für die Abschnitte der Kursseite (eine Abfrage für alle Abschnitte).</summary>
    internal static async Task<Dictionary<Guid, List<QuizSummaryDto>>> SummariesAsync(AppDbContext db, IReadOnlyCollection<Guid> sectionIds, Guid userId, bool canManage, TimeProvider time, CancellationToken ct)
    {
        var quizzes = await db.Quizzes.AsNoTracking()
            .Where(q => sectionIds.Contains(q.SectionId) && (canManage || q.Visible))
            .OrderBy(q => q.Position)
            .Select(q => new
            {
                q.Id,
                q.SectionId,
                q.Title,
                q.Required,
                q.DueAt,
                q.Visible,
                QuestionCount = q.Questions.Count,
                MaxScore = q.Questions.Sum(x => x.Points),
                q.PassPercent,
                q.ResultAfterDue,
                Mine = q.Submissions.Where(s => s.UserId == userId).OrderByDescending(s => s.Score).ThenByDescending(s => s.Attempt)
                    .Select(s => new SubmissionSummaryDto(s.Status, s.Score, s.MaxScore, s.SubmittedAt, null, false)).FirstOrDefault(),
                Submissions = q.Submissions.Count,
                Awaiting = q.Submissions.Count(s => s.Status == SubmissionStatus.AwaitingReview),
            })
            .ToListAsync(ct);
        var now = time.GetUtcNow();
        return quizzes
            .GroupBy(q => q.SectionId)
            .ToDictionary(g => g.Key, g => g.Select(q => new QuizSummaryDto(
                q.Id, q.Title, q.Required, q.DueAt, q.Visible, q.QuestionCount, q.MaxScore, SummaryFor(q.Mine, q.PassPercent, q.ResultAfterDue, q.DueAt, now, canManage),
                canManage ? q.Submissions : null, canManage ? q.Awaiting : null)).ToList());
    }

    private static SubmissionSummaryDto? SummaryFor(SubmissionSummaryDto? mine, int? passPercent, bool resultAfterDue, DateTimeOffset? dueAt, DateTimeOffset now, bool canManage)
    {
        if (mine is null) return null;
        if (!canManage && QuizRules.IsResultHidden(resultAfterDue, dueAt, now)) return mine with { Score = 0, Status = SubmissionStatus.AwaitingReview, ResultHidden = true };
        return mine with { Passed = mine.Status == SubmissionStatus.Graded ? QuizRules.Passed(passPercent, mine.Score, mine.MaxScore) : null };
    }

    private static async Task<QuizDetailDto> DetailAsync(AppDbContext db, Loaded l, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var quiz = l.Quiz;
        var manage = l.Access.CanManage;
        var userId = l.Access.User.Id;
        var now = time.GetUtcNow();
        var all = await db.QuizSubmissions.AsNoTracking().Include(s => s.Answers).Include(s => s.User).ThenInclude(u => u!.Circle)
            .Where(s => s.QuizId == quiz.Id && s.UserId == userId).ToListAsync(ct);
        var mine = all.OrderByDescending(s => s.Score).ThenByDescending(s => s.Attempt).FirstOrDefault();
        var used = all.Count;
        var attemptsLeft = used < quiz.MaxAttempts;
        var hidden = !manage && mine is not null && QuizRules.IsResultHidden(quiz.ResultAfterDue, quiz.DueAt, now);
        var reveal = QuizRules.AreSolutionsVisible(manage, mine is not null, hidden, attemptsLeft);
        var attempt = Math.Min(used + 1, quiz.MaxAttempts);
        var started = manage || !attemptsLeft ? null : await db.QuizStarts.AsNoTracking().Where(x => x.QuizId == quiz.Id && x.UserId == userId && x.Attempt == used + 1).Select(x => (DateTimeOffset?)x.StartedAt).FirstOrDefaultAsync(ct);
        IEnumerable<QuizQuestion> ordered = quiz.Questions.OrderBy(q => q.Position);
        if (!manage && quiz.ShuffleQuestions) ordered = ordered.OrderBy(q => ShuffleKey(userId, attempt, q.Id));
        var questions = ordered.Select(q => ToQuestionDto(q, reveal, links, !manage && quiz.ShuffleQuestions ? (userId, attempt) : null)).ToList();
        var hasSubmissions = manage && await db.QuizSubmissions.AnyAsync(s => s.QuizId == quiz.Id, ct);
        var canSubmit = QuizRules.CanSubmit(manage, l.Access.Course.Status, quiz.Visible, quiz.DueAt, now, !attemptsLeft);
        SubmissionDto? dto = null;
        if (mine is not null)
        {
            dto = ToDto(mine, links);
            if (hidden) dto = dto with { Score = 0, Status = SubmissionStatus.AwaitingReview, Answers = dto.Answers.Select(a => a with { Points = null }).ToList() };
            else if (!reveal) dto = dto with { Answers = dto.Answers.Select(a => a with { Points = null }).ToList() };
        }
        bool? passed = mine is not null && !hidden && mine.Status == SubmissionStatus.Graded ? QuizRules.Passed(quiz.PassPercent, mine.Score, mine.MaxScore) : null;
        return new QuizDetailDto(quiz.Id, quiz.SectionId, quiz.Title, quiz.Description, quiz.Required, quiz.DueAt, quiz.Visible,
            MaxScore(quiz), questions, manage, canSubmit, hasSubmissions, dto, ETags.Format(quiz.Version),
            quiz.TimeLimitMinutes, quiz.ShuffleQuestions, quiz.MaxAttempts, quiz.PassPercent, quiz.ResultAfterDue,
            used, started, hidden, reveal, passed);
    }

    /// <summary>Feste, aber je Person und Versuch andere Reihenfolge (stabil über Seitenaufrufe, ohne Zustand zu speichern).</summary>
    private static int ShuffleKey(Guid userId, int attempt, Guid itemId) =>
        BitConverter.ToInt32(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes($"{userId:N}|{attempt}|{itemId:N}")), 0);

    /// <summary>
    /// Vor der Abgabe bleiben Lösungen verborgen: Lücken- und Kurzantworten ohne Text, Zuordnung nur die
    /// linke Seite (rechte Seiten getrennt und sortiert), Reihenfolge in zufälliger, aber fester Ordnung.
    /// </summary>
    private static QuestionDto ToQuestionDto(QuizQuestion q, bool reveal, FileLinks links, (Guid UserId, int Attempt)? shuffle = null)
    {
        var ordered = q.Options.OrderBy(o => o.Position).ToList();
        var choices = q.Kind == QuestionKind.Matching
            ? ordered.Select(o => QuestionScoring.SplitPair(o.Text)?.Right ?? string.Empty).Distinct().Order(StringComparer.CurrentCultureIgnoreCase).ToList()
            : [];
        IEnumerable<QuizOption> shown = !reveal && q.Kind == QuestionKind.Ordering ? ordered.OrderBy(o => o.Id)
            : !reveal && shuffle is { } sh && q.Kind is QuestionKind.SingleChoice or QuestionKind.MultipleChoice ? ordered.OrderBy(o => ShuffleKey(sh.UserId, sh.Attempt, o.Id))
            : ordered;
        var options = shown.Select(o => new OptionDto(
            o.Id,
            reveal ? o.Text : q.Kind switch
            {
                QuestionKind.Cloze or QuestionKind.ShortAnswer => string.Empty,
                QuestionKind.Matching => QuestionScoring.SplitPair(o.Text)?.Left ?? o.Text,
                _ => o.Text,
            },
            reveal ? o.IsCorrect : null)).ToList();
        return new QuestionDto(q.Id, q.Kind, q.Prompt, q.Points, options, reveal ? q.SampleAnswer : null, choices, q.ImageId, q.ImageId is { } img ? links.CreateQuizImage(img) : null);
    }

    private static SubmissionDto ToDto(QuizSubmission s, FileLinks links) => new(
        s.Id, s.UserId, s.User?.DisplayName ?? string.Empty, s.User?.Username ?? string.Empty, s.Status, s.Score, s.MaxScore, s.SubmittedAt, s.GradedAt,
        s.Answers.Select(a => new AnswerDto(a.QuestionId, ParseIds(a.SelectedOptionIds), a.Text, a.Points, a.FileName, a.FileSize, a.FileKey is null ? null : links.CreateQuizFile(a.Id))).ToList(),
        s.User?.CircleStatus == CircleStatus.Confirmed ? s.User.CircleId : null,
        s.User?.CircleStatus == CircleStatus.Confirmed ? s.User.Circle?.Name : null, s.Attempt);

    private static List<Guid> ParseIds(string value) =>
        value.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(v => Guid.TryParse(v, out var g) ? g : Guid.Empty).Where(g => g != Guid.Empty).ToList();

    // ---------- Anlegen und ändern ----------

    private static IResult? Validate(QuizRequest req)
    {
        if (Validation.QuizTitleError(req.Title) is { } titleError) return Problems.BadRequest(titleError);
        if ((req.Description?.Length ?? 0) > Validation.QuizDescriptionMax) return Problems.BadRequest($"Die Beschreibung darf höchstens {Validation.QuizDescriptionMax} Zeichen haben.");
        if (Validation.QuizOptionsError(req.TimeLimitMinutes, req.MaxAttempts ?? 1, req.PassPercent, req.ResultAfterDue, req.DueAt) is { } optionsError) return Problems.BadRequest(optionsError);
        if (req.Questions is null) return null;
        if (req.Questions.Count == 0) return Problems.BadRequest("Bitte mindestens eine Frage anlegen.");
        if (req.Questions.Count > Validation.QuestionsMax) return Problems.BadRequest($"Höchstens {Validation.QuestionsMax} Fragen je Quiz.");
        for (var i = 0; i < req.Questions.Count; i++)
        {
            var q = req.Questions[i];
            var options = (q.Options ?? []).Select(o => (o.Text, o.Correct)).ToList();
            if (Validation.QuestionError(i + 1, q.Kind, q.Prompt, q.Points ?? 1, options) is { } error) return Problems.BadRequest(error);
            if ((q.SampleAnswer?.Length ?? 0) > Validation.AnswerTextMax) return Problems.BadRequest($"Frage {i + 1}: Die Musterlösung ist zu lang.");
        }
        return null;
    }

    private static List<QuizQuestion> BuildQuestions(IReadOnlyList<QuestionInput> input) =>
        input.Select((q, i) => new QuizQuestion
        {
            Kind = q.Kind,
            Prompt = q.Prompt!.Trim(),
            Points = q.Points ?? 1,
            Position = i,
            SampleAnswer = QuestionScoring.IsManual(q.Kind) && !string.IsNullOrWhiteSpace(q.SampleAnswer) ? q.SampleAnswer.Trim() : null,
            ImageId = q.ImageId,
            Options = q.Kind == QuestionKind.Text || QuestionScoring.IsFile(q.Kind) ? [] : (q.Options ?? []).Select((o, n) => new QuizOption { Text = o.Text!.Trim(), IsCorrect = o.Correct || q.Kind is QuestionKind.Cloze or QuestionKind.Matching or QuestionKind.Ordering or QuestionKind.ShortAnswer, Position = n }).ToList(),
        }).ToList();

    private static async Task<IResult> Create(Guid id, Guid sectionId, QuizRequest req, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound("Kurs nicht gefunden.");
        if (!access.CanEditContent) return Problems.Forbidden();
        if (!await db.Sections.AnyAsync(s => s.Id == sectionId && s.CourseId == id, ct)) return Problems.NotFound("Abschnitt nicht gefunden.");
        if (req.Questions is null) return Problems.BadRequest("Bitte mindestens eine Frage anlegen.");
        if (Validate(req) is { } invalid) return invalid;
        if (await ImageError(db, id, req.Questions, ct) is { } imageInvalid) return imageInvalid;
        var now = time.GetUtcNow();
        var position = (await db.Quizzes.Where(q => q.SectionId == sectionId).Select(q => (int?)q.Position).MaxAsync(ct) ?? -1) + 1;
        var quiz = new Quiz
        {
            SectionId = sectionId,
            Title = req.Title!.Trim(),
            Description = req.Description?.Trim() ?? string.Empty,
            Required = req.Required,
            DueAt = req.DueAt,
            Visible = req.Visible,
            TimeLimitMinutes = req.TimeLimitMinutes,
            ShuffleQuestions = req.ShuffleQuestions,
            MaxAttempts = req.MaxAttempts ?? 1,
            PassPercent = req.PassPercent,
            ResultAfterDue = req.ResultAfterDue,
            Position = position,
            CreatedById = access.User.Id,
            CreatedAt = now,
            UpdatedAt = now,
            Questions = BuildQuestions(req.Questions),
        };
        db.Quizzes.Add(quiz);
        CourseEndpoints.Touch(access.Course, time);
        Audit.Add(db, time, access.User.Id, "quiz.created", "quiz", quiz.Id, quiz.Title);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        ETags.Set(http, quiz.Version);
        var section = await db.Sections.AsNoTracking().FirstAsync(s => s.Id == sectionId, ct);
        return Results.Created($"/api/v1/courses/{id}/quizzes/{quiz.Id}", await DetailAsync(db, new Loaded(access, section, quiz), time, links, ct));
    }

    private static async Task<IResult> Get(Guid id, Guid quizId, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct);
        if (error is not null) return error;
        ETags.Set(http, l!.Quiz.Version);
        return Results.Ok(await DetailAsync(db, l, time, links, ct));
    }

    private static async Task<IResult> Update(Guid id, Guid quizId, QuizRequest req, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct, tracked: true);
        if (error is not null) return error;
        if (!l!.Access.CanEditContent) return Problems.Forbidden();
        if (!ETags.Matches(http, l.Quiz.Version)) return Problems.Conflict();
        if (Validate(req) is { } invalid) return invalid;
        var quiz = l.Quiz;
        List<Guid> oldImages = [];
        if (req.Questions is not null)
        {
            if (await ImageError(db, id, req.Questions, ct) is { } imageInvalid) return imageInvalid;
            oldImages = quiz.Questions.Where(x => x.ImageId is not null).Select(x => x.ImageId!.Value).ToList();
            // Nach der ersten Abgabe bleiben die Fragen fest, sonst stimmen Bewertungen nicht mehr.
            if (await db.QuizSubmissions.AnyAsync(s => s.QuizId == quizId, ct))
                return Problems.BadRequest("Es gibt schon Abgaben. Fragen lassen sich nicht mehr ändern; Titel, Frist, Pflicht und Sichtbarkeit schon.");
            db.QuizQuestions.RemoveRange(quiz.Questions);
            quiz.Questions = BuildQuestions(req.Questions);
            foreach (var q in quiz.Questions) q.QuizId = quiz.Id;
            db.QuizQuestions.AddRange(quiz.Questions);
        }
        quiz.Title = req.Title!.Trim();
        quiz.Description = req.Description?.Trim() ?? string.Empty;
        quiz.Required = req.Required;
        quiz.DueAt = req.DueAt;
        quiz.Visible = req.Visible;
        // Optionen ändern bewertete Versuche nicht rückwirkend, gelten aber ab sofort für laufende Quizze.
        quiz.TimeLimitMinutes = req.TimeLimitMinutes;
        quiz.ShuffleQuestions = req.ShuffleQuestions;
        quiz.MaxAttempts = req.MaxAttempts ?? 1;
        quiz.PassPercent = req.PassPercent;
        quiz.ResultAfterDue = req.ResultAfterDue;
        quiz.UpdatedAt = time.GetUtcNow();
        quiz.Version = Guid.NewGuid();
        CourseEndpoints.Touch(l.Access.Course, time);
        Audit.Add(db, time, l.Access.User.Id, "quiz.updated", "quiz", quizId, quiz.Title);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        await DropUnusedImagesAsync(db, oldImages, files, logs, ct);
        ETags.Set(http, quiz.Version);
        return Results.Ok(await DetailAsync(db, l, time, links, ct));
    }

    private static async Task<IResult> Delete(Guid id, Guid quizId, HttpContext http, AppDbContext db, TimeProvider time, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct, tracked: true);
        if (error is not null) return error;
        if (!l!.Access.CanEditContent) return Problems.Forbidden();
        var imageIds = l.Quiz.Questions.Where(x => x.ImageId is not null).Select(x => x.ImageId!.Value).ToList();
        var fileKeys = await db.QuizAnswers.Where(a => a.FileKey != null && db.QuizSubmissions.Any(s => s.Id == a.SubmissionId && s.QuizId == quizId)).Select(a => a.FileKey!).ToListAsync(ct);
        // Abgaben zuerst: Antworten verweisen ohne Kaskade auf Fragen.
        await db.QuizAnswers.Where(a => db.QuizSubmissions.Any(s => s.Id == a.SubmissionId && s.QuizId == quizId)).ExecuteDeleteAsync(ct);
        db.Quizzes.Remove(l.Quiz);
        CourseEndpoints.Touch(l.Access.Course, time);
        Audit.Add(db, time, l.Access.User.Id, "quiz.deleted", "quiz", quizId, l.Quiz.Title);
        if (!await CourseEndpoints.TrySaveAsync(db, ct)) return Problems.Conflict();
        await MaterialEndpoints.DeleteFilesAsync(files, fileKeys, logs);
        await DropUnusedImagesAsync(db, imageIds, files, logs, ct);
        return Results.NoContent();
    }

    // ---------- Bilder zu Fragen ----------

    private static async Task<IResult?> ImageError(AppDbContext db, Guid courseId, IReadOnlyList<QuestionInput> questions, CancellationToken ct)
    {
        var ids = questions.Where(q => q.ImageId is not null).Select(q => q.ImageId!.Value).Distinct().ToList();
        if (ids.Count == 0) return null;
        var found = await db.QuizImages.CountAsync(i => ids.Contains(i.Id) && i.CourseId == courseId, ct);
        return found == ids.Count ? null : Problems.BadRequest("Ein Bild gehört nicht zu diesem Kurs. Bitte neu hochladen.");
    }

    /// <summary>Bilder entfernen (Zeile und Datei), die keine Frage mehr verwendet.</summary>
    internal static async Task DropUnusedImagesAsync(AppDbContext db, IEnumerable<Guid> candidates, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var ids = candidates.Distinct().ToList();
        if (ids.Count == 0) return;
        var unused = await db.QuizImages.Where(i => ids.Contains(i.Id) && !db.QuizQuestions.Any(q => q.ImageId == i.Id)).ToListAsync(ct);
        if (unused.Count == 0) return;
        db.QuizImages.RemoveRange(unused);
        await db.SaveChangesAsync(ct);
        await MaterialEndpoints.DeleteFilesAsync(files, unused.Select(i => i.StorageKey), logs);
    }

    private static async Task<IResult> UploadImage(Guid id, IFormFile? file, HttpContext http, AppDbContext db, TimeProvider time, IFileStore files, FileLinks links, CancellationToken ct)
    {
        var access = await CourseEndpoints.LoadAsync(db, id, http, ct);
        if (access is null) return Problems.NotFound("Kurs nicht gefunden.");
        if (!access.CanEditContent) return Problems.Forbidden();
        if (file is null) return Problems.BadRequest("Bitte ein Bild auswählen.");
        var fileName = Validation.SafeFileName(file.FileName);
        if (Validation.BannerImageError(fileName, file.Length) is { } imageError) return Problems.BadRequest(imageError);
        var key = Guid.NewGuid().ToString("N");
        await using (var stream = file.OpenReadStream()) await files.SaveAsync(key, stream, ct);
        var image = new QuizImage
        {
            CourseId = id,
            StorageKey = key,
            FileName = fileName,
            ContentType = Validation.BannerImageTypes[Path.GetExtension(fileName)],
            Size = file.Length,
            CreatedById = access.User.Id,
            CreatedAt = time.GetUtcNow(),
        };
        db.QuizImages.Add(image);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/v1/quiz-images/{image.Id:N}", new QuizImageDto(image.Id, links.CreateQuizImage(image.Id), image.FileName));
    }

    private static async Task<IResult> DownloadImage(Guid imageId, long? exp, string? sig, HttpContext http, AppDbContext db, FileLinks links, IFileStore files, CancellationToken ct)
    {
        const string gone = "Datei nicht gefunden oder Link abgelaufen.";
        if (exp is null || !links.IsValidQuizImage(imageId, exp.Value, sig)) return Problems.NotFound(gone);
        var image = await db.QuizImages.AsNoTracking().FirstOrDefaultAsync(i => i.Id == imageId, ct);
        return image is null ? Problems.NotFound(gone) : await MaterialEndpoints.ServeAsync(http, files, image.StorageKey, image.ContentType, image.FileName, ct) ?? Problems.NotFound(gone);
    }

    private static async Task<IResult> DownloadAnswerFile(Guid answerId, long? exp, string? sig, HttpContext http, AppDbContext db, FileLinks links, IFileStore files, CancellationToken ct)
    {
        const string gone = "Datei nicht gefunden oder Link abgelaufen.";
        if (exp is null || !links.IsValidQuizFile(answerId, exp.Value, sig)) return Problems.NotFound(gone);
        var answer = await db.QuizAnswers.AsNoTracking().FirstOrDefaultAsync(a => a.Id == answerId && a.FileKey != null, ct);
        if (answer is null) return Problems.NotFound(gone);
        return await MaterialEndpoints.ServeAsync(http, files, answer.FileKey!, answer.FileContentType ?? "application/octet-stream", answer.FileName ?? "datei", ct) ?? Problems.NotFound(gone);
    }

    // ---------- Abgeben und bewerten ----------

    /// <summary>Abgabe als JSON (nur Auswahl und Text) oder als multipart/form-data (Feld „answers“ mit der JSON-Liste der Antworten, Dateien „file_&lt;Fragen-ID&gt;“).</summary>
    private static async Task<(SubmitRequest? Request, IFormFileCollection? Files)> ReadSubmitAsync(HttpContext http, CancellationToken ct)
    {
        if (http.Request.HasFormContentType)
        {
            var form = await http.Request.ReadFormAsync(ct);
            var json = form["answers"].ToString();
            var parsed = string.IsNullOrWhiteSpace(json) ? [] : System.Text.Json.JsonSerializer.Deserialize<List<AnswerInput>>(json, JsonOptions(http));
            return (parsed is null ? null : new SubmitRequest(parsed), form.Files);
        }
        return (await http.Request.ReadFromJsonAsync<SubmitRequest>(JsonOptions(http), ct), null);
    }

    private static System.Text.Json.JsonSerializerOptions JsonOptions(HttpContext http) =>
        http.RequestServices.GetRequiredService<Microsoft.Extensions.Options.IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions>>().Value.SerializerOptions;

    private static async Task<IResult> Submit(Guid id, Guid quizId, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, IFileStore files, ILoggerFactory logs, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct);
        if (error is not null) return error;
        SubmitRequest? req;
        IFormFileCollection? uploads;
        try { (req, uploads) = await ReadSubmitAsync(http, ct); }
        catch (Exception e) when (e is System.Text.Json.JsonException or InvalidDataException or BadHttpRequestException) { return Problems.BadRequest("Die Abgabe konnte nicht gelesen werden."); }
        if (req is null) return Problems.BadRequest("Die Abgabe konnte nicht gelesen werden.");
        var quiz = l!.Quiz;
        var user = l.Access.User;
        var now = time.GetUtcNow();
        var used = await db.QuizSubmissions.CountAsync(s => s.QuizId == quizId && s.UserId == user.Id, ct);
        if (l.Access.CanManage) return Problems.BadRequest("Als Kursleitung kannst du das Quiz ansehen, aber nicht abgeben.");
        if (used >= quiz.MaxAttempts) return Problems.Conflict(quiz.MaxAttempts == 1 ? "Du hast dieses Quiz schon abgegeben." : "Du hast alle Versuche aufgebraucht.");
        var attempt = used + 1;
        if (quiz.TimeLimitMinutes is not null)
        {
            var startedAt = await db.QuizStarts.AsNoTracking().Where(x => x.QuizId == quizId && x.UserId == user.Id && x.Attempt == attempt).Select(x => (DateTimeOffset?)x.StartedAt).FirstOrDefaultAsync(ct);
            if (startedAt is null) return Problems.BadRequest("Bitte den Test zuerst starten.");
            if (QuizRules.IsTimeUp(quiz.TimeLimitMinutes, startedAt.Value, now)) return Problems.BadRequest("Die Zeit ist abgelaufen. Diese Abgabe wird nicht mehr angenommen.");
        }
        if (QuizRules.IsOverdue(quiz.DueAt, now)) return Problems.BadRequest("Die Frist ist abgelaufen. Eine Abgabe ist nicht mehr möglich.");
        if (!QuizRules.CanSubmit(false, l.Access.Course.Status, quiz.Visible, quiz.DueAt, now, false)) return Problems.BadRequest("Dieses Quiz nimmt gerade keine Abgaben an.");

        var answers = (req.Answers ?? []).GroupBy(a => a.QuestionId).ToDictionary(g => g.Key, g => g.First());
        if (answers.Keys.Any(k => quiz.Questions.All(q => q.Id != k))) return Problems.BadRequest("Die Fragen haben sich geändert. Bitte das Quiz neu laden.");
        var submission = new QuizSubmission { QuizId = quizId, UserId = user.Id, SubmittedAt = now, MaxScore = MaxScore(quiz), Attempt = attempt };
        var savedKeys = new List<string>();
        try
        {
            foreach (var q in quiz.Questions.OrderBy(q => q.Position))
            {
                answers.TryGetValue(q.Id, out var a);
                var selected = (a?.OptionIds ?? []).Distinct().ToList();
                if (selected.Any(o => q.Options.All(x => x.Id != o))) return Problems.BadRequest("Die Fragen haben sich geändert. Bitte das Quiz neu laden.");
                if (q.Kind is QuestionKind.SingleChoice or QuestionKind.TrueFalse && selected.Count > 1) return Problems.BadRequest($"„{Short(q.Prompt)}“: Bitte nur eine Antwort wählen.");
                var text = q.Kind is QuestionKind.Text or QuestionKind.ShortAnswer or QuestionKind.Cloze or QuestionKind.Matching ? a?.Text?.Trim() : null;
                if ((text?.Length ?? 0) > Validation.AnswerTextMax) return Problems.BadRequest($"„{Short(q.Prompt)}“: Die Antwort darf höchstens {Validation.AnswerTextMax} Zeichen haben.");
                if (q.Kind == QuestionKind.Ordering && selected.Count != 0 && selected.Count != q.Options.Count) return Problems.BadRequest($"„{Short(q.Prompt)}“: Bitte alle Einträge ordnen.");

                var answer = new QuizAnswer { QuestionId = q.Id, SelectedOptionIds = string.Join(',', selected.Select(s => s.ToString("N"))), Text = string.IsNullOrEmpty(text) ? null : text };
                var scoringText = text;
                if (QuestionScoring.IsFile(q.Kind) && uploads?.GetFile("file_" + q.Id.ToString("N")) is { Length: > 0 } file)
                {
                    var fileName = Validation.SafeFileName(file.FileName);
                    var fileError = q.Kind == QuestionKind.Audio ? Validation.AudioAnswerError(fileName, file.Length) : Validation.FileError(fileName, file.Length);
                    if (fileError is not null) return Problems.BadRequest($"„{Short(q.Prompt)}“: {fileError}");
                    var key = Guid.NewGuid().ToString("N");
                    await using (var stream = file.OpenReadStream()) await files.SaveAsync(key, stream, ct);
                    savedKeys.Add(key);
                    answer.FileKey = key;
                    answer.FileName = fileName;
                    answer.FileContentType = q.Kind == QuestionKind.Audio && Path.GetExtension(fileName).Equals(".webm", StringComparison.OrdinalIgnoreCase) ? "audio/webm" : Validation.ContentTypeFor(fileName);
                    answer.FileSize = file.Length;
                    scoringText = fileName;
                }
                var scoring = q.Options.Select(o => new ScoringOption(o.Id, o.Text, o.IsCorrect, o.Position)).ToList();
                answer.Points = QuestionScoring.Score(q.Kind, q.Points, scoring, selected, scoringText);
                submission.Answers.Add(answer);
            }
            Rescore(submission);
            db.QuizSubmissions.Add(submission);
            Audit.Add(db, time, user.Id, "quiz.submitted", "quiz", quizId, $"Versuch {attempt}: {submission.Score}/{submission.MaxScore}");
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Doppelte Abgabe aus zwei Fenstern: eindeutiger Index greift.
                await MaterialEndpoints.DeleteFilesAsync(files, savedKeys, logs);
                return Problems.Conflict("Dieser Versuch wurde schon abgegeben.");
            }
        }
        catch
        {
            await MaterialEndpoints.DeleteFilesAsync(files, savedKeys, logs);
            throw;
        }
        return Results.Ok(await DetailAsync(db, l, time, links, ct));
    }

    /// <summary>
    /// Beginnt einen Versuch (nötig bei Zeitlimit; der Server misst die Zeit). Ist die Zeit eines früheren Starts
    /// abgelaufen, ohne dass abgegeben wurde, verfällt der Versuch mit 0 Punkten und der nächste beginnt.
    /// </summary>
    private static async Task<IResult> Start(Guid id, Guid quizId, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct);
        if (error is not null) return error;
        var quiz = l!.Quiz;
        var user = l.Access.User;
        var now = time.GetUtcNow();
        if (l.Access.CanManage) return Problems.BadRequest("Als Kursleitung kannst du das Quiz ansehen, aber nicht starten.");
        var used = await db.QuizSubmissions.CountAsync(s => s.QuizId == quizId && s.UserId == user.Id, ct);
        if (!QuizRules.CanSubmit(false, l.Access.Course.Status, quiz.Visible, quiz.DueAt, now, used >= quiz.MaxAttempts))
            return Problems.BadRequest("Dieses Quiz nimmt gerade keine Abgaben an.");
        var attempt = used + 1;
        var start = await db.QuizStarts.FirstOrDefaultAsync(x => x.QuizId == quizId && x.UserId == user.Id && x.Attempt == attempt, ct);
        if (start is not null && QuizRules.IsTimeUp(quiz.TimeLimitMinutes, start.StartedAt, now))
        {
            var forfeited = new QuizSubmission { QuizId = quizId, UserId = user.Id, Attempt = attempt, SubmittedAt = start.StartedAt.AddMinutes(quiz.TimeLimitMinutes!.Value), MaxScore = MaxScore(quiz), Status = SubmissionStatus.Graded };
            db.QuizSubmissions.Add(forfeited);
            Audit.Add(db, time, user.Id, "quiz.timeout", "quiz", quizId, $"Versuch {attempt}: Zeit abgelaufen");
            await db.SaveChangesAsync(ct);
            if (attempt >= quiz.MaxAttempts) return Problems.Conflict("Die Zeit ist abgelaufen und es gibt keinen weiteren Versuch.");
            attempt++;
            start = null;
        }
        if (start is null)
        {
            db.QuizStarts.Add(new QuizStart { QuizId = quizId, UserId = user.Id, Attempt = attempt, StartedAt = now });
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException) { /* parallele Anfrage hat den Start schon angelegt */ }
        }
        return Results.Ok(await DetailAsync(db, l, time, links, ct));
    }

    private static string Short(string text) => text.Length <= 40 ? text : string.Concat(text.AsSpan(0, 39), "…");

    private static void Rescore(QuizSubmission s)
    {
        s.Score = s.Answers.Sum(a => a.Points ?? 0);
        s.Status = s.Answers.Any(a => a.Points is null) ? SubmissionStatus.AwaitingReview : SubmissionStatus.Graded;
    }

    private static async Task<IResult> ListSubmissions(Guid id, Guid quizId, HttpContext http, AppDbContext db, FileLinks links, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct);
        if (error is not null) return error;
        if (!l!.Access.CanManage) return Problems.Forbidden();
        var list = await db.QuizSubmissions.AsNoTracking().Include(s => s.Answers).Include(s => s.User).ThenInclude(u => u!.Circle)
            .Where(s => s.QuizId == quizId).OrderBy(s => s.Status).ThenBy(s => s.User!.DisplayName).ToListAsync(ct);
        return Results.Ok(list.Select(s => ToDto(s, links)).ToList());
    }

    private static async Task<IResult> Grade(Guid id, Guid quizId, Guid submissionId, GradeRequest req, HttpContext http, AppDbContext db, TimeProvider time, FileLinks links, CancellationToken ct)
    {
        var (l, error) = await LoadAsync(db, id, quizId, http, ct);
        if (error is not null) return error;
        // Bewerten auch in archivierten Kursen: das ist Nacharbeit, keine Inhaltsänderung.
        if (!l!.Access.CanManage) return Problems.Forbidden();
        var submission = await db.QuizSubmissions.Include(s => s.Answers).Include(s => s.User).ThenInclude(u => u!.Circle).FirstOrDefaultAsync(s => s.Id == submissionId && s.QuizId == quizId, ct);
        if (submission is null) return Problems.NotFound("Abgabe nicht gefunden.");
        foreach (var g in req.Grades ?? [])
        {
            var question = l.Quiz.Questions.FirstOrDefault(q => q.Id == g.QuestionId);
            var answer = submission.Answers.FirstOrDefault(a => a.QuestionId == g.QuestionId);
            if (question is null || answer is null) return Problems.BadRequest("Unbekannte Frage.");
            if (!QuestionScoring.IsManual(question.Kind)) return Problems.BadRequest("Diese Frage wird automatisch bewertet.");
            if (g.Points < 0 || g.Points > question.Points) return Problems.BadRequest($"„{Short(question.Prompt)}“: 0 bis {question.Points} Punkte.");
            answer.Points = g.Points;
        }
        Rescore(submission);
        submission.GradedAt = time.GetUtcNow();
        submission.GradedById = l.Access.User.Id;
        Audit.Add(db, time, l.Access.User.Id, "quiz.graded", "submission", submissionId, $"{submission.Score}/{submission.MaxScore}");
        await db.SaveChangesAsync(ct);
        return Results.Ok(ToDto(submission, links));
    }
}

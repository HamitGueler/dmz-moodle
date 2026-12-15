using System.Net;
using System.Text;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Domain;

namespace DmzMoodle.Tests.Integration;

/// <summary>Quizze: anlegen, abgeben, automatisch und manuell bewerten, Fristen und Rechte.</summary>
public class QuizApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private sealed record Setup(HttpClient Teacher, Guid CourseId, Guid SectionId);

    private async Task<Setup> CourseAsync(bool publish = true)
    {
        var teacher = await factory.LoginAsync("lehrer");
        var created = await teacher.PostAsJsonAsync("/api/v1/courses", new CourseRequest("Quizkurs " + Guid.NewGuid().ToString("N")[..6], null, CourseAudience.Enrolled), Json.Options);
        var course = (await created.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        if (publish) (await teacher.PostAsJsonAsync($"/api/v1/courses/{course.Id}/status", new StatusRequest(CourseStatus.Published), Json.Options)).EnsureSuccessStatusCode();
        return new Setup(teacher, course.Id, course.Sections[0].Id);
    }

    private static QuizRequest Sample(DateTimeOffset? due = null, bool required = true) => new(
        "Wiederholung Kapitel 1", "Kurz prüfen, was hängen geblieben ist.", required, due, true,
        [
            new QuestionInput(QuestionKind.SingleChoice, "Wie viele Pfeiler hat der Islam?", 2, [new("Drei", false), new("Fünf", true), new("Sieben", false)], null),
            new QuestionInput(QuestionKind.MultipleChoice, "Welche sind Gebetszeiten?", 2, [new("Fajr", true), new("Asr", true), new("Mittag-Snack", false)], null),
            new QuestionInput(QuestionKind.TrueFalse, "Die Sira ist die Prophetenbiografie.", 1, [new("Wahr", true), new("Falsch", false)], null),
            new QuestionInput(QuestionKind.Text, "Erkläre Tajwid in einem Satz.", 3, null, "Regeln der Koranrezitation"),
        ]);

    private static async Task<QuizDetailDto> CreateAsync(Setup s, QuizRequest req)
    {
        var res = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes", req, Json.Options);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
    }

    private static string Url(Setup s, Guid quizId) => $"/api/v1/courses/{s.CourseId}/quizzes/{quizId}";

    [Fact]
    public async Task Neue_Fragetypen_verbergen_Loesungen_und_bewerten_automatisch()
    {
        var s = await CourseAsync();
        var quiz = await CreateAsync(s, new QuizRequest("Gemischt", null, false, null, true,
        [
            new QuestionInput(QuestionKind.Cloze, "Das ___ ist das erste, das ___ das letzte Gebet.", 4, [new("Fajr|Subh", false), new("Isha", false)], null),
            new QuestionInput(QuestionKind.Matching, "Ordne zu", 3, [new("Fajr\t2", false), new("Dhuhr\t4", false), new("Maghrib\t3", false)], null),
            new QuestionInput(QuestionKind.Ordering, "Sortiere die Säulen", 2, [new("Schahada", false), new("Salah", false), new("Zakah", false)], null),
            new QuestionInput(QuestionKind.ShortAnswer, "Arabisch für Gebet?", 2, [new("Salah|Salat", false)], "Salah"),
        ]));
        Assert.Equal(11, quiz.MaxScore);
        // Lehrkraft sieht alles.
        Assert.Equal("Fajr|Subh", quiz.Questions[0].Options[0].Text);

        var (student, user) = await factory.RegisterStudentAsync("neu" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, user.Username);
        var view = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!;
        var q = view.Questions;
        // Lösungen bleiben verborgen: keine Lückenlösungen, nur linke Seiten, rechte Seiten getrennt.
        Assert.All(q[0].Options, o => Assert.Equal(string.Empty, o.Text));
        Assert.Equal(["Dhuhr", "Fajr", "Maghrib"], q[1].Options.Select(o => o.Text).Order().ToArray());
        Assert.Equal(["2", "3", "4"], q[1].Choices);
        Assert.All(q[3].Options, o => Assert.Equal(string.Empty, o.Text));
        Assert.Null(q[3].SampleAnswer);

        string Pair(string left, string right) => $"\"{q[1].Options.First(o => o.Text == left).Id}\":\"{right}\"";
        var correctOrder = quiz.Questions[2].Options.Select(o => o.Id).ToList();
        var answers = new List<AnswerInput>
        {
            new(q[0].Id, null, "[\"subh\",\"falsch\"]"),                                        // 1 von 2: 2 von 4
            new(q[1].Id, null, "{" + Pair("Fajr", "2") + "," + Pair("Dhuhr", "4") + "," + Pair("Maghrib", "4") + "}"), // 2 von 3: 2 von 3
            new(q[2].Id, correctOrder, null),                                                  // ganz richtig: 2
            new(q[3].Id, null, "Gebet"),                                                       // kein Treffer: Handbewertung
        };
        var submit = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest(answers), Json.Options);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);
        var done = (await submit.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.Equal(SubmissionStatus.AwaitingReview, done.MySubmission!.Status);
        Assert.Equal(2 + 2 + 2, done.MySubmission.Score);
        // Nach der Abgabe: Lösungen sichtbar.
        Assert.Equal("Fajr|Subh", done.Questions[0].Options[0].Text);
        Assert.Equal("Salah", done.Questions[3].SampleAnswer);

        var sub = Assert.Single((await s.Teacher.GetFromJsonAsync<List<SubmissionDto>>($"{Url(s, quiz.Id)}/submissions", Json.Options))!);
        var grade = await s.Teacher.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[3].Id, 1)]), Json.Options);
        Assert.Equal(HttpStatusCode.OK, grade.StatusCode);
        var graded = (await grade.Content.ReadFromJsonAsync<SubmissionDto>(Json.Options))!;
        Assert.Equal(SubmissionStatus.Graded, graded.Status);
        Assert.Equal(7, graded.Score);
        // Zuordnung wird nicht von Hand bewertet.
        var bad = await s.Teacher.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[1].Id, 1)]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];

    private static async Task<QuizImageDto> UploadImageAsync(Setup s)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(Png), "file", "karte.png" } };
        var res = await s.Teacher.PostAsync($"/api/v1/courses/{s.CourseId}/quiz-images", form);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<QuizImageDto>(Json.Options))!;
    }

    [Fact]
    public async Task Datei_Audio_und_Bildfrage_Abgabe_mit_Dateien_Bewertung_und_Aufraeumen()
    {
        var s = await CourseAsync();
        var image = await UploadImageAsync(s);
        var quiz = await CreateAsync(s, new QuizRequest("Hausaufgabe", null, true, null, true,
        [
            new QuestionInput(QuestionKind.SingleChoice, "Welche Stadt zeigt die Karte?", 1, [new("Mekka", true), new("Medina", false)], null, image.Id),
            new QuestionInput(QuestionKind.FileUpload, "Lade deine Abschrift hoch.", 4, null, "Sauber und vollständig"),
            new QuestionInput(QuestionKind.Audio, "Nimm Sure 1 auf.", 5, null, null),
        ]));
        Assert.Equal(10, quiz.MaxScore);

        var anonymous = factory.CreateClient();
        var shown = await anonymous.GetAsync(quiz.Questions[0].ImageUrl);
        Assert.Equal(HttpStatusCode.OK, shown.StatusCode);
        Assert.Equal("image/png", shown.Content.Headers.ContentType?.MediaType);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(quiz.Questions[0].ImageUrl!.Replace("sig=", "sig=x"))).StatusCode);

        var (student, user) = await factory.RegisterStudentAsync("hausi" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, user.Username);
        var view = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!;
        var q = view.Questions;
        Assert.NotNull(q[0].ImageUrl);
        Assert.Null(q[1].ImageUrl);

        MultipartFormDataContent Form(params (string Field, string Name, byte[] Content)[] files)
        {
            var form = new MultipartFormDataContent();
            var answers = new[]
            {
                new { questionId = q[0].Id, optionIds = new[] { q[0].Options[0].Id }, text = (string?)null },
                new { questionId = q[1].Id, optionIds = Array.Empty<Guid>(), text = (string?)null },
                new { questionId = q[2].Id, optionIds = Array.Empty<Guid>(), text = (string?)null },
            };
            form.Add(new StringContent(System.Text.Json.JsonSerializer.Serialize(answers, Json.Options)), "answers");
            foreach (var f in files) form.Add(new ByteArrayContent(f.Content), f.Field, f.Name);
            return form;
        }
        string Field(Guid id) => "file_" + id.ToString("N");

        // Falscher Dateityp bei Audio, Programme überhaupt nicht: nichts wird gespeichert.
        using (var bad = Form((Field(q[2].Id), "aufnahme.pdf", [1, 2, 3])))
            Assert.Equal(HttpStatusCode.BadRequest, (await student.PostAsync($"{Url(s, quiz.Id)}/submissions", bad)).StatusCode);
        using (var exe = Form((Field(q[1].Id), "virus.exe", [1, 2, 3])))
            Assert.Equal(HttpStatusCode.BadRequest, (await student.PostAsync($"{Url(s, quiz.Id)}/submissions", exe)).StatusCode);
        Assert.Null((await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!.MySubmission);

        using var good = Form((Field(q[1].Id), "abschrift.pdf", Encoding.ASCII.GetBytes("%PDF-1.4 test")), (Field(q[2].Id), "sure1.webm", [9, 8, 7, 6]));
        var submit = await student.PostAsync($"{Url(s, quiz.Id)}/submissions", good);
        Assert.True(submit.StatusCode == HttpStatusCode.OK, await submit.Content.ReadAsStringAsync());
        var done = (await submit.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.Equal(SubmissionStatus.AwaitingReview, done.MySubmission!.Status);
        Assert.Equal(1, done.MySubmission.Score);
        var mine = done.MySubmission.Answers.Single(a => a.QuestionId == q[1].Id);
        Assert.Equal("abschrift.pdf", mine.FileName);
        Assert.Equal(13, mine.FileSize);
        Assert.Equal("Sauber und vollständig", done.Questions[1].SampleAnswer);

        var download = await anonymous.GetAsync(mine.FileUrl);
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("%PDF-1.4 test", await download.Content.ReadAsStringAsync());
        var audio = done.MySubmission.Answers.Single(a => a.QuestionId == q[2].Id);
        Assert.Equal("audio/webm", (await anonymous.GetAsync(audio.FileUrl)).Content.Headers.ContentType?.MediaType);

        // Die Kursleitung sieht die Dateien und bewertet von Hand.
        var sub = Assert.Single((await s.Teacher.GetFromJsonAsync<List<SubmissionDto>>($"{Url(s, quiz.Id)}/submissions", Json.Options))!);
        Assert.NotNull(sub.Answers.Single(a => a.QuestionId == q[1].Id).FileUrl);
        var grade = await s.Teacher.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[1].Id, 4), new(q[2].Id, 3)]), Json.Options);
        Assert.Equal(HttpStatusCode.OK, grade.StatusCode);
        Assert.Equal(8, (await grade.Content.ReadFromJsonAsync<SubmissionDto>(Json.Options))!.Score);

        // Kopie bekommt ein eigenes Bild, ohne Abgaben.
        var copyRes = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/copy", new CopyCourseRequest("Kopie mit Bild", CourseAudience.Enrolled, []), Json.Options);
        var copy = (await copyRes.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        var copiedQuizId = copy.Sections[0].Quizzes.Single().Id;
        var copied = (await s.Teacher.GetFromJsonAsync<QuizDetailDto>($"/api/v1/courses/{copy.Id}/quizzes/{copiedQuizId}", Json.Options))!;
        Assert.NotNull(copied.Questions[0].ImageId);
        Assert.NotEqual(image.Id, copied.Questions[0].ImageId);
        Assert.Equal(HttpStatusCode.OK, (await anonymous.GetAsync(copied.Questions[0].ImageUrl)).StatusCode);

        // Quiz löschen: Bild und Abgabedateien sind weg, die Kopie behält ihr Bild.
        Assert.Equal(HttpStatusCode.NoContent, (await s.Teacher.DeleteAsync(Url(s, quiz.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(quiz.Questions[0].ImageUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync(mine.FileUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await anonymous.GetAsync(copied.Questions[0].ImageUrl)).StatusCode);
    }

    [Fact]
    public async Task Fremdes_oder_unbekanntes_Bild_wird_abgelehnt_und_Bildupload_prueft_Typ()
    {
        var s = await CourseAsync();
        var other = await CourseAsync();
        var foreign = await UploadImageAsync(other);
        var res = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes",
            new QuizRequest("X", null, false, null, true, [new QuestionInput(QuestionKind.Text, "Frage?", 1, null, null, foreign.Id)]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        using var exe = new MultipartFormDataContent { { new ByteArrayContent([1, 2]), "file", "bild.exe" } };
        Assert.Equal(HttpStatusCode.BadRequest, (await s.Teacher.PostAsync($"/api/v1/courses/{s.CourseId}/quiz-images", exe)).StatusCode);
        var (student, user) = await factory.RegisterStudentAsync("img" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, user.Username);
        using var png = new MultipartFormDataContent { { new ByteArrayContent(Png), "file", "karte.png" } };
        Assert.Equal(HttpStatusCode.Forbidden, (await student.PostAsync($"/api/v1/courses/{s.CourseId}/quiz-images", png)).StatusCode);
    }

    [Fact]
    public async Task Reihenfolge_muss_vollstaendig_sein_und_ungueltige_Lueckenzahl_wird_abgelehnt()
    {
        var s = await CourseAsync();
        var invalid = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes",
            new QuizRequest("X", null, false, null, true, [new QuestionInput(QuestionKind.Cloze, "Zwei ___ und ___", 1, [new("a", false)], null)]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var quiz = await CreateAsync(s, new QuizRequest("Y", null, false, null, true,
            [new QuestionInput(QuestionKind.Ordering, "Sortiere", 1, [new("1", false), new("2", false), new("3", false)], null)]));
        var (student, user) = await factory.RegisterStudentAsync("ord" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, user.Username);
        var view = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!;
        var partial = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions",
            new SubmitRequest([new(view.Questions[0].Id, [view.Questions[0].Options[0].Id], null)]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, partial.StatusCode);
    }

    [Fact]
    public async Task Schueler_sieht_keine_Loesungen_gibt_ab_und_Lehrkraft_bewertet_Textaufgabe()
    {
        var s = await CourseAsync();
        var quiz = await CreateAsync(s, Sample());
        Assert.Equal(8, quiz.MaxScore);

        var (student, studentUser) = await factory.RegisterStudentAsync("quiz" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        var view = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!;
        Assert.True(view.CanSubmit);
        Assert.All(view.Questions.SelectMany(q => q.Options), o => Assert.Null(o.IsCorrect));
        Assert.All(view.Questions, q => Assert.Null(q.SampleAnswer));

        // Kurs zeigt das Quiz im Abschnitt, noch ohne Abgabe.
        var course = (await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{s.CourseId}", Json.Options))!;
        var summary = Assert.Single(course.Sections[0].Quizzes);
        Assert.Null(summary.MySubmission);
        Assert.Null(summary.SubmissionCount);

        var q = view.Questions;
        var answers = new List<AnswerInput>
        {
            new(q[0].Id, [q[0].Options[1].Id], null),                          // richtig: 2
            new(q[1].Id, [q[1].Options[0].Id], null),                          // unvollständig: 0
            new(q[2].Id, [q[2].Options[0].Id], null),                          // richtig: 1
            new(q[3].Id, null, "Tajwid sind die Regeln für schönes Rezitieren."),
        };
        var submit = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest(answers), Json.Options);
        Assert.Equal(HttpStatusCode.OK, submit.StatusCode);
        var done = (await submit.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.NotNull(done.MySubmission);
        Assert.Equal(SubmissionStatus.AwaitingReview, done.MySubmission!.Status);
        Assert.Equal(3, done.MySubmission.Score);
        Assert.False(done.CanSubmit);
        // Nach der Abgabe sieht man die Lösungen.
        Assert.True(done.Questions[0].Options[1].IsCorrect);

        // Zweite Abgabe: 409.
        var again = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest(answers), Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);

        var list = (await s.Teacher.GetFromJsonAsync<List<SubmissionDto>>($"{Url(s, quiz.Id)}/submissions", Json.Options))!;
        var sub = Assert.Single(list);
        var grade = await s.Teacher.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[3].Id, 2)]), Json.Options);
        Assert.Equal(HttpStatusCode.OK, grade.StatusCode);
        var graded = (await grade.Content.ReadFromJsonAsync<SubmissionDto>(Json.Options))!;
        Assert.Equal(SubmissionStatus.Graded, graded.Status);
        Assert.Equal(5, graded.Score);

        // Zu viele Punkte und Bewertung durch Schüler: abgelehnt.
        Assert.Equal(HttpStatusCode.BadRequest, (await s.Teacher.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[3].Id, 9)]), Json.Options)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.PutAsJsonAsync($"{Url(s, quiz.Id)}/submissions/{sub.Id}/grades", new GradeRequest([new(q[3].Id, 3)]), Json.Options)).StatusCode);

        course = (await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{s.CourseId}", Json.Options))!;
        Assert.Equal(SubmissionStatus.Graded, course.Sections[0].Quizzes[0].MySubmission!.Status);
    }

    [Fact]
    public async Task Abgelaufene_Frist_versteckte_Quizze_und_Lehrkraft_geben_nicht_ab()
    {
        var s = await CourseAsync();
        var overdue = await CreateAsync(s, Sample(DateTimeOffset.UtcNow.AddHours(-1)));
        var (student, studentUser) = await factory.RegisterStudentAsync("frist" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        var view = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, overdue.Id), Json.Options))!;
        Assert.False(view.CanSubmit);
        var late = await student.PostAsJsonAsync($"{Url(s, overdue.Id)}/submissions", new SubmitRequest([]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, late.StatusCode);

        var teacherSubmit = await s.Teacher.PostAsJsonAsync($"{Url(s, overdue.Id)}/submissions", new SubmitRequest([]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, teacherSubmit.StatusCode);

        var hidden = await CreateAsync(s, Sample() with { Visible = false });
        Assert.Equal(HttpStatusCode.NotFound, (await student.GetAsync(Url(s, hidden.Id))).StatusCode);
        var course = (await student.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{s.CourseId}", Json.Options))!;
        Assert.DoesNotContain(course.Sections[0].Quizzes, x => x.Id == hidden.Id);
    }

    [Fact]
    public async Task Ungueltige_Fragen_und_Schueler_als_Autoren_werden_abgelehnt()
    {
        var s = await CourseAsync();
        var noCorrect = new QuizRequest("Test", null, false, null, true,
            [new QuestionInput(QuestionKind.SingleChoice, "Frage?", 1, [new("A", false), new("B", false)], null)]);
        var res = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes", noCorrect, Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("Frage 1", await res.Content.ReadAsStringAsync());

        var student = await factory.LoginAsync("schueler");
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, "schueler");
        var denied = await student.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes", Sample(), Json.Options);
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Fact]
    public async Task Nach_Abgaben_bleiben_Fragen_fest_Frist_aendern_geht_und_Loeschen_raeumt_auf()
    {
        var s = await CourseAsync();
        var quiz = await CreateAsync(s, Sample());
        var (student, studentUser) = await factory.RegisterStudentAsync("fest" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        (await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest([]), Json.Options)).EnsureSuccessStatusCode();

        HttpRequestMessage Put(QuizRequest body, string version)
        {
            var r = new HttpRequestMessage(HttpMethod.Put, Url(s, quiz.Id)) { Content = JsonContent.Create(body, options: Json.Options) };
            r.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(version));
            return r;
        }
        var current = (await s.Teacher.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!;
        Assert.True(current.HasSubmissions);
        Assert.Equal(HttpStatusCode.BadRequest, (await s.Teacher.SendAsync(Put(Sample(), current.Version))).StatusCode);
        var due = DateTimeOffset.UtcNow.AddDays(7);
        var ok = await s.Teacher.SendAsync(Put(Sample(due, required: false) with { Questions = null }, current.Version));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        // Alte Version: 409.
        Assert.Equal(HttpStatusCode.Conflict, (await s.Teacher.SendAsync(Put(Sample() with { Questions = null }, current.Version))).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await s.Teacher.DeleteAsync(Url(s, quiz.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await s.Teacher.GetAsync(Url(s, quiz.Id))).StatusCode);
    }

    [Fact]
    public async Task Kurs_kopieren_uebernimmt_Quizze_ohne_Abgaben_und_Kurs_loeschen_geht_mit_Abgaben()
    {
        var s = await CourseAsync();
        var quiz = await CreateAsync(s, Sample());
        var (student, studentUser) = await factory.RegisterStudentAsync("kopie" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        (await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest([]), Json.Options)).EnsureSuccessStatusCode();

        var copy = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/copy", new CopyCourseRequest(null), Json.Options);
        var copied = (await copy.Content.ReadFromJsonAsync<CourseDetailDto>(Json.Options))!;
        var copiedQuiz = Assert.Single(copied.Sections[0].Quizzes);
        Assert.Equal(0, copiedQuiz.SubmissionCount);
        Assert.Equal(4, copiedQuiz.QuestionCount);

        (await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/status", new StatusRequest(CourseStatus.Archived), Json.Options)).EnsureSuccessStatusCode();
        var detail = (await s.Teacher.GetFromJsonAsync<CourseDetailDto>($"/api/v1/courses/{s.CourseId}", Json.Options))!;
        var delete = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/courses/{s.CourseId}");
        delete.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(detail.Version));
        Assert.Equal(HttpStatusCode.NoContent, (await s.Teacher.SendAsync(delete)).StatusCode);
    }

    [Fact]
    public async Task Abgaben_nennen_den_bestaetigten_Kreis_zum_Gruppieren()
    {
        var s = await CourseAsync();
        var quiz = await CreateAsync(s, Sample());
        var admin = await factory.LoginAsync("admin");
        var circleRes = await admin.PostAsJsonAsync("/api/v1/circles", new CircleRequest("Abgabekreis " + Guid.NewGuid().ToString("N")[..6], null));
        var circle = (await circleRes.Content.ReadFromJsonAsync<CircleDto>(Json.Options))!;

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var (inCircle, inCircleUser) = await factory.RegisterStudentAsync("kreisabgabe" + suffix);
        var (noCircle, noCircleUser) = await factory.RegisterStudentAsync("ohnekreis" + suffix);
        (await s.Teacher.PostAsJsonAsync($"/api/v1/circles/{circle.Id}/members", new AssignCircleRequest(inCircleUser.Username), Json.Options)).EnsureSuccessStatusCode();
        foreach (var (client, user) in new[] { (inCircle, inCircleUser), (noCircle, noCircleUser) })
        {
            await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, user.Username);
            var q = quiz.Questions;
            var answers = new List<AnswerInput> { new(q[0].Id, [q[0].Options[1].Id], null) };
            (await client.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest(answers), Json.Options)).EnsureSuccessStatusCode();
        }

        var list = (await s.Teacher.GetFromJsonAsync<List<SubmissionDto>>($"{Url(s, quiz.Id)}/submissions", Json.Options))!;
        var withCircle = Assert.Single(list, x => x.UserId == inCircleUser.Id);
        Assert.Equal(circle.Id, withCircle.CircleId);
        Assert.Equal(circle.Name, withCircle.CircleName);
        var without = Assert.Single(list, x => x.UserId == noCircleUser.Id);
        Assert.Null(without.CircleId);
        Assert.Null(without.CircleName);
    }

    [Fact]
    public async Task Versuche_Bestehensgrenze_Zeitlimit_und_verzoegertes_Ergebnis()
    {
        var s = await CourseAsync();
        var req = Sample() with { Questions = [new QuestionInput(QuestionKind.TrueFalse, "Die Sira ist die Prophetenbiografie.", 2, [new("Wahr", true), new("Falsch", false)], null)], MaxAttempts = 2, PassPercent = 50 };
        var quiz = await CreateAsync(s, req);
        Assert.Equal(2, quiz.MaxAttempts);
        var (student, studentUser) = await factory.RegisterStudentAsync("versuch" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        var q = (await student.GetFromJsonAsync<QuizDetailDto>(Url(s, quiz.Id), Json.Options))!.Questions[0];

        var wrong = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest([new(q.Id, [q.Options[1].Id], null)]), Json.Options);
        var first = (await wrong.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.True(first.CanSubmit);
        Assert.Equal(1, first.AttemptsUsed);
        Assert.False(first.SolutionsVisible);
        Assert.Equal(false, first.Passed);
        Assert.All(first.Questions.SelectMany(x => x.Options), o => Assert.Null(o.IsCorrect));

        var right = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest([new(q.Id, [q.Options[0].Id], null)]), Json.Options);
        var second = (await right.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.False(second.CanSubmit);
        Assert.True(second.SolutionsVisible);
        Assert.Equal(2, second.MySubmission!.Score);
        Assert.Equal(2, second.MySubmission.Attempt);
        Assert.Equal(true, second.Passed);

        var third = await student.PostAsJsonAsync($"{Url(s, quiz.Id)}/submissions", new SubmitRequest([]), Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, third.StatusCode);
        var list = (await s.Teacher.GetFromJsonAsync<List<SubmissionDto>>($"{Url(s, quiz.Id)}/submissions", Json.Options))!;
        Assert.Equal([1, 2], list.Select(x => x.Attempt).Order());
    }

    [Fact]
    public async Task Zeitlimit_verlangt_Start_Ergebnis_nach_Frist_bleibt_verborgen_und_Optionen_werden_geprueft()
    {
        var s = await CourseAsync();
        var timed = await CreateAsync(s, Sample() with { TimeLimitMinutes = 30 });
        var (student, studentUser) = await factory.RegisterStudentAsync("zeit" + Guid.NewGuid().ToString("N")[..6]);
        await ApiFactory.EnrollAsync(s.Teacher, s.CourseId, studentUser.Username);
        var early = await student.PostAsJsonAsync($"{Url(s, timed.Id)}/submissions", new SubmitRequest([]), Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, early.StatusCode);
        var started = (await (await student.PostAsync($"{Url(s, timed.Id)}/start", null)).Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.NotNull(started.StartedAt);
        var again = (await (await student.PostAsync($"{Url(s, timed.Id)}/start", null)).Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.Equal(started.StartedAt, again.StartedAt);
        (await student.PostAsJsonAsync($"{Url(s, timed.Id)}/submissions", new SubmitRequest([]), Json.Options)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await s.Teacher.PostAsync($"{Url(s, timed.Id)}/start", null)).StatusCode);

        var later = await CreateAsync(s, Sample(DateTimeOffset.UtcNow.AddDays(2)) with { ResultAfterDue = true, PassPercent = 50 });
        var done = await student.PostAsJsonAsync($"{Url(s, later.Id)}/submissions", new SubmitRequest([]), Json.Options);
        var hidden = (await done.Content.ReadFromJsonAsync<QuizDetailDto>(Json.Options))!;
        Assert.True(hidden.ResultHidden);
        Assert.False(hidden.SolutionsVisible);
        Assert.Null(hidden.Passed);
        Assert.Equal(0, hidden.MySubmission!.Score);

        var bad = await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes", Sample() with { ResultAfterDue = true }, Json.Options);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        foreach (var invalid in new[] { Sample() with { TimeLimitMinutes = 0 }, Sample() with { MaxAttempts = 9 }, Sample() with { PassPercent = 101 } })
            Assert.Equal(HttpStatusCode.BadRequest, (await s.Teacher.PostAsJsonAsync($"/api/v1/courses/{s.CourseId}/sections/{s.SectionId}/quizzes", invalid, Json.Options)).StatusCode);
    }
}

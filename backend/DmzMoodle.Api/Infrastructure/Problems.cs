namespace DmzMoodle.Api.Infrastructure;

/// <summary>Einheitliche Fehlerantworten (RFC 9457 ProblemDetails) mit deutschem Text in „detail“.</summary>
public static class Problems
{
    public static IResult BadRequest(string detail) => Results.Problem(detail: detail, statusCode: StatusCodes.Status400BadRequest, title: "Ungültige Eingabe");
    public static IResult NotFound(string detail = "Nicht gefunden.") => Results.Problem(detail: detail, statusCode: StatusCodes.Status404NotFound, title: "Nicht gefunden");
    public static IResult Forbidden(string detail = "Dafür fehlt dir die Berechtigung.") => Results.Problem(detail: detail, statusCode: StatusCodes.Status403Forbidden, title: "Keine Berechtigung");
    public static IResult Conflict(string detail = "Der Eintrag wurde inzwischen geändert. Bitte neu laden.") => Results.Problem(detail: detail, statusCode: StatusCodes.Status409Conflict, title: "Konflikt");
    public static IResult Unauthorized(string detail) => Results.Problem(detail: detail, statusCode: StatusCodes.Status401Unauthorized, title: "Nicht angemeldet");

    /// <summary>Erster Fehler aus einer Liste optionaler Fehlertexte, sonst null.</summary>
    public static IResult? FirstError(params string?[] errors) => errors.FirstOrDefault(e => e is not null) is { } e ? BadRequest(e) : null;
}

/// <summary>ETag/If-Match für optimistische Sperren: veraltete Änderungen werden mit 409 abgelehnt.</summary>
public static class ETags
{
    public static string Format(Guid version) => $"\"{version:N}\"";

    public static void Set(HttpContext http, Guid version) => http.Response.Headers.ETag = Format(version);

    /// <summary>true, wenn kein If-Match mitkam (dann gilt der letzte Stand) oder er zur aktuellen Version passt.</summary>
    public static bool Matches(HttpContext http, Guid version)
    {
        var header = http.Request.Headers.IfMatch.ToString();
        return string.IsNullOrEmpty(header) || header == "*" || header.Split(',').Any(v => v.Trim() == Format(version));
    }
}

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public static class Paging
{
    public const int MaxPageSize = 100;

    public static (int Page, int Size) Normalize(int? page, int? pageSize) =>
        (Math.Max(1, page ?? 1), Math.Clamp(pageSize ?? 20, 1, MaxPageSize));
}

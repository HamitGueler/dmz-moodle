using System.Security.Claims;
using DmzMoodle.Domain;

namespace DmzMoodle.Api.Auth;

public static class DmzClaims
{
    public const string Subject = "sub";
    public const string Name = "name";
    public const string Role = "role";
    public const string Stamp = "stamp";
    public const string MustChangePassword = "pwd_change";
}

public static class Policies
{
    public const string SignedIn = "signed-in";
    public const string Teacher = "teacher";
    public const string Admin = "admin";
}

/// <summary>Angemeldeter Nutzer, ausschließlich aus dem geprüften Token gelesen.</summary>
public readonly record struct CurrentUser(Guid Id, UserRole Role)
{
    public bool IsAdmin => Role == UserRole.Admin;

    public static CurrentUser From(ClaimsPrincipal principal)
    {
        var id = Guid.Parse(principal.FindFirstValue(DmzClaims.Subject) ?? throw new InvalidOperationException("sub fehlt"));
        var role = Enum.Parse<UserRole>(principal.FindFirstValue(DmzClaims.Role) ?? nameof(UserRole.Student));
        return new CurrentUser(id, role);
    }
}

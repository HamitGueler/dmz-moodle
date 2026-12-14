using System.Security.Claims;
using System.Text;
using DmzMoodle.Api.Data;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DmzMoodle.Api.Auth;

public sealed class SigningKey(SymmetricSecurityKey key)
{
    public SymmetricSecurityKey Key { get; } = key;

    public static SigningKey FromOptions(AuthOptions options, bool isDevelopment)
    {
        if (string.IsNullOrEmpty(options.SigningKey))
        {
            if (!isDevelopment) throw new InvalidOperationException("Auth:SigningKey ist außerhalb von Development Pflicht.");
            return new SigningKey(new SymmetricSecurityKey(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)));
        }
        var bytes = Encoding.UTF8.GetBytes(options.SigningKey);
        if (bytes.Length < 32) throw new InvalidOperationException("Auth:SigningKey braucht mindestens 32 Byte.");
        return new SigningKey(new SymmetricSecurityKey(bytes));
    }
}

/// <summary>Stellt kurzlebige, selbst signierte Tokens aus (HMAC-SHA256).</summary>
public sealed class TokenService(SigningKey key, IOptions<AuthOptions> options, TimeProvider time)
{
    public const string Issuer = "dmz-moodle";
    public const string Audience = "dmz-moodle-app";

    public (string Token, DateTimeOffset ExpiresAt) Issue(User user)
    {
        var now = time.GetUtcNow();
        var expires = now + options.Value.TokenLifetime;
        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = Issuer,
            Audience = Audience,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = new SigningCredentials(key.Key, SecurityAlgorithms.HmacSha256),
            Subject = new ClaimsIdentity(
            [
                new Claim(DmzClaims.Subject, user.Id.ToString()),
                new Claim(DmzClaims.Name, user.DisplayName),
                new Claim(DmzClaims.Role, user.Role.ToString()),
                new Claim(DmzClaims.Stamp, user.SecurityStamp),
                new Claim(DmzClaims.MustChangePassword, user.MustChangePassword ? "1" : "0"),
            ]),
        };
        return (new JsonWebTokenHandler().CreateToken(descriptor), expires);
    }
}

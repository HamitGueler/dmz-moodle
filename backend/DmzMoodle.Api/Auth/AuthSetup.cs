using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using DmzMoodle.Api.Data;
using DmzMoodle.Domain;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DmzMoodle.Api.Auth;

/// <summary>
/// Anmeldung (README, Abschnitt 8): eigene Konten mit Benutzername und Passwort, ohne E-Mail.
/// Jedes Token trägt den SecurityStamp des Kontos und wird bei jeder Anfrage dagegen geprüft:
/// Passwortwechsel, Rollenänderung oder Sperre beenden alte Sitzungen sofort.
/// </summary>
public static class AuthSetup
{
    public const string AuthRateLimit = "auth";
    public const string ClientErrorRateLimit = "client-errors";

    public static void AddDmzAuth(this WebApplicationBuilder builder)
    {
        builder.Services.Configure<AuthOptions>(builder.Configuration.GetSection(AuthOptions.Section));
        var options = builder.Configuration.GetSection(AuthOptions.Section).Get<AuthOptions>() ?? new AuthOptions();
        var signingKey = SigningKey.FromOptions(options, builder.Environment.IsDevelopment() || builder.Environment.IsEnvironment("Testing"));
        builder.Services.AddSingleton(signingKey);
        builder.Services.AddSingleton<TokenService>();
        builder.Services.AddScoped<CommunityCodeService>();
        builder.Services.AddSingleton<IPasswordHasher<User>>(new PasswordHasher<User>(Options.Create(new PasswordHasherOptions { IterationCount = 210_000 })));

        builder.Services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = TokenService.Issuer,
                    ValidAudience = TokenService.Audience,
                    IssuerSigningKey = signingKey.Key,
                    ValidateLifetime = true,
                    RoleClaimType = DmzClaims.Role,
                    NameClaimType = DmzClaims.Name,
                    ClockSkew = TimeSpan.FromMinutes(1),
                };
                o.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async ctx =>
                    {
                        // Konto vorhanden, nicht gesperrt, Token nicht durch Passwort-/Rollenwechsel überholt?
                        var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                        var sub = ctx.Principal?.FindFirstValue(DmzClaims.Subject);
                        var stamp = ctx.Principal?.FindFirstValue(DmzClaims.Stamp);
                        var user = Guid.TryParse(sub, out var id)
                            ? await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ctx.HttpContext.RequestAborted)
                            : null;
                        if (user is null || user.Disabled || stamp is null
                            || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(stamp), Encoding.UTF8.GetBytes(user.SecurityStamp)))
                        {
                            ctx.Fail("Sitzung ungültig");
                        }
                        else if (user.MustChangePassword)
                        {
                            ctx.HttpContext.Items[MustChangePasswordItem] = true;
                        }
                    },
                };
            });

        builder.Services.AddAuthorizationBuilder()
            .AddPolicy(Policies.SignedIn, p => p.RequireAuthenticatedUser().RequireClaim(DmzClaims.Subject))
            .AddPolicy(Policies.Teacher, p => p.RequireAuthenticatedUser().RequireRole(nameof(UserRole.Teacher), nameof(UserRole.Admin)))
            .AddPolicy(Policies.Admin, p => p.RequireAuthenticatedUser().RequireRole(nameof(UserRole.Admin)));

        builder.Services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.OnRejected = async (ctx, ct) =>
            {
                ctx.HttpContext.Response.ContentType = "application/problem+json";
                await ctx.HttpContext.Response.WriteAsJsonAsync(new { status = 429, detail = "Zu viele Versuche. Bitte eine Minute warten." }, ct);
            };
            o.AddPolicy(AuthRateLimit, ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "unbekannt",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = Math.Max(1, options.AuthRequestsPerMinute), Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
            // Fehlermeldungen je Konto, damit eine fehlerhafte App das Protokoll nicht flutet.
            o.AddPolicy(ClientErrorRateLimit, ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.User.FindFirst(DmzClaims.Subject)?.Value ?? ctx.Connection.RemoteIpAddress?.ToString() ?? "unbekannt",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = Math.Max(1, options.ClientErrorsPerMinute), Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });
    }

    /// <summary>Legt Gemeinschaftscode, erstes Admin-Konto und (nur Development) Testkonten an, falls noch nicht vorhanden.</summary>
    private const string MustChangePasswordItem = "dmz.must-change-password";

    /// <summary>
    /// Mit einem vom Admin vergebenen Startpasswort geht nur: eigenes Konto lesen und Passwort ändern
    /// (README, Abschnitt 4). Durchgesetzt hier im Server, nicht nur in der App.
    /// </summary>
    public static IApplicationBuilder UseStartPasswordGate(this IApplicationBuilder app) => app.Use(async (ctx, next) =>
    {
        var path = ctx.Request.Path;
        var allowed = (HttpMethods.IsGet(ctx.Request.Method) && path.Equals("/api/v1/me", StringComparison.OrdinalIgnoreCase))
            || (HttpMethods.IsPut(ctx.Request.Method) && path.Equals("/api/v1/me/password", StringComparison.OrdinalIgnoreCase));
        if (ctx.Items.ContainsKey(MustChangePasswordItem) && !allowed)
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.ContentType = "application/problem+json";
            await ctx.Response.WriteAsJsonAsync(new { status = 403, title = "Forbidden", detail = "Bitte ändere zuerst dein Startpasswort." }, ctx.RequestAborted);
            return;
        }
        await next(ctx);
    });

    public static async Task SeedAsync(IServiceProvider services, bool isDevelopment, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var options = scope.ServiceProvider.GetRequiredService<IOptions<AuthOptions>>().Value;
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();
        var time = scope.ServiceProvider.GetRequiredService<TimeProvider>();
        var codes = scope.ServiceProvider.GetRequiredService<CommunityCodeService>();

        if (await codes.GetAsync(ct) is null && Validation.IsCommunityCode(options.InitialCommunityCode))
            await codes.SetAsync(options.InitialCommunityCode, ct);

        async Task EnsureUser(string username, string name, UserRole role, string password, bool mustChange)
        {
            if (await db.Users.AnyAsync(u => u.Username == username, ct)) return;
            var user = new User { Username = username, DisplayName = name, Role = role, MustChangePassword = mustChange, CreatedAt = time.GetUtcNow() };
            user.PasswordHash = hasher.HashPassword(user, password);
            db.Users.Add(user);
            await db.SaveChangesAsync(ct);
        }

        if (!string.IsNullOrEmpty(options.BootstrapAdminUsername) && !string.IsNullOrEmpty(options.BootstrapAdminPassword)
            && !await db.Users.AnyAsync(u => u.Role == UserRole.Admin, ct))
        {
            await EnsureUser(Validation.NormalizeUsername(options.BootstrapAdminUsername), "Administration", UserRole.Admin, options.BootstrapAdminPassword, mustChange: true);
        }

        if (options.SeedDemoAccounts && isDevelopment)
        {
            var password = options.DemoPassword ?? throw new InvalidOperationException("Auth:DemoPassword fehlt.");
            await EnsureUser("admin", "Admin DMZ", UserRole.Admin, password, mustChange: false);
            await EnsureUser("lehrer", "Ustadh Yusuf", UserRole.Teacher, password, mustChange: false);
            await EnsureUser("schueler", "Amina Schüler", UserRole.Student, password, mustChange: false);

            // Beispielkreise, damit Kreise und Kreiskurse lokal sofort ausprobiert werden können.
            if (!await db.Circles.AnyAsync(ct))
            {
                string[] names = ["Brüderkreis", "Aktiver Brüderkreis 2 (20–30)", "Schwesternkreis"];
                for (var i = 0; i < names.Length; i++)
                    db.Circles.Add(new Circle { Name = names[i], Position = i, CreatedAt = time.GetUtcNow() });
                await db.SaveChangesAsync(ct);
            }
        }
    }
}

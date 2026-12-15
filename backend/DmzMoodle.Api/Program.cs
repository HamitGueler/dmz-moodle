using DmzMoodle.Api.Auth;
using DmzMoodle.Api.Data;
using DmzMoodle.Api.Endpoints;
using DmzMoodle.Api.Infrastructure;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddProblemDetails();
// Aufzählungen als Text ("Teacher" statt 1): lesbar und stabil für die App.
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddOpenApi();
builder.AddDmzDatabase();
builder.AddDmzAuth();
var storage = builder.Configuration.GetSection(StorageOptions.Section).Get<StorageOptions>() ?? new StorageOptions();
builder.Services.AddSingleton<IFileStore>(new LocalFileStore(Path.GetFullPath(storage.LocalPath, builder.Environment.ContentRootPath)));
builder.Services.AddSingleton<FileLinks>();
builder.Services.AddHostedService<ClientErrorCleanup>();
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>("database", tags: ["ready"]);

// Erlaubte Web-Ursprünge (z. B. GitHub Pages, Expo-Webserver). Leer = keine fremden Ursprünge.
var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("ETag")));

// Hinter dem Proxy von Azure Container Apps: echte Client-IP für Rate Limits.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.UseAuthentication();
app.UseStartPasswordGate();
app.UseAuthorization();
app.UseRateLimiter();

if (app.Environment.IsDevelopment()) app.MapOpenApi();

app.MapHealthChecks("/health/live", new() { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new() { Predicate = c => c.Tags.Contains("ready") });

var api = app.MapGroup("/api/v1");
api.MapAuthEndpoints();
api.MapAdminEndpoints();
api.MapCourseEndpoints();
api.MapCircleEndpoints();
api.MapMaterialEndpoints();
api.MapBannerEndpoints();
api.MapQuizEndpoints();
api.MapNoticeEndpoints();
api.MapUserSearchEndpoints();
api.MapClientErrorEndpoints();

await Database.InitializeDatabaseAsync(app.Services);
await AuthSetup.SeedAsync(app.Services, app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Testing"));

await app.RunAsync();

/// <summary>Einstiegspunkt; öffentlich für WebApplicationFactory in den Tests.</summary>
public partial class Program;

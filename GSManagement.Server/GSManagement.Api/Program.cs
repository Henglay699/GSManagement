using GSManagement.Api.Extentions;
using GSManagement.Api.Shared.Email;
using GSManagement.Api.Shared.Storage;
using GSManagement.Api.Shared.Utils;
using GSManagement.Domain.DB;
using JwtTest.Middlewares.CSRF;
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// Attendance runs on company time, not the server's timezone.
AppClock.Configure(builder.Configuration["App:TimeZone"]);

// Add services to the container.
builder.Services.AddControllers(options =>
{
    // CSRF check on every unsafe request; see ValidateAntiForgeryTokenFilter.
    options.Filters.AddService<ValidateAntiForgeryTokenFilter>();
})
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(
            new System.Text.Json.Serialization.JsonStringEnumConverter());
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi();
builder.Services.AddSwaggerConfig();
builder.Services.AddSignalR();
builder.Services.AddMemoryCache();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins("http://192.168.8.89:5173", "http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

// PostgreSQL's JIT compiler is off for the app's connections: it is meant for long analytical
// queries, and on small or not-yet-analyzed tables it spent 0.3–0.9 s compiling each query that
// then ran in a few milliseconds (the Import Plans took ~3 s to load).
var postgres = new NpgsqlConnectionStringBuilder(builder.Configuration.GetConnectionString("PostgresSql"));
if (postgres.Options?.Contains("jit", StringComparison.OrdinalIgnoreCase) is not true)
    postgres.Options = $"{postgres.Options} -c jit=off".Trim();

builder.Services.AddDbContext<GSDbContext>(options =>
    // Several collections in one query load one SQL query each (not one joined, row-multiplying query).
    options.UseNpgsql(postgres.ConnectionString,
        npgsql => npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery)));

builder.Services.AddJwtAuthServices(builder.Configuration);

// Cloudflare R2 credentials: keep the keys in user-secrets, not appsettings.json
builder.Services.Configure<R2Options>(builder.Configuration.GetSection(R2Options.SectionName));
// SMTP for password-reset and email-change mails: keep the password in user-secrets
builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection(SmtpOptions.SectionName));

// Add application services
builder.Services.AddApplicationServices(builder.Environment);

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    await app.SeedData();
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerConfig();
    // app.UseHttpsRedirection();
}
// await app.SeedData();
// app.UseSwaggerConfig();

app.UseCors("AllowFrontend");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
//add Hub 
app.UseHubServices();
app.Run();
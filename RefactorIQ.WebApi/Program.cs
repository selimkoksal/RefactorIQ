using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using RefactorIQ.Business;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;
using RefactorIQ.Data;
using RefactorIQ.DataAccess;
using RefactorIQ.Languages.CSharp;
using RefactorIQ.WebApi.Infrastructure;

// Composition root: the only place that knows every layer and wires the abstractions to implementations.
var builder = WebApplication.CreateBuilder(args);

// Secrets (connection strings, JWT key, demo passwords) come from .NET User Secrets or environment
// variables in every environment - appsettings.json holds only empty placeholders.
builder.Configuration.AddUserSecrets<Program>(optional: true);
builder.Configuration.AddEnvironmentVariables(); // an environment variable wins over the secret store

if (args.Contains("--migrate"))
{
    return await StartupTasks.MigrateAsync(builder.Configuration);
}

var connectionString = builder.Configuration.GetConnectionString("Default");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("ConnectionStrings:Default is not configured. Run Scripts\\Setup.ps1 first (see appsettings.Example.md).");
    return 1;
}

// ---- options
builder.Services.Configure<AnalysisOptions>(builder.Configuration.GetSection(AnalysisOptions.SectionName));
builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
var jwt = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();

// ---- layers (each layer registers its own services)
builder.Services.AddRefactorIqData(connectionString);
builder.Services.AddDataAccess();
builder.Services.AddBusiness();
builder.Services.AddCSharpLanguage(); // a further language = one more line like this

// ---- web
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddSingleton<ITokenService, JwtTokenService>();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

builder.Services.AddControllers().ConfigureApiBehaviorOptions(options =>
{
    // Invalid request bodies get the same error format as every other failure.
    options.InvalidModelStateResponseFactory = context =>
    {
        var problem = ApiProblem.Enrich(
            new ValidationProblemDetails(context.ModelState)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Bad request",
                Detail = "One or more fields are invalid."
            },
            context.HttpContext,
            ErrorCodes.ValidationFailed);
        return new BadRequestObjectResult(problem) { ContentTypes = { ApiProblem.ContentType } };
    };
});

// The largest accepted source is 200 000 characters; 2 MB leaves room for JSON escaping and UTF-8.
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 2 * 1024 * 1024);

// ---- authentication and authorization
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // keep the short claim names ("sub", "role") as issued
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(jwt.GetKeyBytes()),
            NameClaimType = JwtTokenService.UserNameClaim,
            RoleClaimType = JwtTokenService.RoleClaim
        };
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async context =>
            {
                context.HandleResponse();
                await ApiProblem.WriteAsync(context.HttpContext, StatusCodes.Status401Unauthorized, ErrorCodes.Unauthenticated, "Authentication is required.");
            },
            OnForbidden = context =>
                ApiProblem.WriteAsync(context.HttpContext, StatusCodes.Status403Forbidden, ErrorCodes.Forbidden, "You are not allowed to do this.")
        };
    });

// Secure by default: every endpoint requires a signed-in user unless it explicitly allows anonymous access.
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

const string DevClientCors = "DevClient";
builder.Services.AddCors(options => options.AddPolicy(DevClientCors, policy =>
    policy.WithOrigins("http://localhost:5173").AllowAnyHeader().AllowAnyMethod()));

// ---- API documentation
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "RefactorIQ API",
        Version = "v1",
        Description = "Static analysis of C# source code, code-smell detection and safe, repeatable refactoring."
    });
    options.AddSecurityDefinition("bearer", new OpenApiSecurityScheme
    {
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        Description = "Paste the token returned by POST /api/auth/login."
    });
    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("bearer", document)] = []
    });
});

// Catches lifetime mistakes (e.g. a Singleton that captures a Scoped service) at start-up instead of at run time.
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});

var app = builder.Build();

if (!await StartupTasks.PrepareDatabaseAsync(app))
{
    return 1;
}

// ---- HTTP pipeline (order matters)
app.UseExceptionHandler();
app.Use(async (context, next) =>
{
    // Set just before the response is sent: the exception handler clears headers that were set earlier,
    // and error responses must carry them too.
    context.Response.OnStarting(() =>
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        context.Response.Headers.XFrameOptions = "DENY";
        context.Response.Headers["Referrer-Policy"] = "no-referrer";
        return Task.CompletedTask;
    });
    await next();
});

app.UseDefaultFiles();
app.UseStaticFiles(); // the built React application (wwwroot), when present

app.UseSwagger();
app.UseSwaggerUI(options => options.DocumentTitle = "RefactorIQ API");

if (app.Environment.IsDevelopment())
{
    app.UseCors(DevClientCors); // Vite dev server on another port; not needed when the API serves the UI itself
}

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health").AllowAnonymous();

// Anything else: client-side routes of the single-page application get index.html, unknown API routes get 404.
app.MapFallback(async (HttpContext context, IWebHostEnvironment environment) =>
{
    var index = environment.WebRootFileProvider.GetFileInfo("index.html");
    var isPageRequest = HttpMethods.IsGet(context.Request.Method) && !context.Request.Path.StartsWithSegments("/api");
    if (isPageRequest && index.Exists)
    {
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.SendFileAsync(index);
        return;
    }

    await ApiProblem.WriteAsync(context, StatusCodes.Status404NotFound, ErrorCodes.RouteNotFound, "The requested resource does not exist.");
}).AllowAnonymous();

await app.RunAsync();
return 0;

/// <summary>Entry point type; public so the integration tests can start the real application in memory.</summary>
public partial class Program;

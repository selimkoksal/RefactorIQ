using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Business;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Business.Services;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.DataAccess;
using RefactorIQ.Languages.CSharp;
using RefactorIQ.Languages.CSharp.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Tests.Integration.Support;
using RefactorIQ.Tests.Support;

namespace RefactorIQ.Tests.Architecture;

/// <summary>Open/Closed in practice: a new language or a new rule is added by registration, not by editing services.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Architecture")]
public class ExtensibilityTests(IntegrationFixture fixture)
{
    [Fact]
    public async Task A_new_language_works_end_to_end_after_one_registration()
    {
        // The only difference to the real application: one more ILanguageProvider in the container.
        await using var factory = fixture.Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton<ILanguageProvider, FakeLanguageProvider>()));
        var client = factory.CreateClient();
        var name = "lang_" + Guid.NewGuid().ToString("N")[..8];
        var register = await client.PostAsync(
            "/api/auth/register", new RegisterRequest(name, name + "@example.test", IntegrationFixture.NewPassword()));
        var auth = await register.ReadAsync<AuthResponse>(HttpStatusCode.Created);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        var languages = await (await client.GetAsync("/api/languages")).ReadAsync<List<LanguageDto>>();
        var rules = await (await client.GetAsync("/api/rules?language=fake")).ReadAsync<List<RuleDto>>();
        var create = await client.PostAsync(
            "/api/analyses", new CreateAnalysisRequest("fake", "Notes.fk", "first line\nsecond TODO line\n"));
        var analysis = await create.ReadAsync<AnalysisDetailDto>(HttpStatusCode.Created);
        var preview = await (await client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/preview", new RefactorRequest("all", null, null, null))).ReadAsync<RefactoringPreviewDto>();
        var wrongExtension = await client.PostAsync("/api/analyses", new CreateAnalysisRequest("fake", "Notes.cs", "TODO"));

        Assert.Equal(["csharp", "fake"], languages.Select(language => language.Id));
        Assert.Equal(FakeLanguageProvider.RuleId, Assert.Single(rules).Id);
        Assert.Equal("fake", analysis.Language);
        var smell = Assert.Single(analysis.Smells);
        Assert.Equal((FakeLanguageProvider.RuleId, 2, "Todo Marker"), (smell.RuleId, smell.StartLine, smell.RuleName));
        Assert.False(preview.Changed);
        await wrongExtension.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.InvalidFileName); // extensions come from the provider too

        // Stored in the same tables, with the same schema.
        await using var context = fixture.CreateContext();
        Assert.Equal("fake", (await context.Analyses.SingleAsync(candidate => candidate.Id == analysis.Id)).Language);
    }

    [Fact]
    public void A_new_rule_is_picked_up_after_one_registration()
    {
        var provider = CSharpTestHost.CreateProvider(
            configureServices: services => services.AddSingleton<ICodeSmellDetector, EmptyClassDetector>());

        var result = provider.Analyzer.Analyze("public class Empty { }\npublic class Full { public int Value; }\n", CancellationToken.None);

        Assert.Contains(provider.Rules, rule => rule.Id == EmptyClassDetector.RuleId); // shows up in the rule catalogue
        var finding = Assert.Single(result.Findings);
        Assert.Equal((EmptyClassDetector.RuleId, 1, false), (finding.RuleId, finding.Location.StartLine, finding.IsAutoFixable));
        Assert.DoesNotContain(CSharpTestHost.Provider.Rules, rule => rule.Id == EmptyClassDetector.RuleId); // the default set is untouched
    }

    [Fact]
    public void Registry_resolves_providers_by_id_and_rejects_unknown_languages()
    {
        var registry = new LanguageRegistry([new FakeLanguageProvider(), CSharpTestHost.Provider]);

        Assert.IsType<FakeLanguageProvider>(registry.GetRequired("FAKE"));
        Assert.Same(CSharpTestHost.Provider, registry.GetRequired(" csharp "));
        Assert.Equal(["csharp", "fake"], registry.Providers.Select(provider => provider.Language.Id));
        Assert.Equal(ErrorCodes.LanguageUnsupported, Assert.Throws<UnsupportedLanguageException>(() => registry.GetRequired("python")).Code);
        Assert.Throws<UnsupportedLanguageException>(() => registry.GetRequired(string.Empty));
    }

    [Fact]
    public void Stateless_parts_are_singletons_and_everything_per_request_is_scoped()
    {
        var services = new ServiceCollection();
        services.AddDataAccess();
        services.AddBusiness();
        services.AddCSharpLanguage();

        ServiceLifetime[] LifetimesOf(Func<Type, bool> predicate) =>
            services.Where(descriptor => predicate(descriptor.ServiceType)).Select(descriptor => descriptor.Lifetime).Distinct().ToArray();

        Type[] singletons = [typeof(ILanguageRegistry), typeof(IAnalysisRunner), typeof(ILanguageProvider), typeof(ICodeSmellDetector)];
        Assert.Equal([ServiceLifetime.Singleton], LifetimesOf(type => singletons.Contains(type)));
        Assert.Equal([ServiceLifetime.Singleton], LifetimesOf(type => type.Assembly == typeof(CSharpLanguageServiceCollectionExtensions).Assembly));
        Assert.Equal([ServiceLifetime.Scoped], LifetimesOf(type => type.Namespace == "RefactorIQ.DataAccess.Interfaces"));
        Assert.Equal(
            [ServiceLifetime.Scoped],
            LifetimesOf(type => type.Namespace == "RefactorIQ.Business.Interfaces" && !singletons.Contains(type)));
    }

    [Fact]
    public async Task The_real_container_can_build_every_controller()
    {
        // The application starts with ValidateOnBuild + ValidateScopes; here every controller is really constructed.
        await using var scope = fixture.Factory.Services.CreateAsyncScope();
        var controllers = typeof(Program).Assembly.GetTypes().Where(type => type.IsSubclassOf(typeof(ControllerBase))).ToList();

        Assert.All(controllers, controller => Assert.NotNull(ActivatorUtilities.CreateInstance(scope.ServiceProvider, controller)));
        Assert.Same(
            fixture.Factory.Services.GetRequiredService<ILanguageRegistry>(),
            scope.ServiceProvider.GetRequiredService<ILanguageRegistry>());
    }

    /// <summary>A complete new rule: one class, no change anywhere else.</summary>
    private sealed class EmptyClassDetector : ICodeSmellDetector
    {
        public const string RuleId = "TX10";

        public RuleDescriptor Rule { get; } = new(
            RuleId, "Empty Class", RuleCategory.Maintainability, Severity.Info, "A class declares no members.",
            "An empty class carries no behaviour.", "Remove the class or give it a responsibility.", SupportsAutoFix: false,
            "Class declarations without members.", [], "class A { }", "(removed)", new Dictionary<string, string>());

        public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context) =>
            context.Root.DescendantNodes().OfType<ClassDeclarationSyntax>()
                .Where(declaration => declaration.Members.Count == 0)
                .Select(declaration => new DetectedSmell(
                    declaration, declaration.Span, "The class declares no members.", new Dictionary<string, string>(), FixDecision.Manual))
                .ToList();
    }
}

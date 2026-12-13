using System.Text.Json;
using System.Text.RegularExpressions;
using RefactorIQ.Tests.Support;

namespace RefactorIQ.Tests.Architecture;

/// <summary>Project rules that can only be seen in the source text (the safety and coding rules of CLAUDE.md).</summary>
[Trait("Category", "Architecture")]
public partial class SourceRuleTests
{
    [Theory]
    [InlineData(".Emit(", "user code must never be compiled to an executable assembly")]
    [InlineData("CSharpScript", "user code must never be run as a script")]
    [InlineData("Process.Start", "the server must never start processes")]
    [InlineData("Assembly.Load", "no reflection-based loading of code")]
    public void Production_code_never_executes_or_emits_code(string forbidden, string reason) =>
        AssertAbsent(RepositoryFiles.SourcesOf(RepositoryFiles.ProductionProjects), forbidden, reason);

    [Theory]
    [InlineData("Regex", "code is analysed with the syntax tree, never with regular expressions")]
    [InlineData("NormalizeWhitespace", "the user's formatting must be preserved")]
    [InlineData("Formatter.Format", "the user's formatting must be preserved")]
    [InlineData(".Replace(", "code is transformed on the syntax tree, never by text replacement")]
    public void Language_module_never_treats_code_as_plain_text(string forbidden, string reason) =>
        AssertAbsent(RepositoryFiles.SourcesOf("RefactorIQ.Languages.CSharp"), forbidden, reason);

    [Fact]
    public void No_layer_outside_the_language_module_mentions_a_language_id()
    {
        // No "if (language == "csharp")": the id exists once, inside the C# module.
        // Comment lines are ignored here: documentation may name the language as an example, code may not.
        var sources = RepositoryFiles.SourcesOf(
                "RefactorIQ.Common", "RefactorIQ.Data", "RefactorIQ.DataAccess", "RefactorIQ.Business", "RefactorIQ.WebApi")
            .Select(file => (file.Path, Text: WithoutCommentLines(file.Text)))
            .ToList();

        AssertAbsent(sources, "\"csharp\"", "language ids must not be hard-coded outside the language module");
        AssertAbsent(sources, "\"C#\"", "language names must not be hard-coded outside the language module");
    }

    [Fact]
    public void Repositories_leave_saving_to_the_unit_of_work()
    {
        var repositories = RepositoryFiles.SourcesOf("RefactorIQ.DataAccess")
            .Where(file => file.Path.Contains("Concrete", StringComparison.Ordinal))
            .Where(file => !file.Path.EndsWith("UnitOfWork.cs", StringComparison.Ordinal))
            // The audit log is the documented exception: it must be written even when the business operation rolls back.
            .Where(file => !file.Path.EndsWith("AuditLogRepository.cs", StringComparison.Ordinal))
            .ToList();

        Assert.True(repositories.Count >= 5);
        AssertAbsent(repositories, "SaveChanges", "one business operation = one SaveChanges, called by the unit of work");
    }

    [Fact]
    public void Time_is_always_utc()
    {
        var sources = RepositoryFiles.SourcesOf(RepositoryFiles.ProductionProjects);

        var violations = sources.Where(file => LocalTime().IsMatch(file.Text)).Select(file => file.Path);

        Assert.Empty(violations);
    }

    [Fact]
    public void Async_code_is_never_blocked()
    {
        var sources = RepositoryFiles.SourcesOf(RepositoryFiles.ProductionProjects);

        var violations = sources.Where(file => BlockingCall().IsMatch(file.Text)).Select(file => file.Path);

        Assert.Empty(violations);
    }

    [Fact]
    public void Text_is_never_cased_with_the_machine_culture()
    {
        // The development machine runs tr-TR, where "i".ToUpper() is "İ".
        // DataAccess is excluded: there ToLower() is inside LINQ queries and is translated to SQL lower().
        var sources = RepositoryFiles.SourcesOf(
            "RefactorIQ.Common", "RefactorIQ.Data", "RefactorIQ.Business", "RefactorIQ.Languages.CSharp", "RefactorIQ.WebApi");

        var violations = sources.Where(file => CultureSensitiveCasing().IsMatch(file.Text)).Select(file => file.Path);

        Assert.Empty(violations);
    }

    [Fact]
    public void Committed_configuration_contains_no_secret_values()
    {
        var path = Path.Combine(RepositoryFiles.Root, "RefactorIQ.WebApi", "appsettings.json");
        var text = File.ReadAllText(path);
        using var document = JsonDocument.Parse(text);
        var root = document.RootElement;

        Assert.Equal(string.Empty, root.GetProperty("ConnectionStrings").GetProperty("Default").GetString());
        Assert.Equal(string.Empty, root.GetProperty("ConnectionStrings").GetProperty("Migrator").GetString());
        Assert.Equal(string.Empty, root.GetProperty("Jwt").GetProperty("SigningKey").GetString());
        Assert.Equal(string.Empty, root.GetProperty("Seed").GetProperty("AdminPassword").GetString());
        Assert.Equal(string.Empty, root.GetProperty("Seed").GetProperty("DemoPassword").GetString());
        Assert.DoesNotContain("Password=", text, StringComparison.OrdinalIgnoreCase);
    }

    private static string WithoutCommentLines(string text) =>
        string.Join('\n', text.Split('\n').Where(line => !line.TrimStart().StartsWith("//", StringComparison.Ordinal)));

    private static void AssertAbsent(IReadOnlyList<(string Path, string Text)> sources, string forbidden, string reason)
    {
        Assert.NotEmpty(sources);
        var violations = sources.Where(file => file.Text.Contains(forbidden, StringComparison.Ordinal)).Select(file => file.Path).ToList();
        Assert.True(violations.Count == 0, $"'{forbidden}' found in {string.Join(", ", violations)} - {reason}.");
    }

    [GeneratedRegex(@"DateTime(Offset)?\.Now\b|DateTime\.Today\b")]
    private static partial Regex LocalTime();

    [GeneratedRegex(@"\.Wait\(\)|\.Result\b|\.GetAwaiter\(\)\.GetResult\(\)")]
    private static partial Regex BlockingCall();

    [GeneratedRegex(@"\.ToUpper\(\)|\.ToLower\(\)")]
    private static partial Regex CultureSensitiveCasing();
}

using RefactorIQ.Business.Mapping;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.Tests.Unit.Business;

[Trait("Category", "Unit")]
public class AnalysisMapperTests
{
    private static readonly RuleDescriptor Rule = new(
        "TX01", "Test rule", RuleCategory.Redundancy, Severity.Low, "Description", "Rationale", "Suggestion",
        SupportsAutoFix: true, "Criteria", [], "before", "after", new Dictionary<string, string>());

    private static CodeSmellFinding Finding(string message, string? suggestedSnippet) => new(
        "TX01", new SourceLocation(1, 1, 1, 10, 0, 9), "snippet", message,
        new Dictionary<string, string> { ["name"] = "value" }, IsAutoFixable: true, NotFixableReason: null, suggestedSnippet);

    [Fact]
    public void Display_texts_are_cut_to_the_size_of_their_database_columns()
    {
        // An absurdly long identifier or expression must not make the whole analysis fail when it is stored.
        var finding = Finding(new string('m', 3000), new string('s', 3000));

        var smell = AnalysisMapper.ToEntity(finding, Rule, sourceCompiles: true, DateTime.UtcNow);

        Assert.Equal(1000, smell.Description.Length);
        Assert.Equal(2000, Assert.Single(smell.Suggestions).SuggestedSnippet!.Length);
        Assert.Contains("value", smell.MessageArgsJson, StringComparison.Ordinal); // the arguments stay complete
    }

    [Fact]
    public void Ordinary_texts_and_a_missing_suggestion_are_stored_unchanged()
    {
        var withSuggestion = AnalysisMapper.ToEntity(Finding("message", "flag"), Rule, sourceCompiles: true, DateTime.UtcNow);
        var withoutSuggestion = AnalysisMapper.ToEntity(Finding("message", null), Rule, sourceCompiles: false, DateTime.UtcNow);

        Assert.Equal("message", withSuggestion.Description);
        Assert.Equal("flag", Assert.Single(withSuggestion.Suggestions).SuggestedSnippet);
        Assert.Equal(ValidationStatus.NotValidated, withSuggestion.Suggestions.Single().ValidationStatus);
        Assert.Null(Assert.Single(withoutSuggestion.Suggestions).SuggestedSnippet);
        Assert.Equal(ValidationStatus.Unavailable, withoutSuggestion.Suggestions.Single().ValidationStatus);
    }
}

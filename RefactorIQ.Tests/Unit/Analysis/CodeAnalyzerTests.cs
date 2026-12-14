using System.Globalization;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Analysis;

[Trait("Category", "Unit")]
public class CodeAnalyzerTests
{
    [Theory]
    [InlineData("")]
    [InlineData("   \r\n\t")]
    [InlineData("// only a comment")]
    public void Source_without_code_is_valid_and_has_no_findings(string source)
    {
        var result = Analyze(source);

        Assert.Equal(SourceStatus.Valid, result.Status);
        Assert.Empty(result.Findings);
        Assert.True(result.Validation.SyntaxValid);
        Assert.True(result.Validation.CompilationValid);
    }

    [Fact]
    public void Syntax_errors_stop_detection_and_are_reported_with_their_position()
    {
        var source = "public class Sample\n{\n    public bool Run(bool flag)\n    {\n        return flag == true\n    }\n}\n";

        var result = Analyze(source);

        Assert.Equal(SourceStatus.SyntaxErrors, result.Status);
        Assert.Empty(result.Findings);
        Assert.False(result.Validation.SyntaxValid);
        Assert.False(result.Validation.CompilationValid);
        var diagnostic = Assert.Single(result.Validation.Diagnostics);
        Assert.Equal("CS1002", diagnostic.Code);
        Assert.Equal(5, diagnostic.Location.StartLine);
    }

    [Fact]
    public void Compilation_errors_keep_detection_but_disable_every_automatic_fix()
    {
        var source = InMethod("if (flag == true) { return Missing(); } return number > 65;", parameters: "bool flag, int number");

        var result = Analyze(source);

        Assert.Equal(SourceStatus.CompilationErrors, result.Status);
        Assert.True(result.Validation.SyntaxValid);
        Assert.False(result.Validation.CompilationValid);
        Assert.Contains(result.Validation.Diagnostics, diagnostic => diagnostic.Code == "CS0103");
        Assert.Equal(["RF001", "RF006"], result.Findings.Select(finding => finding.RuleId));
        var comparison = result.Findings[0];
        Assert.False(comparison.IsAutoFixable);
        Assert.Equal(ReasonCodes.SourceHasCompilationErrors, comparison.NotFixableReason);
        Assert.Null(comparison.SuggestedSnippet);
    }

    [Fact]
    public void Findings_are_ordered_by_position_then_length_then_rule()
    {
        var source = InMethod(
            "if (number > 65 == true) { return true; } else { return false; }",
            parameters: "int number");

        var result = Analyze(source);

        // The if-else starts first; the comparison and the number inside it follow in text order.
        Assert.Equal(["RF002", "RF001", "RF006"], result.Findings.Select(finding => finding.RuleId));
        var keys = result.Findings.Select(f => (f.Location.SpanStart, f.Location.SpanLength, f.RuleId)).ToList();
        Assert.Equal(keys.OrderBy(key => key.SpanStart).ThenBy(key => key.SpanLength).ThenBy(key => key.RuleId, StringComparer.Ordinal), keys);
    }

    [Fact]
    public void Fixable_findings_carry_the_suggested_code_and_manual_ones_carry_a_reason()
    {
        var result = Analyze(InMethod("return number > 65 == true;", parameters: "int number"));

        var fixable = Assert.Single(result.Findings, finding => finding.RuleId == "RF001");
        Assert.True(fixable.IsAutoFixable);
        Assert.Null(fixable.NotFixableReason);
        Assert.Equal("number > 65", fixable.SuggestedSnippet);

        var manual = Assert.Single(result.Findings, finding => finding.RuleId == "RF006");
        Assert.False(manual.IsAutoFixable);
        Assert.Equal(ReasonCodes.ManualRefactoringRequired, manual.NotFixableReason);
    }

    [Fact]
    public void Modern_csharp_without_using_directives_compiles_like_an_sdk_project()
    {
        var source = """
            namespace Demo;

            public record Order(int Id, List<decimal> Prices)
            {
                public decimal Total => Prices.Sum();
                public async Task<string> DescribeAsync() { await Task.Delay(1); return $"{Id}: {Total}"; }
            }
            """;

        Assert.Equal(SourceStatus.Valid, Analyze(source).Status);
    }

    [Fact]
    public void Top_level_statements_are_accepted()
    {
        var result = Analyze("var enabled = args.Length > 0;\nConsole.WriteLine(enabled == true);\n");

        Assert.Equal(SourceStatus.Valid, result.Status);
        Assert.True(Assert.Single(result.Findings).IsAutoFixable);
    }

    [Fact]
    public void Compiler_messages_are_english_whatever_the_machine_culture_is()
    {
        var previous = (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture);
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("tr-TR");

            var diagnostic = Analyze(InMethod("return Missing();")).Validation.Diagnostics[0];

            Assert.Equal("CS0103", diagnostic.Code);
            Assert.Equal("The name 'Missing' does not exist in the current context", diagnostic.Message);
        }
        finally
        {
            (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture) = previous;
        }
    }

    [Fact]
    public void Validator_reports_the_three_possible_states()
    {
        var valid = Provider.Validator.Validate(InMethod("return flag;"), CancellationToken.None);
        var broken = Provider.Validator.Validate(InMethod("return flag"), CancellationToken.None);
        var unbound = Provider.Validator.Validate(InMethod("return Missing();"), CancellationToken.None);

        Assert.True(valid.SyntaxValid && valid.CompilationValid);
        Assert.Empty(valid.Diagnostics);
        Assert.False(broken.SyntaxValid || broken.CompilationValid);
        Assert.True(unbound.SyntaxValid);
        Assert.False(unbound.CompilationValid);
    }

    [Fact]
    public void Language_module_describes_itself_and_its_twelve_rules()
    {
        Assert.Equal("csharp", Provider.Language.Id);
        Assert.Equal("csharp", Provider.Language.EditorLanguageId);
        Assert.Equal([".cs"], Provider.Language.FileExtensions);
        Assert.Equal(
            ["RF001", "RF002", "RF003", "RF004", "RF005", "RF006", "RF007", "RF008", "RF009", "RF010", "RF011", "RF012"],
            Provider.Rules.Select(rule => rule.Id));
        Assert.Equal(
            ["RF001", "RF002", "RF003", "RF008", "RF009", "RF010", "RF011", "RF012"],
            Provider.Rules.Where(rule => rule.SupportsAutoFix).Select(rule => rule.Id));
        Assert.All(Provider.Rules, rule =>
        {
            Assert.False(string.IsNullOrWhiteSpace(rule.Description));
            Assert.False(string.IsNullOrWhiteSpace(rule.Suggestion));
            Assert.Equal(rule.SupportsAutoFix, rule.SafetyConditions.Count > 0);
        });
    }
}

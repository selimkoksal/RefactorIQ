using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Samples;

/// <summary>The demo files shipped in /Samples must really show what their names promise.</summary>
[Trait("Category", "Unit")]
public class SampleCatalogTests
{
    private static string Sample(string name) => Provider.Samples.Single(sample => sample.Name == name).Content;

    public static TheoryData<string> AllSampleNames() => new(Provider.Samples.Select(sample => sample.Name));

    [Fact]
    public void Catalog_contains_the_thirteen_samples_in_name_order()
    {
        Assert.Equal(
            [
                "AdvancedRefactoringExample", "BasicBooleanSmells", "CleanCodeExample", "CombinedSmellsExample",
                "DeepNestingExample", "DoubleNegationExample", "IdempotenceExample", "InvalidSyntaxExample", "LongMethodExample",
                "LongParameterListExample", "MagicNumberExample", "RedundantIfElseExample", "UnsafeRefactoringExample"
            ],
            Provider.Samples.Select(sample => sample.Name));
        Assert.All(Provider.Samples, sample => Assert.Equal(sample.Name + ".cs", sample.FileName));
    }

    [Theory]
    [InlineData("BasicBooleanSmells", "RF001", 5)]
    [InlineData("RedundantIfElseExample", "RF002", 3)]
    [InlineData("DoubleNegationExample", "RF003", 3)]
    [InlineData("LongMethodExample", "RF004", 1)]
    [InlineData("LongParameterListExample", "RF005", 1)]
    [InlineData("MagicNumberExample", "RF006", 6)]
    [InlineData("DeepNestingExample", "RF007", 1)]
    public void Sample_demonstrates_its_rule(string sampleName, string ruleId, int expectedCount)
    {
        var result = Analyze(Sample(sampleName));

        Assert.Equal(SourceStatus.Valid, result.Status);
        Assert.Equal(expectedCount, result.Findings.Count(finding => finding.RuleId == ruleId));
    }

    [Fact]
    public void Clean_sample_has_no_findings_and_is_left_alone()
    {
        var source = Sample("CleanCodeExample");

        Assert.Empty(Analyze(source).Findings);
        Assert.False(RefactorAll(source).Changed);
    }

    [Fact]
    public void Invalid_sample_is_reported_as_syntax_errors_only()
    {
        var result = Analyze(Sample("InvalidSyntaxExample"));

        Assert.Equal(SourceStatus.SyntaxErrors, result.Status);
        Assert.Empty(result.Findings);
        Assert.NotEmpty(result.Validation.Diagnostics);
    }

    [Fact]
    public void Unsafe_sample_reports_every_case_with_its_reason_and_fixes_none()
    {
        var source = Sample("UnsafeRefactoringExample");

        var result = Analyze(source);
        var outcome = RefactorAll(source);

        Assert.Equal(SourceStatus.Valid, result.Status);
        Assert.Equal(
            [
                ReasonCodes.NullableOperand, ReasonCodes.DynamicOperand, ReasonCodes.UserDefinedOperator,
                ReasonCodes.ImplicitConversion, ReasonCodes.InsideExpressionTree, ReasonCodes.ContainsCommentOrDirective,
                ReasonCodes.CallerArgumentExpression, ReasonCodes.ReturnTypeNotBoolean
            ],
            result.Findings.Select(finding => finding.NotFixableReason));
        Assert.All(result.Findings, finding => Assert.False(finding.IsAutoFixable));
        Assert.False(outcome.Changed);
        Assert.Equal(source, outcome.RefactoredSource);
    }

    [Fact]
    public void Combined_sample_is_refactored_to_the_expected_code()
    {
        var expected = """
            public class CustomerService
            {
                public bool IsCustomerActive(bool isActive)
                {
                    return isActive;
                }

                public bool CanPurchase(bool hasPermission)
                {
                    return hasPermission;
                }
            }

            """.ReplaceLineEndings(LineEndingOf(Sample("CombinedSmellsExample")));

        var outcome = RefactorAll(Sample("CombinedSmellsExample"));

        Assert.Equal(expected, outcome.RefactoredSource);
        Assert.Equal(["RF001", "RF002", "RF003"], outcome.Fixes.Select(fix => fix.RuleId));
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Advanced_sample_shows_every_new_rule_fixed_once_and_three_cases_reported_only()
    {
        var source = Sample("AdvancedRefactoringExample");

        var findings = Analyze(source).Findings;
        var outcome = RefactorAll(source);

        Assert.Equal(
            [("RF008", 3), ("RF009", 3), ("RF010", 4), ("RF011", 1), ("RF012", 4), ("RF001", 1)],
            new[] { "RF008", "RF009", "RF010", "RF011", "RF012", "RF001" }
                .Select(ruleId => (ruleId, findings.Count(finding => finding.RuleId == ruleId))));
        Assert.Equal(
            [ReasonCodes.InitializerHasSideEffects, ReasonCodes.NeedsEnclosingBlock, ReasonCodes.CastChangesMeaning],
            findings.Where(finding => !finding.IsAutoFixable).Select(finding => finding.NotFixableReason));

        Assert.Equal(13, outcome.Fixes.Count);
        Assert.All(outcome.Fixes, fix => Assert.Equal(FixStatus.Applied, fix.Status));
        Assert.True(outcome.Validation.CompilationValid);
        Assert.DoesNotContain("using System.Text;", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.DoesNotContain("int retries", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("return count * price;", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("var over = count > limit;", outcome.RefactoredSource, StringComparison.Ordinal);

        // What could not be proven safe is still there, character for character.
        Assert.Contains("var started = DateTime.Now;", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("else if (left > right)", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("return ((Counter)counter).Next() + counter.Value;", outcome.RefactoredSource, StringComparison.Ordinal);
    }

    [Fact]
    public void Advanced_sample_method_with_five_smells_becomes_a_guard_clause()
    {
        var expected = """
                public int Discount(bool isMember, int price)
                {
                    if (isMember)
                    {
                        return price - 1;
                    }

                    history.Add("full price");
                    return price;
                }
            }
            """.ReplaceLineEndings(LineEndingOf(Sample("AdvancedRefactoringExample")));

        Assert.Contains(expected, RefactorAll(Sample("AdvancedRefactoringExample")).RefactoredSource, StringComparison.Ordinal);
    }

    [Fact]
    public void Idempotence_sample_needs_follow_up_passes_and_then_stays_stable()
    {
        var first = RefactorAll(Sample("IdempotenceExample"));
        var second = RefactorAll(first.RefactoredSource);

        Assert.Contains("return isLocked;", first.RefactoredSource);
        Assert.Contains("return hasCard && !isExpired;", first.RefactoredSource);
        Assert.Contains("return !isRegistered;", first.RefactoredSource);
        Assert.True(first.Passes > 1);
        Assert.True(first.ReachedFixedPoint);
        Assert.False(second.Changed);
        Assert.Empty(Analyze(first.RefactoredSource).Findings);
    }

    [Theory]
    [MemberData(nameof(AllSampleNames))]
    public void Refactoring_any_sample_twice_equals_refactoring_it_once(string sampleName)
    {
        var source = Sample(sampleName);

        var once = RefactorAll(source);
        var twice = RefactorAll(once.RefactoredSource);

        Assert.Equal(once.RefactoredSource, twice.RefactoredSource);
        Assert.False(twice.Changed);
    }

    [Theory]
    [MemberData(nameof(AllSampleNames))]
    public void Refactored_sample_still_compiles_and_has_no_fixable_finding_left(string sampleName)
    {
        var source = Sample(sampleName);
        if (Analyze(source).Status != SourceStatus.Valid)
        {
            Assert.False(RefactorAll(source).Changed); // invalid input is never rewritten
            return;
        }

        var outcome = RefactorAll(source);
        var after = Analyze(outcome.RefactoredSource);

        Assert.Equal(SourceStatus.Valid, after.Status);
        Assert.DoesNotContain(after.Findings, finding => finding.IsAutoFixable);
        Assert.True(outcome.ReachedFixedPoint);
    }

    [Theory]
    [MemberData(nameof(AllSampleNames))]
    public void Applying_every_finding_one_by_one_from_the_original_matches_apply_all_for_single_pass_samples(string sampleName)
    {
        var source = Sample(sampleName);
        var fixable = Analyze(source).Findings.Where(finding => finding.IsAutoFixable).ToArray();
        var all = RefactorAll(source);
        if (all.Passes > 1)
        {
            return; // follow-up passes exist only in "apply all" mode (covered by the idempotence sample test)
        }

        // Cumulative selection, always recomputed from the original - this is how the application applies fixes.
        var selected = new List<CodeSmellFinding>();
        var current = source;
        foreach (var finding in fixable)
        {
            selected.Add(finding);
            current = RefactorSelected(source, selected.ToArray()).RefactoredSource;
        }

        Assert.Equal(all.RefactoredSource, current);
    }

    private static string LineEndingOf(string text) => text.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
}

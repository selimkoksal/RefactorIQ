using System.Globalization;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp;
using RefactorIQ.Languages.CSharp.Refactoring;
using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Engine;

/// <summary>
/// The eight fixable rules working on the same source, and the engine's own protection for the two edit kinds
/// that came with RF008-RF012: removing a node and unfolding one statement into several.
/// </summary>
[Trait("Category", "Unit")]
public class RuleInteractionTests
{
    private const string AllRulesSource = """
        using System;
        using System.Text;

        public class Sample
        {
            public bool Check(bool flag, int count)
            {
                int unused = 0;
                if ((flag == true))
                {
                    return !!((int)count > 0);
                }
                else
                {
                    Console.WriteLine(count);
                    if (count > 0)
                    {
                        return true;
                    }
                    else
                    {
                        return false;
                    }
                }
            }
        }

        """;

    private const string AllRulesResult = """
        using System;

        public class Sample
        {
            public bool Check(bool flag, int count)
            {
                if (flag)
                {
                    return count > 0;
                }

                Console.WriteLine(count);
                return count > 0;
            }
        }

        """;

    [Fact]
    public void All_eight_fixable_rules_cooperate_on_one_source()
    {
        var outcome = RefactorAll(AllRulesSource);

        Assert.Equal(AllRulesResult, outcome.RefactoredSource);
        Assert.Equal(
            ["RF001", "RF002", "RF003", "RF008", "RF009", "RF010", "RF011", "RF012"],
            outcome.Fixes.Where(fix => fix.Status == FixStatus.Applied).Select(fix => fix.RuleId).Distinct().Order());
        Assert.DoesNotContain(outcome.Fixes, fix => fix.Status == FixStatus.Rejected);
        Assert.True(outcome.ReachedFixedPoint);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Result_of_all_rules_is_a_fixed_point()
    {
        var first = RefactorAll(AllRulesSource);
        var second = RefactorAll(first.RefactoredSource);

        Assert.False(second.Changed);
        Assert.Equal(first.RefactoredSource, second.RefactoredSource);
        Assert.Empty(Analyze(first.RefactoredSource).Findings);
    }

    [Theory]
    [InlineData("en-US")]
    [InlineData("tr-TR")]
    public void Findings_and_result_do_not_depend_on_the_run_or_the_culture(string culture)
    {
        var previous = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);

            var runs = Enumerable.Range(0, 3)
                .Select(_ => (Findings: Analyze(AllRulesSource).Findings, Result: RefactorAll(AllRulesSource)))
                .ToList();

            Assert.All(runs, run =>
            {
                Assert.Equal(runs[0].Findings.Select(Describe), run.Findings.Select(Describe));
                Assert.Equal(runs[0].Result.RefactoredSource, run.Result.RefactoredSource);
                Assert.Equal(runs[0].Result.Fixes.Select(fix => (fix.RuleId, fix.Status)), run.Result.Fixes.Select(fix => (fix.RuleId, fix.Status)));
            });
            Assert.Equal(AllRulesResult, runs[0].Result.RefactoredSource);
        }
        finally
        {
            CultureInfo.CurrentCulture = previous;
        }
    }

    [Fact]
    public void Findings_of_all_rules_are_ordered_by_position_then_rule()
    {
        var findings = Analyze(AllRulesSource).Findings;

        var ordered = findings.OrderBy(finding => finding.Location.SpanStart)
            .ThenBy(finding => finding.Location.SpanLength)
            .ThenBy(finding => finding.RuleId, StringComparer.Ordinal);

        Assert.Equal(ordered.Select(Describe), findings.Select(Describe));
        Assert.Equal(8, findings.Select(finding => finding.RuleId).Distinct().Count());
    }

    [Fact]
    public void Fixing_only_the_new_rules_leaves_the_boolean_smells_in_place()
    {
        var selected = Analyze(AllRulesSource).Findings
            .Where(finding => finding.RuleId is "RF008" or "RF011")
            .ToArray();

        var outcome = RefactorSelected(AllRulesSource, selected);

        Assert.DoesNotContain("int unused", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.DoesNotContain("System.Text", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("if ((flag == true))", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Contains("return !!((int)count > 0);", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.Equal(2, outcome.Fixes.Count(fix => fix.Status == FixStatus.Applied));
    }

    [Fact]
    public void Source_with_compile_errors_gets_no_fix_from_any_new_rule()
    {
        var source = "public class Sample\n{\n    public int Run(int a)\n    {\n        int unused = 0;\n        return ((int)a) + missing;\n    }\n}\n";

        var result = Analyze(source);
        var outcome = RefactorAll(source);

        Assert.Equal(SourceStatus.CompilationErrors, result.Status);
        Assert.All(result.Findings, finding => Assert.False(finding.IsAutoFixable));
        Assert.False(outcome.Changed);
        Assert.Equal(source, outcome.RefactoredSource);
    }

    // ---- the engine's own protection for the new edit kinds ----

    [Fact]
    public void Removal_that_breaks_the_code_is_rolled_back()
    {
        var source = InMethod("bool copy = flag;\n        return copy;");

        var outcome = RefactorWith<RemovesUsedLocalRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes, fix => fix.RuleId == "TX10");
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.CompilationValidationFailed, fix.ReasonCode);
    }

    [Fact]
    public void Unfolding_that_repeats_a_call_is_rolled_back_as_a_semantic_mismatch()
    {
        var source = "public class Sample\n{\n    public void Run()\n    {\n        Log();\n    }\n\n    private void Log() { }\n}\n";

        var outcome = RefactorWith<DuplicatesCallStatementRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.SemanticMismatch, fix.ReasonCode);
    }

    [Fact]
    public void Unfolding_where_only_one_statement_can_stand_is_rejected_without_an_exception()
    {
        var source = InMethod("if (flag) return other;\n        return flag;");

        var outcome = RefactorWith<UnfoldsEmbeddedStatementRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.StructuralValidationFailed, fix.ReasonCode);
    }

    [Fact]
    public void Good_fixes_survive_next_to_a_rolled_back_removal()
    {
        var source = InMethod("bool copy = flag;\n        return (copy == true);");

        var outcome = RefactorWith<RemovesUsedLocalRule>(source);

        Assert.Equal(InMethod("bool copy = flag;\n        return copy;"), outcome.RefactoredSource);
        Assert.All(outcome.Fixes.Where(fix => fix.RuleId == "TX10"), fix => Assert.Equal(FixStatus.Rejected, fix.Status));
        Assert.Contains(outcome.Fixes, fix => fix is { RuleId: "RF001", Status: FixStatus.Applied });
        Assert.Contains(outcome.Fixes, fix => fix is { RuleId: "RF012", Status: FixStatus.Applied });
    }

    private static string Describe(CodeSmellFinding finding) =>
        string.Create(CultureInfo.InvariantCulture, $"{finding.RuleId}@{finding.Location.SpanStart}+{finding.Location.SpanLength}:{finding.IsAutoFixable}:{finding.NotFixableReason}");

    private static RefactoringOutcome RefactorWith<TRule>(string source)
        where TRule : class, IRefactoringRule =>
        CSharpTestHost
            .CreateProvider(configureServices: services => services.AddRefactoringRule<TRule>())
            .Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None);
}

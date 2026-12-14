using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Languages.CSharp;
using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Engine;

[Trait("Category", "Unit")]
public class RefactoringEngineTests
{
    // ---- overlapping fixes and fixed point ----

    [Fact]
    public void Overlapping_fixes_are_applied_inner_first_in_one_pass()
    {
        var source = InMethod("if (flag == true) { return true; } else { return false; }");

        var outcome = RefactorAll(source);

        Assert.Equal(InMethod("return flag;"), outcome.RefactoredSource);
        Assert.Equal(["RF001", "RF002"], outcome.Fixes.Select(fix => fix.RuleId));
        Assert.All(outcome.Fixes, fix => Assert.Equal(FixStatus.Applied, fix.Status));
        Assert.Equal(1, outcome.Passes);
        Assert.True(outcome.ReachedFixedPoint);
        Assert.True(outcome.Changed);
    }

    [Fact]
    public void Fix_that_creates_a_new_smell_is_followed_up_in_the_next_pass()
    {
        var source = InMethod("return !(flag == false);");

        var outcome = RefactorAll(source);

        // Pass 1: !(flag == false) -> !(!flag).  Pass 2: !(!flag) -> flag.
        Assert.Equal(InMethod("return flag;"), outcome.RefactoredSource);
        Assert.Equal([("RF001", 1), ("RF003", 2)], outcome.Fixes.Select(fix => (fix.RuleId, fix.Pass)));
        Assert.Equal(2, outcome.Passes);
        Assert.True(outcome.ReachedFixedPoint);
    }

    [Fact]
    public void Pass_limit_stops_the_loop_and_reports_that_the_fixed_point_was_not_reached()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.MaxFixedPointPasses = 1);
        var source = InMethod("return !(flag == false);");

        var outcome = provider.Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None);

        Assert.Equal(InMethod("return !(!flag);"), outcome.RefactoredSource);
        Assert.Equal(1, outcome.Passes);
        Assert.False(outcome.ReachedFixedPoint);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Rule_that_never_converges_is_stopped_by_the_pass_limit()
    {
        var provider = CSharpTestHost.CreateProvider(
            options => options.MaxFixedPointPasses = 4,
            services => services.AddRefactoringRule<NeverConvergesRule>());

        var outcome = provider.Refactorer.Refactor(
            new RefactoringRequest(InMethod("return 1;", "int"), null), CancellationToken.None);

        Assert.Equal(4, outcome.Passes);
        Assert.False(outcome.ReachedFixedPoint);
        Assert.True(outcome.Validation.CompilationValid);
    }

    // ---- idempotence ----

    [Theory]
    [InlineData("return flag == true;")]
    [InlineData("return !(flag == false);")]
    [InlineData("if (!!flag == true) return false; else return true;")]
    [InlineData("return (flag == true) == (other != false);")]
    public void Second_run_changes_nothing(string body)
    {
        var first = RefactorAll(InMethod(body));

        var second = RefactorAll(first.RefactoredSource);

        Assert.True(first.Changed);
        Assert.False(second.Changed);
        Assert.Empty(second.Fixes);
        Assert.Equal(0, second.Passes);
        Assert.Equal(first.RefactoredSource, second.RefactoredSource);
    }

    // ---- selected fixes ----

    [Fact]
    public void Only_the_selected_finding_is_fixed()
    {
        var source = InMethod("var first = flag == true; var second = other == true; return first && second;");
        var findings = FindingsOf(source, "RF001");

        var outcome = RefactorSelected(source, findings[1]);

        Assert.Equal(
            InMethod("var first = flag == true; var second = other; return first && second;"),
            outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Applied, fix.Status);
        Assert.Equal("other == true", fix.Before);
        Assert.Equal("other", fix.After);
    }

    [Fact]
    public void Selected_fixes_do_not_trigger_follow_up_passes()
    {
        var source = InMethod("return !(flag == false);");

        var outcome = RefactorSelected(source, FindingsOf(source, "RF001").Single());

        Assert.Equal(InMethod("return !(!flag);"), outcome.RefactoredSource);
        Assert.Equal(1, outcome.Passes);
    }

    [Fact]
    public void Selecting_both_overlapping_findings_gives_the_same_result_as_apply_all()
    {
        var source = InMethod("if (flag == true) return true; else return false;");
        var findings = Analyze(source).Findings.ToArray();

        var selected = RefactorSelected(source, findings);

        Assert.Equal(RefactorAll(source).RefactoredSource, selected.RefactoredSource);
    }

    [Fact]
    public void Target_that_does_not_exist_is_rejected_and_nothing_changes()
    {
        var source = InMethod("return flag == true;");

        var outcome = Provider.Refactorer.Refactor(
            new RefactoringRequest(source, [new FixTarget("RF001", 3, 7)]), CancellationToken.None);

        Assert.False(outcome.Changed);
        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.TargetNotFound, fix.ReasonCode);
    }

    [Fact]
    public void Target_whose_fix_is_unsafe_is_rejected_with_its_reason()
    {
        var source = InMethod("return maybe == true;", parameters: "bool? maybe");

        var outcome = RefactorSelected(source, FindingsOf(source, "RF001").Single());

        Assert.False(outcome.Changed);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.NullableOperand, fix.ReasonCode);
    }

    [Fact]
    public void Detection_only_rules_cannot_be_applied()
    {
        var source = InMethod("return number > 65;", parameters: "int number");

        var outcome = RefactorSelected(source, FindingsOf(source, "RF006").Single());

        Assert.False(outcome.Changed);
        Assert.Equal(FixStatus.Rejected, Assert.Single(outcome.Fixes).Status);
    }

    // ---- invalid input ----

    [Fact]
    public void Source_with_syntax_errors_is_never_rewritten()
    {
        var source = "public class Sample { public bool Run(bool flag) { return flag == true } }";

        var outcome = Provider.Refactorer.Refactor(
            new RefactoringRequest(source, [new FixTarget("RF001", 58, 12)]), CancellationToken.None);

        Assert.False(outcome.Changed);
        Assert.Equal(source, outcome.RefactoredSource);
        Assert.False(outcome.Validation.SyntaxValid);
        Assert.Equal(ReasonCodes.SourceHasSyntaxErrors, Assert.Single(outcome.Fixes).ReasonCode);
    }

    [Fact]
    public void Source_with_compilation_errors_is_never_rewritten()
    {
        var source = InMethod("return flag == true && Missing();");

        var outcome = RefactorAll(source);

        Assert.False(outcome.Changed);
        Assert.Equal(source, outcome.RefactoredSource);
        Assert.True(outcome.Validation.SyntaxValid);
        Assert.False(outcome.Validation.CompilationValid);
    }

    // ---- trivia and line endings ----

    [Theory]
    [InlineData("\r\n")]
    [InlineData("\n")]
    public void Line_endings_and_untouched_text_are_preserved_byte_for_byte(string newLine)
    {
        var source = string.Join(newLine,
            "// header comment",
            "public class Sample",
            "{",
            "\tpublic bool Tabs(bool flag) { return flag == true; }   ",
            "",
            "    public bool Spaces( bool  flag )",
            "    {",
            "        if (flag)",
            "        {",
            "            return false;",
            "        }",
            "        else",
            "        {",
            "            return true;",
            "        }",
            "    }",
            "}",
            "");
        var expected = string.Join(newLine,
            "// header comment",
            "public class Sample",
            "{",
            "\tpublic bool Tabs(bool flag) { return flag; }   ",
            "",
            "    public bool Spaces( bool  flag )",
            "    {",
            "        return !flag;",
            "    }",
            "}",
            "");

        Assert.Equal(expected, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Source_without_smells_is_returned_unchanged()
    {
        var source = "  public class Sample {\tpublic bool Run(bool flag)=>flag ;}\r\n\r\n";

        var outcome = RefactorAll(source);

        Assert.Equal(source, outcome.RefactoredSource);
        Assert.False(outcome.Changed);
        Assert.Equal(0, outcome.Passes);
        Assert.True(outcome.ReachedFixedPoint);
    }

    // ---- validation and rollback ----

    [Fact]
    public void Fix_that_drops_a_method_call_is_rolled_back_as_a_semantic_mismatch()
    {
        var outcome = RefactorWith<DropsMethodCallRule>(
            "public class Sample { public bool Run(bool flag) => Log() && flag == true; private bool Log() => true; }");

        // The good fix (RF001) is kept; only the harmful step is undone.
        Assert.Contains("=> Log() && flag;", outcome.RefactoredSource);
        // The harmful step is attempted again after the tree changed (pass 2) and is rejected every time.
        var broken = outcome.Fixes.Where(fix => fix.RuleId == "TX01").ToList();
        Assert.NotEmpty(broken);
        Assert.All(broken, fix =>
        {
            Assert.Equal(FixStatus.Rejected, fix.Status);
            Assert.Equal(ReasonCodes.SemanticMismatch, fix.ReasonCode);
        });
        Assert.Contains("Log()", outcome.RefactoredSource);
        Assert.Equal(FixStatus.Applied, Assert.Single(outcome.Fixes, fix => fix.RuleId == "RF001").Status);
    }

    [Fact]
    public void Fix_that_changes_operator_grouping_is_rolled_back_as_a_structural_failure()
    {
        var source = "public class Sample { public int Run(int a, int b, int c) => (a + b) * c; }";

        var outcome = RefactorWith<RemovesNeededParenthesesRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.StructuralValidationFailed, fix.ReasonCode);
    }

    [Fact]
    public void Fix_that_breaks_the_compilation_is_rolled_back()
    {
        var source = "public class Sample { public int Run() { int value = 1; return value; } }";

        var outcome = RefactorWith<DuplicatesDeclarationRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.CompilationValidationFailed, fix.ReasonCode);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Fix_that_breaks_code_outside_the_rewritten_member_is_stopped_by_the_final_compilation_check()
    {
        // The renamed method itself still compiles; only its caller, in another member, breaks.
        var source = "public class Sample { public int Run() => Helper(); private int Helper() => 1; }";

        var outcome = RefactorWith<RenamesCalledMethodRule>(source);

        Assert.Equal(source, outcome.RefactoredSource);
        var fix = Assert.Single(outcome.Fixes);
        Assert.Equal(FixStatus.Rejected, fix.Status);
        Assert.Equal(ReasonCodes.CompilationValidationFailed, fix.ReasonCode);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void New_rule_is_picked_up_by_registration_alone()
    {
        // Open/Closed: the engine and analyzer are untouched; one DI registration adds the rule.
        var provider = CSharpTestHost.CreateProvider(configureServices: services => services.AddRefactoringRule<DropsMethodCallRule>());

        Assert.Contains(provider.Rules, rule => rule.Id == "TX01");
        Assert.Equal(13, provider.Rules.Count);
    }

    // ---- resource protection ----

    [Fact]
    public void Cancelled_request_stops_analysis_and_refactoring()
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        var source = InMethod("return flag == true;");

        Assert.ThrowsAny<OperationCanceledException>(() => Provider.Analyzer.Analyze(source, cancellation.Token));
        Assert.ThrowsAny<OperationCanceledException>(() => Provider.Refactorer.Refactor(new RefactoringRequest(source, null), cancellation.Token));
        Assert.ThrowsAny<OperationCanceledException>(() => Provider.Validator.Validate(source, cancellation.Token));
    }

    [Theory]
    [InlineData(300)]
    [InlineData(5_000)]
    public void Pathologically_nested_source_is_rejected_with_a_controlled_error(int depth)
    {
        var source = InMethod("return " + new string('(', depth) + "1" + new string(')', depth) + ";", "int");

        Assert.Throws<SourceTooComplexException>(() => Provider.Analyzer.Analyze(source, CancellationToken.None));
        Assert.Throws<SourceTooComplexException>(() => Provider.Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None));
        Assert.Throws<SourceTooComplexException>(() => Provider.Validator.Validate(source, CancellationToken.None));
    }

    // Each of these shapes used to end in an uncatchable StackOverflowException inside Roslyn's parser or lexer.
    [Theory]
    [InlineData("", "System.Collections.Generic.List<", "int", ">", " x = null; return 1;")]
    [InlineData("", "(int, ", "int", ")", " x = default; return 1;")]
    [InlineData("var s = ", "$\"{", "1", "}\"", "; return 1;")]
    [InlineData("return number is ", "(", "1", ")", " ? 1 : 0;")]
    [InlineData("return number is ", "not ", "1", "", " ? 1 : 0;")]
    public void Input_that_would_overflow_the_parser_stack_is_rejected_without_crashing(
        string prefix, string opening, string core, string closing, string tail)
    {
        const int Levels = 20_000;
        var body = prefix + string.Concat(Enumerable.Repeat(opening, Levels)) + core + string.Concat(Enumerable.Repeat(closing, Levels)) + tail;
        var source = InMethod(body, "int", "int number");

        Assert.Throws<SourceTooComplexException>(() => Provider.Analyzer.Analyze(source, CancellationToken.None));
        Assert.Throws<SourceTooComplexException>(() => Provider.Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None));
    }

    [Fact]
    public void Brackets_inside_strings_and_comments_do_not_trip_the_nesting_guard()
    {
        var lines = string.Concat(Enumerable.Repeat("text += \"((([[[{{{\"; // (((\n", 40));
        var source = InMethod("var text = \"\";\n" + lines + "return text.Length;", "int");

        Assert.Equal(SourceStatus.Valid, Analyze(source).Status);
    }

    [Fact]
    public void Very_long_expression_chain_is_rejected_with_a_controlled_error()
    {
        var source = InMethod("return " + string.Join(" + ", Enumerable.Repeat("number", 20_000)) + ";", "int", "int number");

        Assert.Throws<SourceTooComplexException>(() => Provider.Analyzer.Analyze(source, CancellationToken.None));
    }

    [Fact]
    public void Number_of_findings_is_capped_and_the_result_says_so()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.MaxFindings = 3);
        var source = InMethod("return number + 11 + 12 + 13 + 14 + 15;", "int", "int number");

        var result = provider.Analyzer.Analyze(source, CancellationToken.None);

        Assert.True(result.Truncated);
        Assert.Equal(["11", "12", "13"], result.Findings.Select(finding => finding.MessageArgs["value"]));
    }

    private static RefactoringOutcome RefactorWith<TRule>(string source)
        where TRule : class, RefactorIQ.Languages.CSharp.Refactoring.IRefactoringRule =>
        CSharpTestHost
            .CreateProvider(configureServices: services => services.AddRefactoringRule<TRule>())
            .Refactorer.Refactor(new RefactoringRequest(source, null), CancellationToken.None);
}

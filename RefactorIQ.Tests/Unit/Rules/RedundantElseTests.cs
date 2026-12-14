using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class RedundantElseTests
{
    private const string RuleId = "RF009";
    private const string Parameters = "int a, int b, string text";

    private static string Method(string body) => InMethod(Lines(body), "int", Parameters);

    /// <summary>Test bodies are written flush left; this gives every line after the first the indentation of a method body.</summary>
    private static string Lines(string body) => body.Replace("\n", "\n        ").Replace("\n        \n", "\n\n").Replace("\n        \r\n", "\n\r\n");

    [Theory]
    [InlineData(
        "if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    b++;\n    return b;\n}",
        "if (a < 0)\n{\n    return -1;\n}\n\nb++;\nreturn b;")]
    [InlineData(
        "if (text == null)\n{\n    throw new System.ArgumentNullException(nameof(text));\n}\nelse\n{\n    return text.Length;\n}",
        "if (text == null)\n{\n    throw new System.ArgumentNullException(nameof(text));\n}\n\nreturn text.Length;")]
    [InlineData(
        "if (a < 0)\n    return -1;\nelse\n{\n    return b;\n}",
        "if (a < 0)\n    return -1;\n\nreturn b;")]
    [InlineData(
        "if (a < 0) { return -1; }\nelse\n{\n    return b;\n}",
        "if (a < 0) { return -1; }\n\nreturn b;")]
    [InlineData(
        "while (a > 0)\n{\n    if (a == b)\n    {\n        break;\n    }\n    else\n    {\n        a--;\n    }\n}\nreturn a;",
        "while (a > 0)\n{\n    if (a == b)\n    {\n        break;\n    }\n\n    a--;\n}\nreturn a;")]
    [InlineData(
        "for (var i = 0; i < a; i++)\n{\n    if (i == b)\n    {\n        continue;\n    }\n    else\n    {\n        b += i;\n    }\n}\nreturn b;",
        "for (var i = 0; i < a; i++)\n{\n    if (i == b)\n    {\n        continue;\n    }\n\n    b += i;\n}\nreturn b;")]
    [InlineData(
        "if (a < 0)\n{\n    if (b < 0) { return 0; } else { return 1; }\n}\nelse\n{\n    return b;\n}",
        "if (a < 0)\n{\n    if (b < 0) { return 0; } else { return 1; }\n}\n\nreturn b;")]
    public void Else_after_a_branch_that_always_leaves_is_unfolded(string before, string after)
    {
        var source = Method(before);

        Assert.Contains(FindingsOf(source, RuleId), finding => finding.IsAutoFixable);
        var outcome = RefactorAll(source);
        Assert.Equal(Method(after), outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Nested_blocks_and_comments_inside_the_else_move_with_their_layout_and_line_endings()
    {
        var source = Method(
            "if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    // count upwards\n    while (b < a)\n    {\n        b++; // one step\n    }\n\n    var text2 = @\"first\n  second\";\n    return System.Math.Max(\n        b,\n        text2.Length);\n}")
            .Replace("\n", "\r\n");

        var outcome = RefactorAll(source);

        Assert.Equal(
            Method("if (a < 0)\n{\n    return -1;\n}\n\n// count upwards\nwhile (b < a)\n{\n    b++; // one step\n}\n\nvar text2 = @\"first\n  second\";\nreturn System.Math.Max(\n    b,\n    text2.Length);")
                .Replace("\n", "\r\n"),
            outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Finding_covers_the_if_statement()
    {
        var source = Method("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    return b;\n}");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(source.IndexOf("if (a < 0)", StringComparison.Ordinal), finding.Location.SpanStart);
        Assert.StartsWith("if (a < 0)", finding.Snippet, StringComparison.Ordinal);
        Assert.NotNull(finding.SuggestedSnippet);
        Assert.DoesNotContain("else", finding.SuggestedSnippet, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("if (a < 0)\n{\n    b = 1;\n}\nelse\n{\n    b = 2;\n}\nreturn b;")] // the if-branch continues
    [InlineData("if (a < 0)\n{\n    if (b < 0) { return 0; }\n}\nelse\n{\n    return 1;\n}\nreturn b;")] // leaves only sometimes
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nreturn b;")] // no else at all
    [InlineData("while (true)\n{\n    if (a < 0)\n    {\n        try { a++; } catch { break; }\n    }\n    else\n    {\n        return 1;\n    }\n}\nreturn b;")]
    public void If_branch_that_can_continue_is_not_reported(string body)
    {
        var source = Method(body);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (flag) return true; else return false;", "return flag;")]
    [InlineData("if (flag)\n        {\n            return false;\n        }\n        else\n        {\n            return true;\n        }", "return !flag;")]
    public void Boolean_return_pair_is_left_to_RF002(string before, string after)
    {
        var source = InMethod(before);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Single(FindingsOf(source, "RF002"));
        Assert.Equal(InMethod(after), RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (a < 0) return -1; else return b;")] // one line
    [InlineData("if (a < 0)\n    return -1;\nelse\n    return b;")] // else without braces
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse { return b; }")] // else block on one line
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n}\nreturn b;")] // nothing to move
    public void Layout_the_fix_cannot_move_line_by_line_is_reported_only(string body)
    {
        var source = Method(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.False(finding.IsAutoFixable);
        Assert.Equal(ReasonCodes.NeedsEnclosingBlock, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Else_if_chain_is_reported_but_not_rewritten()
    {
        var source = Method("if (a < 0)\n{\n    return -1;\n}\nelse if (a == 0)\n{\n    return 0;\n}\nelse\n{\n    return 1;\n}");

        var findings = FindingsOf(source, RuleId);

        Assert.Equal(2, findings.Count);
        Assert.All(findings, finding => Assert.Equal(ReasonCodes.NeedsEnclosingBlock, finding.NotFixableReason));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    var total = a + b;\n    b = total;\n}\n{\n    var total = 5;\n    return total + b;\n}")] // declared again later
    [InlineData("{\n    var total = 1;\n    b += total;\n}\nif (a < 0)\n{\n    return -1;\n}\nelse\n{\n    var total = a + b;\n    return total;\n}")] // declared earlier in a sibling block
    [InlineData("if (a < 0)\n{\n    var total = 0;\n    return total;\n}\nelse\n{\n    var total = a + b;\n    return total;\n}")] // declared in the if-branch
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    int Twice(int x) => x * 2;\n    b = Twice(a);\n}\nSystem.Func<int, int> next = Twice => Twice + 1;\nreturn next(b);")] // local function name reused
    public void Name_that_occurs_outside_the_else_block_blocks_the_fix(string body)
    {
        var source = Method(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.NameConflictInScope, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Local_that_would_hide_a_field_used_after_the_if_blocks_the_fix()
    {
        var source = """
            public class Sample
            {
                private int count = 10;

                public int Run(int a)
                {
                    if (a < 0)
                    {
                        return -1;
                    }
                    else
                    {
                        int count = a * 2;
                        a = count;
                    }

                    return a + count;
                }
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.NameConflictInScope, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Local_with_a_name_of_its_own_moves_out_with_the_statements()
    {
        var source = Method("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    var total = a + b;\n    return total;\n}");

        Assert.Equal(
            Method("if (a < 0)\n{\n    return -1;\n}\n\nvar total = a + b;\nreturn total;"),
            RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Using_declaration_in_the_else_block_blocks_the_fix()
    {
        var source = Method("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    using var stream = new System.IO.MemoryStream();\n    b = (int)stream.Length;\n}\nreturn b;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ResourceLifetime, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Variable_whose_lifetime_goto_could_reveal_blocks_the_fix()
    {
        var source = Method("again:\nb++;\nif (a < 0)\n{\n    return -1;\n}\nelse\n{\n    var step = a;\n    a -= step + 1;\n}\ngoto again;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ResourceLifetime, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Declared_name_that_disabled_code_may_use_blocks_the_fix()
    {
        var source = Method("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    var total = a + b;\n    b = total;\n}\n#if TRACE_TOTALS\nSystem.Console.WriteLine(total);\n#endif\nreturn b;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse // normal case\n{\n    return b;\n}")]
    [InlineData("if (a < 0)\n{\n    return -1;\n}\n// otherwise\nelse\n{\n    return b;\n}")]
    [InlineData("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    return b;\n    // done\n}")]
    [InlineData("if (a < 0)\n{\n    return -1;\n}\n#if !DEBUG\nelse\n{\n    return b;\n}\n#endif\nreturn 0;")]
    public void Comment_or_directive_attached_to_the_else_blocks_the_fix(string body)
    {
        var source = Method(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void If_inside_a_switch_section_is_unfolded()
    {
        var source = Method("switch (a)\n{\n    case 1:\n        if (b < 0)\n        {\n            return -1;\n        }\n        else\n        {\n            b++;\n        }\n\n        break;\n}\nreturn b;");

        Assert.Equal(
            Method("switch (a)\n{\n    case 1:\n        if (b < 0)\n        {\n            return -1;\n        }\n\n        b++;\n\n        break;\n}\nreturn b;"),
            RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Nested_redundant_elses_are_unfolded_from_the_inside_out_and_the_result_is_stable()
    {
        var source = Method(
            "if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    if (b < 0)\n    {\n        return -2;\n    }\n    else\n    {\n        return a + b;\n    }\n}");

        var first = RefactorAll(source);
        var second = RefactorAll(first.RefactoredSource);

        Assert.Equal(
            Method("if (a < 0)\n{\n    return -1;\n}\n\nif (b < 0)\n{\n    return -2;\n}\n\nreturn a + b;"),
            first.RefactoredSource);
        Assert.True(first.ReachedFixedPoint);
        Assert.False(second.Changed);
        Assert.Empty(FindingsOf(first.RefactoredSource, RuleId));
    }

    [Fact]
    public void Works_together_with_the_boolean_rules_in_the_condition_and_the_branches()
    {
        var source = InMethod(Lines("if (flag == true)\n{\n    return !!other;\n}\nelse\n{\n    other = !other;\n    return other;\n}"));

        var outcome = RefactorAll(source);

        Assert.Equal(InMethod(Lines("if (flag)\n{\n    return other;\n}\n\nother = !other;\nreturn other;")), outcome.RefactoredSource);
        Assert.Equal(["RF001", "RF003", "RF009"], outcome.Fixes.Select(fix => fix.RuleId).Order());
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Only_the_selected_finding_is_fixed_and_analysis_is_repeatable()
    {
        var source = Method(
            "if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    a++;\n}\n\nif (b < 0)\n{\n    return -2;\n}\nelse\n{\n    b++;\n}\n\nreturn a + b;");
        var findings = FindingsOf(source, RuleId);

        var outcome = RefactorSelected(source, findings[1]);

        Assert.Equal(2, findings.Count);
        Assert.Equal(findings.Select(finding => finding.Location), FindingsOf(source, RuleId).Select(finding => finding.Location));
        Assert.Equal(
            Method("if (a < 0)\n{\n    return -1;\n}\nelse\n{\n    a++;\n}\n\nif (b < 0)\n{\n    return -2;\n}\n\nb++;\n\nreturn a + b;"),
            outcome.RefactoredSource);
    }
}

using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class RedundantParenthesesTests
{
    private const string RuleId = "RF012";
    private const string Parameters = "int a, int b, bool flag";

    private static string Method(string body) => InMethod(body, "int", Parameters);

    [Theory]
    [InlineData("return (a);", "return a;")]
    [InlineData("return (a + b);", "return a + b;")]
    [InlineData("var total = (a * b); return total;", "var total = a * b; return total;")]
    [InlineData("int total; total = (a - b); return total;", "int total; total = a - b; return total;")]
    [InlineData("return System.Math.Max((a + 1), b);", "return System.Math.Max(a + 1, b);")]
    [InlineData("if ((flag)) { return a; } return b;", "if (flag) { return a; } return b;")]
    [InlineData("while ((a > b)) { a--; } return a;", "while (a > b) { a--; } return a;")]
    [InlineData("return (a).CompareTo(b);", "return a.CompareTo(b);")]
    [InlineData("return (System.Math.Abs(a)) + b;", "return System.Math.Abs(a) + b;")]
    [InlineData("return (1) + (a);", "return 1 + a;")]
    [InlineData("return -(a);", "return -a;")]
    public void Every_supported_position_is_detected_and_fixed(string before, string after)
    {
        var source = Method(before);

        Assert.NotEmpty(FindingsOf(source, RuleId));
        Assert.All(FindingsOf(source, RuleId), finding => Assert.True(finding.IsAutoFixable));
        var outcome = RefactorAll(source);
        Assert.Equal(Method(after), outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Nested_layers_are_removed_one_by_one_until_none_is_left()
    {
        var source = Method("return (((a + b)));");

        var outcome = RefactorAll(source);

        Assert.Equal(Method("return a + b;"), outcome.RefactoredSource);
        Assert.True(outcome.ReachedFixedPoint);
        Assert.Empty(FindingsOf(outcome.RefactoredSource, RuleId));
    }

    [Fact]
    public void Finding_points_at_the_parentheses_and_suggests_the_inner_expression()
    {
        var source = Method("return (a + b);");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("(a + b)", finding.Snippet);
        Assert.Equal("a + b", finding.SuggestedSnippet);
        Assert.Equal(source.IndexOf("(a + b)", StringComparison.Ordinal), finding.Location.SpanStart);
        Assert.Equal("(a + b)".Length, finding.Location.SpanLength);
    }

    [Theory]
    [InlineData("return (a + b) * 2;")] // precedence: needed
    [InlineData("return a - (b - 1);")] // needed
    [InlineData("return (a * b) + 1;")] // not needed, but makes precedence visible: a style choice
    [InlineData("return flag ? (a + 1) : (b + 1);")]
    [InlineData("return (a + b).CompareTo(1);")]
    [InlineData("return (int)(a + 0.5);")]
    [InlineData("return -(a + b);")]
    [InlineData("return(a + b);")] // the missing space belongs to the keyword, not to this expression
    [InlineData("var text = $\"{(flag ? a : b)}\"; return text.Length;")]
    [InlineData("var pair = (a, b); return pair.Item1;")] // a tuple, not parentheses
    [InlineData("System.Func<int, int> twice = (x) => x * 2; return twice(a);")] // a parameter list
    [InlineData("int c; if ((c = a) > b) { return c; } return b;")]
    public void Parentheses_that_group_operands_are_not_reported(string body)
    {
        var source = Method(body);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Parentheses_laid_out_over_several_lines_are_not_reported()
    {
        var source = Method("return (\n            a + b\n        );");

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Arguments_that_would_read_as_a_generic_call_keep_their_parentheses()
    {
        var source = """
            public class Sample
            {
                public bool Run(int a, int b, int c, int d) => Both((a < b), (c > d));

                private static bool Both(bool left, bool right) => left && right;
            }
            """;

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Comment_next_to_a_parenthesis_blocks_the_fix()
    {
        var source = Method("return (/* total */ a + b);");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.False(finding.IsAutoFixable);
        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comment_inside_the_expression_travels_with_it()
    {
        var source = Method("return (a /* first */ + b);");

        Assert.Equal(Method("return a /* first */ + b;"), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Parentheses_inside_an_expression_tree_are_not_removed()
    {
        var source = """
            using System;
            using System.Linq.Expressions;
            public class Sample
            {
                public Expression<Func<int, int>> Build() => value => Twice((value));

                private static int Twice(int value) => value * 2;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Parentheses_captured_by_CallerArgumentExpression_are_not_removed()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(int a, int b) => Describe((a + b));

                private static string Describe(int value, [CallerArgumentExpression(nameof(value))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("return !(flag && other);")] // produced by the negation helper of RF001-RF003: must stay
    [InlineData("return !(flag ? other : flag);")]
    public void Parentheses_written_by_the_other_rules_are_left_alone(string body)
    {
        var source = InMethod(body);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("return (flag == true);", "return flag;")]
    [InlineData("if ((flag == true)) { return true; } else { return false; }", "return flag;")]
    [InlineData("return !(!(flag));", "return flag;")]
    [InlineData("return (flag == false) && (other);", "return (!flag) && other;")] // an operand of && keeps its grouping
    public void Works_together_with_the_boolean_rules_and_reaches_a_fixed_point(string before, string after)
    {
        var source = InMethod(before);

        var first = RefactorAll(source);
        var second = RefactorAll(first.RefactoredSource);

        Assert.Equal(InMethod(after), first.RefactoredSource);
        Assert.True(first.ReachedFixedPoint);
        Assert.False(second.Changed);
        Assert.Equal(first.RefactoredSource, second.RefactoredSource);
    }

    [Fact]
    public void Selected_finding_is_fixed_alone_and_line_endings_are_kept()
    {
        var source = Method("var x = (a);\r\n        return (x + b);");
        var second = FindingsOf(source, RuleId).Single(finding => finding.Snippet == "(x + b)");

        var outcome = RefactorSelected(source, second);

        Assert.Equal(Method("var x = (a);\r\n        return x + b;"), outcome.RefactoredSource);
        Assert.Single(outcome.Fixes);
    }

    [Fact]
    public void Repeated_analysis_gives_the_same_findings()
    {
        var source = Method("var x = (a); return ((x) + (b));");

        var runs = Enumerable.Range(0, 3).Select(_ => FindingsOf(source, RuleId).Select(finding => finding.Location).ToList()).ToList();

        Assert.Equal(runs[0], runs[1]);
        Assert.Equal(runs[0], runs[2]);
    }
}

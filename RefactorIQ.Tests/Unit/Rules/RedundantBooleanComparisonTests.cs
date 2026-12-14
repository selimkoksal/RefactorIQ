using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class RedundantBooleanComparisonTests
{
    private const string RuleId = "RF001";

    [Theory]
    [InlineData("return flag == true;", "return flag;")]
    [InlineData("return true == flag;", "return flag;")]
    [InlineData("return flag != false;", "return flag;")]
    [InlineData("return false != flag;", "return flag;")]
    [InlineData("return flag == false;", "return !flag;")]
    [InlineData("return false == flag;", "return !flag;")]
    [InlineData("return flag != true;", "return !flag;")]
    [InlineData("return true != flag;", "return !flag;")]
    public void Every_comparison_shape_is_detected_and_fixed(string before, string after)
    {
        var source = InMethod(before);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.True(finding.IsAutoFixable);
        Assert.Equal(InMethod(after), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Location_points_at_the_comparison_with_one_based_line_and_column()
    {
        var source = "class C\n{\n    bool M(bool flag)\n    {\n        return flag == true;\n    }\n}\n";

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(5, finding.Location.StartLine);
        Assert.Equal(16, finding.Location.StartColumn);
        Assert.Equal(5, finding.Location.EndLine);
        Assert.Equal(28, finding.Location.EndColumn);
        Assert.Equal("flag == true", finding.Snippet);
        Assert.Equal("flag", finding.SuggestedSnippet);
    }

    [Theory]
    [InlineData("return flag;")]
    [InlineData("return flag == other;")]
    [InlineData("return flag is true;")]
    [InlineData("return true == false;")]
    public void Code_without_a_redundant_literal_comparison_is_not_reported(string body)
    {
        Assert.Empty(FindingsOf(InMethod(body), RuleId));
    }

    // ---- operator precedence and parentheses ----

    [Theory]
    [InlineData("return (flag && other) == true;", "return flag && other;")]
    [InlineData("return (flag && other) == false;", "return !(flag && other);")]
    [InlineData("return flag && other == true;", "return flag && other;")]
    [InlineData("return (flag == true) && other;", "return flag && other;")] // RF012 then drops the parentheses around the bare name
    [InlineData("return (flag || other) == true && flag;", "return (flag || other) && flag;")]
    [InlineData("return Check(flag) == false;", "return !Check(flag);")]
    [InlineData("return (flag ? other : flag) == false;", "return !(flag ? other : flag);")]
    [InlineData("return !flag == false;", "return flag;")]
    public void Grouping_of_the_surrounding_expression_is_preserved(string before, string after)
    {
        var helper = "\n    private static bool Check(bool value) => value;";
        var source = InMethod(before).Replace("\n}", helper + "\n}");

        Assert.Equal(InMethod(after).Replace("\n}", helper + "\n}"), RefactorAll(source).RefactoredSource);
    }

    // ---- safety matrix: reported with a reason, never rewritten ----

    [Theory]
    [InlineData("bool? maybe", "return maybe == true;", ReasonCodes.NullableOperand)]
    [InlineData("dynamic value", "return value == true;", ReasonCodes.DynamicOperand)]
    [InlineData("Flag custom", "return custom == true;", ReasonCodes.UserDefinedOperator)]
    [InlineData("Convertible convertible", "return convertible == true;", ReasonCodes.ImplicitConversion)]
    public void Operands_that_are_not_plain_bool_are_reported_but_not_fixed(string parameter, string body, string expectedReason)
    {
        var source = InMethod(body, parameters: parameter) + SupportTypes;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.False(finding.IsAutoFixable);
        Assert.Equal(expectedReason, finding.NotFixableReason);
        Assert.Null(finding.SuggestedSnippet);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comparison_inside_an_expression_tree_is_not_fixed()
    {
        var source = """
            using System;
            using System.Linq.Expressions;
            public class Sample
            {
                public Expression<Func<bool, bool>> Build() => flag => flag == true;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comparison_captured_by_CallerArgumentExpression_is_not_fixed()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(bool flag) => Describe(flag == true);

                private static string Describe(bool condition, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("Describe((flag == true))")] // parenthesised argument
    [InlineData("(flag == true).Explain()")] // receiver of an extension method
    [InlineData("new Probe()[flag == true]")] // indexer argument
    public void Comparison_captured_through_any_argument_shape_is_not_fixed(string call)
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(bool flag) => CALL;

                private static string Describe(bool condition, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }

            public class Probe
            {
                public string this[bool condition, [CallerArgumentExpression(nameof(condition))] string text = ""] => text;
            }

            public static class ProbeExtensions
            {
                public static string Explain(this bool condition, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }
            """.Replace("CALL", call, StringComparison.Ordinal);

        Assert.True(Analyze(source).Validation.CompilationValid);
        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Argument_of_an_ordinary_parameter_is_still_fixed_next_to_a_captured_one()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(bool flag) => Describe(flag, (flag == true));

                private static string Describe(bool condition, bool other, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }
            """;

        // RF001 removes the comparison, RF012 the parentheses that are left around the bare name.
        Assert.Contains("Describe(flag, flag);", RefactorAll(source).RefactoredSource, StringComparison.Ordinal);
    }

    [Fact]
    public void Comparison_inside_a_lambda_stored_as_LambdaExpression_is_not_fixed()
    {
        var source = """
            using System.Linq.Expressions;
            public class Sample
            {
                public LambdaExpression Build() => (bool flag) => flag == true;
            }
            """;

        Assert.True(Analyze(source).Validation.CompilationValid);
        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("return flag /* keep me */ == true;")]
    [InlineData("return flag ==\n#if DEBUG\n            true;\n#else\n            false;\n#endif")]
    public void Comparison_containing_a_comment_or_directive_is_not_fixed(string body)
    {
        var source = InMethod(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comments_and_whitespace_around_the_comparison_are_preserved()
    {
        var source = InMethod("return /* before */ flag == true /* after */ ; // tail");

        Assert.Equal(InMethod("return /* before */ flag /* after */ ; // tail"), RefactorAll(source).RefactoredSource);
    }

    // ---- side effects and overload resolution ----

    [Fact]
    public void Operand_with_side_effects_is_evaluated_exactly_once_before_and_after()
    {
        var source = """
            public class Sample
            {
                private int _calls;
                public bool Run() => Next() == true;
                private bool Next() { _calls++; return _calls > 1; }
            }
            """;

        var refactored = RefactorAll(source).RefactoredSource;

        Assert.Contains("public bool Run() => Next();", refactored);
        Assert.Equal(CountOccurrences(source, "Next()"), CountOccurrences(refactored, "Next()"));
    }

    [Fact]
    public void Overload_chosen_for_the_operand_stays_the_same()
    {
        var source = """
            public class Sample
            {
                public bool Run(int number) => Check(number) == true;
                private static bool Check(int value) => value > 0;
                private static bool Check(long value) => value < 0;
            }
            """;

        var outcome = RefactorAll(source);

        Assert.Contains("public bool Run(int number) => Check(number);", outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Explicit_cast_stays_part_of_the_operand()
    {
        var source = InMethod("return (bool)boxed == true;", parameters: "object boxed");

        Assert.Equal(InMethod("return (bool)boxed;", parameters: "object boxed"), RefactorAll(source).RefactoredSource);
    }

    private static int CountOccurrences(string text, string value) =>
        (text.Length - text.Replace(value, string.Empty).Length) / value.Length;

    private const string SupportTypes = """

        public class Flag
        {
            public static bool operator ==(Flag left, bool right) => true;
            public static bool operator !=(Flag left, bool right) => false;
            public override bool Equals(object? obj) => false;
            public override int GetHashCode() => 0;
        }

        public class Convertible
        {
            public static implicit operator bool(Convertible value) => true;
        }
        """;
}

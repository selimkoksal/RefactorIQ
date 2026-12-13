using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class DoubleNegationTests
{
    private const string RuleId = "RF003";

    [Theory]
    [InlineData("return !!flag;", "return flag;", "2")]
    [InlineData("return !!!flag;", "return !flag;", "3")]
    [InlineData("return !!!!flag;", "return flag;", "4")]
    [InlineData("return !(!flag);", "return flag;", "2")]
    [InlineData("return !(!(flag && other));", "return flag && other;", "2")]
    [InlineData("return !!(flag || other) && flag;", "return (flag || other) && flag;", "2")]
    [InlineData("return !(!(!(flag || other)));", "return !(flag || other);", "3")]
    [InlineData("return other && !!flag;", "return other && flag;", "2")]
    public void Every_chain_is_reported_once_and_reduced(string before, string after, string negationCount)
    {
        var source = InMethod(before);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.True(finding.IsAutoFixable);
        Assert.Equal(negationCount, finding.MessageArgs["count"]);
        Assert.Equal(InMethod(after), RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("return !flag;")]
    [InlineData("return !(flag == other);")]
    [InlineData("return !flag && !other;")]
    [InlineData("return !(flag && !other);")]
    public void Single_negations_are_not_reported(string body)
    {
        Assert.Empty(FindingsOf(InMethod(body), RuleId));
    }

    [Fact]
    public void Arithmetic_double_minus_is_not_a_double_negation()
    {
        Assert.Empty(FindingsOf(InMethod("return -(-number);", "int", "int number"), RuleId));
    }

    // ---- safety matrix ----

    [Theory]
    [InlineData("bool?", "bool? maybe", "return !!maybe;", ReasonCodes.NullableOperand)]
    [InlineData("bool", "dynamic value", "return !!value;", ReasonCodes.DynamicOperand)]
    [InlineData("Toggle", "Toggle toggle", "return !!toggle;", ReasonCodes.UserDefinedOperator)]
    [InlineData("bool", "Convertible convertible", "return !!convertible;", ReasonCodes.ImplicitConversion)]
    public void Operands_that_are_not_plain_bool_are_reported_but_not_fixed(
        string returnType, string parameter, string body, string expectedReason)
    {
        var source = InMethod(body, returnType, parameter) + SupportTypes;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.False(finding.IsAutoFixable);
        Assert.Equal(expectedReason, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Negation_inside_an_expression_tree_is_not_fixed()
    {
        var source = """
            using System;
            using System.Linq.Expressions;
            public class Sample
            {
                public Expression<Func<bool, bool>> Build() => flag => !!flag;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Negation_inside_a_linq_query_is_not_fixed()
    {
        var source = """
            using System.Collections.Generic;
            using System.Linq;
            public class Sample
            {
                public IEnumerable<bool> Run(IEnumerable<bool> flags) => from flag in flags where !!flag select flag;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Negation_captured_by_CallerArgumentExpression_is_not_fixed()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(bool flag) => Describe(!!flag);

                private static string Describe(bool condition, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("return ! /* twice */ !flag;")]
    [InlineData("return !\n#if DEBUG\n#endif\n            !flag;")]
    public void Chain_containing_a_comment_or_directive_is_not_fixed(string body)
    {
        var source = InMethod(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comments_around_the_chain_are_preserved()
    {
        var source = InMethod("return /* a */ !!flag /* b */;");

        Assert.Equal(InMethod("return /* a */ flag /* b */;"), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Operand_with_side_effects_and_overloads_is_kept_exactly_once()
    {
        var source = """
            public class Sample
            {
                private int _calls;
                public bool Run(int number) => !!Check(number) && !!!Next();
                private bool Next() { _calls++; return _calls > 1; }
                private static bool Check(int value) => value > 0;
                private static bool Check(long value) => value < 0;
            }
            """;

        var outcome = RefactorAll(source);

        Assert.Contains("public bool Run(int number) => Check(number) && !Next();", outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Negation_captured_as_a_parenthesised_argument_is_not_fixed()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(bool flag) => Describe((!!flag));

                private static string Describe(bool condition, [CallerArgumentExpression(nameof(condition))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Negation_inside_a_lambda_stored_as_LambdaExpression_is_not_fixed()
    {
        var source = """
            using System.Linq.Expressions;
            public class Sample
            {
                public LambdaExpression Build() => (bool flag) => !!flag;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Explicit_cast_stays_part_of_the_operand()
    {
        var source = InMethod("return !!(bool)boxed;", parameters: "object boxed");

        Assert.Equal(InMethod("return (bool)boxed;", parameters: "object boxed"), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Boxing_conversion_of_the_whole_expression_is_unchanged()
    {
        var source = InMethod("object boxed = !!flag; return boxed;", "object");

        Assert.Equal(InMethod("object boxed = flag; return boxed;", "object"), RefactorAll(source).RefactoredSource);
    }

    private const string SupportTypes = """

        public class Toggle
        {
            public static Toggle operator !(Toggle value) => value;
        }

        public class Convertible
        {
            public static implicit operator bool(Convertible value) => true;
        }
        """;
}

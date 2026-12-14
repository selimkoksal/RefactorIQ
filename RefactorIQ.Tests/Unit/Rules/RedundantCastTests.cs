using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class RedundantCastTests
{
    private const string RuleId = "RF010";
    private const string Parameters = "int count, long big, string text, object boxed, double ratio";

    private static string Method(string body, string returnType = "long") => InMethod(body, returnType, Parameters);

    [Theory]
    [InlineData("return (int)count;", "return count;")]
    [InlineData("return (long)big + 1;", "return big + 1;")]
    [InlineData("long total = (int)count * big; return total;", "long total = count * big; return total;")]
    [InlineData("return ((string)text).Length;", "return (text).Length;")]
    [InlineData("return System.Math.Abs((int)count);", "return System.Math.Abs(count);")]
    [InlineData("return (int)(count + 1);", "return (count + 1);")]
    [InlineData("return (System.Int32)count;", "return count;")]
    [InlineData("return (int)(int)count;", "return count;")]
    public void Cast_to_the_same_type_is_detected_and_removed(string before, string after)
    {
        var source = Method(before);

        Assert.NotEmpty(FindingsOf(source, RuleId));
        Assert.All(FindingsOf(source, RuleId), finding => Assert.True(finding.IsAutoFixable));

        // Only this rule is applied, so the expectation shows exactly what the cast removal leaves behind.
        var outcome = RefactorOnlyThisRule(source);
        Assert.Equal(Method(after), outcome);
    }

    [Fact]
    public void Finding_names_the_type_and_points_at_the_cast()
    {
        var source = Method("return (int)count;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("(int)count", finding.Snippet);
        Assert.Equal("count", finding.SuggestedSnippet);
        Assert.Equal("int", finding.MessageArgs["type"]);
        Assert.Equal(source.IndexOf("(int)count", StringComparison.Ordinal), finding.Location.SpanStart);
    }

    [Theory]
    [InlineData("return (long)count;")] // widening
    [InlineData("return (int)big;")] // narrowing
    [InlineData("return (int)ratio;")] // truncating
    [InlineData("return ((string)boxed).Length;")] // downcast
    [InlineData("object o = (object)text; return o.GetHashCode();")] // upcast
    [InlineData("object o = (object)count; return o.GetHashCode();")] // boxing
    [InlineData("return (int)boxed;")] // unboxing
    [InlineData("return (byte)1;")] // constant conversion
    [InlineData("string s = (string)null; return s == null ? 0 : 1;")] // null has no type of its own
    [InlineData("return (int)System.DayOfWeek.Monday;")] // enum to int
    [InlineData("int? maybe = (int?)count; return maybe.Value;")] // int to int?
    public void Casts_that_convert_are_not_reported(string body)
    {
        var source = Method(body);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorOnlyThisRule(source));
    }

    [Fact]
    public void User_defined_conversion_is_not_reported()
    {
        var source = """
            public readonly struct Money
            {
                public Money(int amount) => Amount = amount;
                public int Amount { get; }
                public static explicit operator int(Money money) => money.Amount;
            }

            public class Sample
            {
                public int Run(Money money) => (int)money;
            }
            """;

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Dynamic_operand_is_not_reported()
    {
        var source = "public class Sample { public object Run(dynamic value) => (dynamic)value; }";

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Cast_that_copies_a_struct_before_a_call_is_reported_but_not_removed()
    {
        var source = """
            public struct Counter
            {
                public int Value;
                public int Increment() => ++Value;
            }

            public class Sample
            {
                public int Run(Counter counter) => ((Counter)counter).Increment() + counter.Value;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.False(finding.IsAutoFixable);
        Assert.Equal(ReasonCodes.CastChangesMeaning, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Cast_of_an_interpolated_string_that_selects_the_overload_is_not_removed()
    {
        var source = """
            using System;
            public class Sample
            {
                public string Run(int count) => Format((string)$"{count} items");

                private static string Format(string text) => "text";
                private static string Format(FormattableString text) => "formattable";
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.CastChangesMeaning, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Same_type_cast_keeps_the_chosen_overload()
    {
        var source = """
            public class Sample
            {
                public string Run(int count) => Pick((int)count);

                private static string Pick(int value) => "int";
                private static string Pick(long value) => "long";
                private static string Pick(object value) => "object";
            }
            """;

        var outcome = RefactorAll(source);

        Assert.Contains("Pick(count);", outcome.RefactoredSource, StringComparison.Ordinal);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Comment_inside_the_cast_blocks_the_fix()
    {
        var source = Method("return (int /* id */)count;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Cast_inside_an_expression_tree_is_not_removed()
    {
        var source = """
            using System;
            using System.Linq.Expressions;
            public class Sample
            {
                public Expression<Func<int, int>> Build() => value => (int)value;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.InsideExpressionTree, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Cast_captured_by_CallerArgumentExpression_is_not_removed()
    {
        var source = """
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run(int count) => Describe((int)count);

                private static string Describe(int value, [CallerArgumentExpression(nameof(value))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Nullable_reference_annotation_makes_the_cast_meaningful()
    {
        var source = """
            #nullable enable
            public class Sample
            {
                public int Run(string? text) => ((string)text).Length;
            }
            """;

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Apply_all_also_removes_the_parentheses_left_behind_and_is_idempotent()
    {
        var source = InMethod("return ((bool)flag == true) && !!((bool)other);");

        var first = RefactorAll(source);
        var second = RefactorAll(first.RefactoredSource);

        Assert.Equal(InMethod("return flag && other;"), first.RefactoredSource);
        Assert.True(first.Validation.CompilationValid);
        Assert.True(first.ReachedFixedPoint);
        Assert.False(second.Changed);
    }

    [Fact]
    public void Line_endings_and_surrounding_lines_are_kept()
    {
        var source = Method("// before\r\n        var copy = (int)count; // after\r\n        return copy;");

        Assert.Equal(
            Method("// before\r\n        var copy = count; // after\r\n        return copy;"),
            RefactorOnlyThisRule(source));
    }

    /// <summary>Applies every RF010 finding again and again until none is left, without help from the other rules.</summary>
    private static string RefactorOnlyThisRule(string source)
    {
        for (var pass = 0; pass < 5; pass++)
        {
            var findings = FindingsOf(source, RuleId).Where(finding => finding.IsAutoFixable).ToArray();
            if (findings.Length == 0)
            {
                break;
            }

            source = RefactorSelected(source, findings).RefactoredSource;
        }

        return source;
    }
}

using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class RedundantIfElseTests
{
    private const string RuleId = "RF002";

    [Theory]
    [InlineData("if (flag) { return true; } else { return false; }", "return flag;")]
    [InlineData("if (flag) return true; else return false;", "return flag;")]
    [InlineData("if (flag) { return false; } else { return true; }", "return !flag;")]
    [InlineData("if (flag && other) return false; else return true;", "return !(flag && other);")]
    [InlineData("if (!flag) return false; else return true;", "return flag;")]
    [InlineData("if ((flag)) return true; else return false;", "return flag;")]
    [InlineData("if (flag) return (true); else return (false);", "return flag;")]
    [InlineData("if (flag ? other : flag) return false; else return true;", "return !(flag ? other : flag);")]
    public void Every_shape_is_detected_and_fixed(string before, string after)
    {
        var source = InMethod(before);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.True(finding.IsAutoFixable);
        Assert.Equal(InMethod(after), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Multi_line_block_form_keeps_indentation_and_surrounding_lines()
    {
        var source = """
            public class Sample
            {
                public bool Run(int quantity)
                {
                    // decide
                    if (quantity > 0)
                    {
                        return true;
                    }
                    else
                    {
                        return false;
                    }
                }

                public int Other() => 1;
            }
            """;
        var expected = """
            public class Sample
            {
                public bool Run(int quantity)
                {
                    // decide
                    return quantity > 0;
                }

                public int Other() => 1;
            }
            """;

        Assert.Equal(expected, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (flag) return true; return false;")]
    [InlineData("if (flag) return true; else return true;")]
    [InlineData("if (flag) return true; else return other;")]
    [InlineData("if (flag) { other = false; return true; } else { return false; }")]
    [InlineData("if (flag) return true; else if (other) return other; else return false;")]
    public void Statements_that_are_not_a_pure_true_false_if_else_are_not_reported(string body)
    {
        Assert.Empty(FindingsOf(InMethod(body), RuleId));
    }

    [Fact]
    public void Inner_if_of_an_else_if_chain_is_fixed_without_touching_the_outer_if()
    {
        var source = InMethod("if (flag) return true; else if (other) return false; else return true;");

        Assert.Equal(
            InMethod("if (flag) return true; else return !other;"),
            RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("public bool Run(bool flag) { if (flag) return true; else return false; }", "public bool Run(bool flag) { return flag; }")]
    [InlineData("public bool Value { get { if (_state) return true; else return false; } }", "public bool Value { get { return _state; } }")]
    [InlineData("public System.Func<bool, bool> Make() => x => { if (x) return true; else return false; };", "public System.Func<bool, bool> Make() => x => { return x; };")]
    [InlineData("public async System.Threading.Tasks.Task<bool> RunAsync(bool flag) { await System.Threading.Tasks.Task.Yield(); if (flag) return true; else return false; }",
                "public async System.Threading.Tasks.Task<bool> RunAsync(bool flag) { await System.Threading.Tasks.Task.Yield(); return flag; }")]
    public void Works_in_every_kind_of_member(string member, string expectedMember)
    {
        const string template = "public class Sample\n{\n    private bool _state;\n    MEMBER\n}\n";

        Assert.Equal(template.Replace("MEMBER", expectedMember), RefactorAll(template.Replace("MEMBER", member)).RefactoredSource);
    }

    // ---- safety matrix ----

    [Theory]
    [InlineData("object", "bool flag", "if (flag) return true; else return false;", ReasonCodes.ReturnTypeNotBoolean)]
    [InlineData("bool?", "bool flag", "if (flag) return true; else return false;", ReasonCodes.ReturnTypeNotBoolean)]
    [InlineData("dynamic", "bool flag", "if (flag) return true; else return false;", ReasonCodes.ReturnTypeNotBoolean)]
    [InlineData("Truthy", "bool flag", "if (flag) return true; else return false;", ReasonCodes.ReturnTypeNotBoolean)]
    [InlineData("bool", "dynamic value", "if (value) return true; else return false;", ReasonCodes.DynamicOperand)]
    [InlineData("bool", "Truthy custom", "if (custom) return true; else return false;", ReasonCodes.UserDefinedOperator)]
    [InlineData("bool", "Convertible convertible", "if (convertible) return true; else return false;", ReasonCodes.ImplicitConversion)]
    public void Cases_whose_safety_cannot_be_verified_are_reported_but_not_fixed(
        string returnType, string parameter, string body, string expectedReason)
    {
        var source = InMethod(body, returnType, parameter) + SupportTypes;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.False(finding.IsAutoFixable);
        Assert.Equal(expectedReason, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("if (flag) { return true; /* why */ } else { return false; }")]
    [InlineData("if (flag) return true; // yes\n        else return false;")]
    [InlineData("if (flag) return true;\n#if DEBUG\n        else return false;\n#else\n        else return false;\n#endif")]
    public void If_else_containing_a_comment_or_directive_is_not_fixed(string body)
    {
        var source = InMethod(body);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comments_before_and_after_the_statement_are_preserved()
    {
        var source = InMethod("/* before */ if (flag) return true; else return false; // after");

        Assert.Equal(InMethod("/* before */ return flag; // after"), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Explicit_cast_stays_part_of_the_condition()
    {
        var source = InMethod("if ((bool)boxed) return true; else return false;", parameters: "object boxed");

        Assert.Equal(InMethod("return (bool)boxed;", parameters: "object boxed"), RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Statement_inside_an_expression_tree_cannot_compile_and_is_therefore_never_fixed()
    {
        // C# forbids statement lambdas in expression trees (CS0834), so this rule needs no guard of its own:
        // the source does not compile, and a source with compile errors is never rewritten.
        var source = """
            using System;
            using System.Linq.Expressions;
            public class Sample
            {
                public Expression<Func<bool, bool>> Build() => x => { if (x) return true; else return false; };
            }
            """;

        Assert.Equal(SourceStatus.CompilationErrors, Analyze(source).Status);
        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.SourceHasCompilationErrors, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Statement_lambda_captured_as_a_parenthesised_argument_is_not_fixed()
    {
        var source = """
            using System;
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run() => Describe((x => { if (x) return true; else return false; }));

                private static string Describe(Func<bool, bool> rule, [CallerArgumentExpression(nameof(rule))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Statement_lambda_captured_by_CallerArgumentExpression_is_not_fixed()
    {
        var source = """
            using System;
            using System.Runtime.CompilerServices;
            public class Sample
            {
                public string Run() => Describe(x => { if (x) return true; else return false; });

                private static string Describe(Func<bool, bool> rule, [CallerArgumentExpression(nameof(rule))] string text = "") => text;
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.Equal(ReasonCodes.CallerArgumentExpression, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Condition_with_side_effects_and_overloads_is_kept_exactly_once()
    {
        var source = """
            public class Sample
            {
                private int _calls;
                public bool Run(int number)
                {
                    if (Check(number) && Next()) return true; else return false;
                }
                private bool Next() { _calls++; return _calls > 1; }
                private static bool Check(int value) => value > 0;
                private static bool Check(long value) => value < 0;
            }
            """;

        var outcome = RefactorAll(source);

        Assert.Contains("return Check(number) && Next();", outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    private const string SupportTypes = """

        public class Truthy
        {
            public static bool operator true(Truthy value) => true;
            public static bool operator false(Truthy value) => false;
            public static implicit operator Truthy(bool value) => new Truthy();
        }

        public class Convertible
        {
            public static implicit operator bool(Convertible value) => true;
        }
        """;
}

using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class UnusedLocalVariableTests
{
    private const string RuleId = "RF008";
    private const string Parameters = "int a, int b, string text";

    private static string Method(string body) => InMethod(body, "int", Parameters);

    [Theory]
    [InlineData("int unused;\n        return a;", "return a;")]
    [InlineData("int unused = 5;\n        return a;", "return a;")]
    [InlineData("var copy = a;\n        return b;", "return b;")]
    [InlineData("const int Limit = 10;\n        return a;", "return a;")]
    [InlineData("string label = \"total\";\n        return a;", "return a;")]
    [InlineData("string? missing = null;\n        return a;", "return a;")]
    [InlineData("var nothing = default(int);\n        return a;", "return a;")]
    [InlineData("int sum = 2 + 3;\n        return a;", "return a;")]
    [InlineData("var x = a;\n        int unused = 0;\n        return x;", "var x = a;\n        return x;")]
    [InlineData("int used = a, unused = 1;\n        return used;", "int used = a;\n        return used;")]
    [InlineData("int unused = 1, used = a;\n        return used;", "int used = a;\n        return used;")]
    public void Unused_local_without_effect_is_detected_and_removed(string before, string after)
    {
        var source = Method(before);

        var finding = Assert.Single(FindingsOf(source, RuleId));
        Assert.True(finding.IsAutoFixable);
        var outcome = RefactorAll(source);
        Assert.Equal(Method(after), outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Finding_names_the_variable_and_covers_the_statement()
    {
        var source = Method("int unused = 5;\n        return a;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("int unused = 5;", finding.Snippet);
        Assert.Equal("unused", finding.MessageArgs["name"]);
        Assert.Equal(source.IndexOf("int unused", StringComparison.Ordinal), finding.Location.SpanStart);
    }

    [Theory]
    [InlineData("int x = a;\n        return x;")] // read
    [InlineData("int x;\n        x = a;\n        return b;")] // written: the assignment would have to go too
    [InlineData("int x = 0;\n        x++;\n        return b;")]
    [InlineData("int x = 1;\n        System.Func<int> read = () => x;\n        return read();")] // captured
    [InlineData("int x = 1;\n        return nameof(x).Length;")]
    [InlineData("if (int.TryParse(text, out var parsed)) { return a; }\n        return b;")] // out variable
    [InlineData("if (text is string other) { return a; }\n        return b;")] // pattern variable
    [InlineData("var (first, second) = (a, b);\n        return a;")] // deconstruction
    [InlineData("foreach (var item in text) { }\n        return a;")] // loop variable
    [InlineData("for (int i = 0; a > b; ) { break; }\n        return a;")] // declared in a for header
    [InlineData("_ = a;\n        return a;")] // discard
    public void Used_or_unsupported_declarations_are_not_reported(string body)
    {
        var source = Method(body);

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("var length = text.Length;")] // property read: throws for null
    [InlineData("var result = System.Math.Abs(a);")] // call
    [InlineData("var list = new System.Collections.Generic.List<int>();")] // constructor
    [InlineData("var ratio = a / b;")] // can throw DivideByZeroException
    [InlineData("var first = text[0];")] // indexer
    [InlineData("var next = a++;")] // changes a
    [InlineData("System.Func<int> later = () => a;")] // allocates a delegate
    [InlineData("object boxed = (object)a;")]
    [InlineData("int[] numbers = { 1, 2 };")]
    public void Initializer_that_may_have_an_effect_is_reported_but_kept(string declaration)
    {
        var source = Method(declaration + "\n        return a;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.False(finding.IsAutoFixable);
        Assert.Equal(ReasonCodes.InitializerHasSideEffects, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void User_defined_conversion_in_the_initializer_blocks_the_fix()
    {
        var source = """
            public class Money
            {
                public static int Created;
                public static implicit operator Money(int amount) { Created++; return new Money(); }
            }

            public class Sample
            {
                public int Run(int a)
                {
                    Money price = 5;
                    return a;
                }
            }
            """;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.InitializerHasSideEffects, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Using_declaration_is_never_removed()
    {
        var source = Method("using var stream = new System.IO.MemoryStream();\n        return a;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ResourceLifetime, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Ref_local_is_not_removed()
    {
        var source = Method("ref int alias = ref a;\n        return b;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.InitializerHasSideEffects, finding.NotFixableReason);
    }

    [Theory]
    [InlineData("int unused = 5; // keep in sync with the config\n        return a;")]
    [InlineData("int /* legacy */ unused = 5;\n        return a;")]
    [InlineData("#if DEBUG\n        int unused = 5;\n#endif\n        return a;")]
    public void Comment_or_directive_on_the_line_blocks_the_fix(string body)
    {
        var source = Method(body);

        Assert.All(FindingsOf(source, RuleId), finding => Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Variable_that_code_switched_off_by_a_directive_may_use_is_not_removed()
    {
        var source = Method("int attempts = 0;\n#if TRACE_ATTEMPTS\n        System.Console.WriteLine(attempts);\n#endif\n        return a;");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Comment_and_blank_line_above_the_declaration_stay_in_place()
    {
        var source = Method("var x = a;\r\n\r\n        // explains the next step\r\n        int unused = 0;\r\n        return x;");

        Assert.Equal(
            Method("var x = a;\r\n\r\n        // explains the next step\r\n        return x;"),
            RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Chain_of_unused_locals_is_removed_over_several_passes()
    {
        var source = Method("int first = a;\n        int second = first;\n        int third = second;\n        return b;");

        Assert.Single(FindingsOf(source, RuleId)); // only "third" is unused at first

        var outcome = RefactorAll(source);

        Assert.Equal(Method("return b;"), outcome.RefactoredSource);
        Assert.True(outcome.ReachedFixedPoint);
        Assert.False(RefactorAll(outcome.RefactoredSource).Changed);
    }

    [Fact]
    public void Same_name_in_another_method_does_not_count_as_a_use()
    {
        var source = """
            public class Sample
            {
                public int First()
                {
                    int value = 1;
                    return 0;
                }

                public int Second(int value) => value;
            }
            """;

        Assert.Single(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Unused_local_in_top_level_statements_is_reported_but_kept()
    {
        var source = "int unused = 1;\nSystem.Console.WriteLine(\"done\");\n";

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.NeedsEnclosingBlock, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Unused_local_in_a_switch_section_is_removed()
    {
        var source = Method("switch (a)\n        {\n            case 1:\n                int unused = 0;\n                return b;\n            default:\n                return a;\n        }");

        Assert.Equal(
            Method("switch (a)\n        {\n            case 1:\n                return b;\n            default:\n                return a;\n        }"),
            RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Works_together_with_the_boolean_rules()
    {
        var source = InMethod("bool copy = flag;\n        if (flag == true)\n        {\n            return true;\n        }\n        else\n        {\n            return false;\n        }");

        var outcome = RefactorAll(source);

        Assert.Equal(InMethod("return flag;"), outcome.RefactoredSource);
        Assert.Contains(outcome.Fixes, fix => fix.RuleId == RuleId);
        Assert.True(outcome.Validation.CompilationValid);
    }

    [Fact]
    public void Only_the_selected_variable_is_removed()
    {
        var source = Method("int one = 1;\n        int two = 2;\n        return a;");
        var second = FindingsOf(source, RuleId).Single(finding => finding.MessageArgs["name"] == "two");

        var outcome = RefactorSelected(source, second);

        Assert.Equal(Method("int one = 1;\n        return a;"), outcome.RefactoredSource);
    }

    [Fact]
    public void Repeated_analysis_gives_the_same_findings()
    {
        var source = Method("int one = 1, two = 2;\n        var three = text.Length;\n        return a;");

        var first = FindingsOf(source, RuleId).Select(finding => (finding.Location, finding.NotFixableReason)).ToList();
        var second = FindingsOf(source, RuleId).Select(finding => (finding.Location, finding.NotFixableReason)).ToList();

        Assert.Equal(3, first.Count);
        Assert.Equal(first, second);
    }
}

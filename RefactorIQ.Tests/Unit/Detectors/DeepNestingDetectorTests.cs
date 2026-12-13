using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Detectors;

[Trait("Category", "Unit")]
public class DeepNestingDetectorTests
{
    private const string RuleId = "RF007";

    private static string Nested(int levels, string innermost = "count++;")
    {
        var body = innermost;
        for (var level = levels; level >= 1; level--)
        {
            body = $"if (number > {level}) {{ {body} }}";
        }

        return InMethod("var count = 0; " + body + " return count;", "int", "int number");
    }

    [Fact]
    public void Three_levels_are_within_the_limit()
    {
        Assert.Empty(FindingsOf(Nested(3), RuleId));
    }

    [Fact]
    public void Fourth_level_is_reported_at_the_statement_that_exceeds_the_limit()
    {
        var finding = Assert.Single(FindingsOf(Nested(4), RuleId));

        Assert.Equal("if (number > 4)", finding.Snippet);
        Assert.Equal("Run", finding.MessageArgs["name"]);
        Assert.Equal("4", finding.MessageArgs["depth"]);
        Assert.Equal("3", finding.MessageArgs["limit"]);
        Assert.False(finding.IsAutoFixable);
    }

    [Fact]
    public void Top_level_statements_are_measured_like_a_method_body()
    {
        // A pasted snippet or a modern console program has no class and no method around its statements.
        var source = """
            using System;

            int[] numbers = { 5, 3, 8 };
            foreach (var first in numbers)
            {
                foreach (var second in numbers)
                {
                    if (first > second)
                    {
                        if (first % 2 == 0) { Console.WriteLine(first); }
                    }
                }
            }

            static int Deep(int number)
            {
                if (number > 1) { if (number > 2) { if (number > 3) { if (number > 4) { return number; } } } }
                return 0;
            }
            """;

        var findings = FindingsOf(source, RuleId);

        Assert.Equal(2, findings.Count);
        Assert.Equal("if (first % 2 == 0)", findings[0].Snippet);
        Assert.Equal("top-level statements", findings[0].MessageArgs["name"]);
        Assert.Equal("if (number > 4)", findings[1].Snippet);
        Assert.Equal("Deep", findings[1].MessageArgs["name"]); // a top-level local function is reported once, under its own name
    }

    [Fact]
    public void Deeper_levels_inside_a_reported_region_are_not_reported_again()
    {
        var finding = Assert.Single(FindingsOf(Nested(6), RuleId));

        Assert.Equal("if (number > 4)", finding.Snippet);
        Assert.Equal("6", finding.MessageArgs["depth"]);
    }

    [Fact]
    public void Two_separate_deep_regions_give_two_findings()
    {
        var source = Nested(3, "if (number > 10) { count++; } if (number > 20) { count--; }");

        var snippets = FindingsOf(source, RuleId).Select(finding => finding.Snippet).ToList();

        Assert.Equal(["if (number > 10)", "if (number > 20)"], snippets);
    }

    [Fact]
    public void Else_if_chain_stays_on_the_same_level()
    {
        var chain = "if (number == 1) { count++; } else if (number == 2) { count++; } else if (number == 3) { count++; } else { count--; }";

        Assert.Empty(FindingsOf(Nested(2, chain), RuleId));
    }

    [Fact]
    public void Loops_switch_and_try_count_as_levels()
    {
        var source = InMethod(
            "var count = 0; foreach (var c in text) { while (count < 3) { try { switch (c) { case 'a': count++; break; } } finally { count++; } } } return count;",
            "int",
            "string text");

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("switch (c)", finding.Snippet);
    }

    [Fact]
    public void Local_function_starts_again_at_level_zero()
    {
        var source = InMethod(
            "var count = 0; if (number > 1) { if (number > 2) { if (number > 3) { void Inner() { if (number > 4) { count++; } } Inner(); } } } return count;",
            "int",
            "int number");

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Limit_comes_from_configuration()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.MaxNestingDepth = 1);

        var result = provider.Analyzer.Analyze(Nested(2), CancellationToken.None);

        var finding = Assert.Single(result.Findings, f => f.RuleId == RuleId);
        Assert.Equal("if (number > 2)", finding.Snippet);
    }
}

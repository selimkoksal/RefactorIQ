using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Detectors;

[Trait("Category", "Unit")]
public class LongMethodDetectorTests
{
    private const string RuleId = "RF004";

    private static string MethodWithStatements(int count, string filler = "") =>
        "public class Sample\n{\n    public void Run()\n    {\n"
        + string.Concat(Enumerable.Range(0, count).Select(i => $"        System.Console.WriteLine({i});\n{filler}"))
        + "    }\n}\n";

    [Fact]
    public void Method_with_more_lines_than_the_limit_is_reported_at_its_name()
    {
        var source = MethodWithStatements(31);

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("Run", finding.Snippet);
        Assert.Equal(3, finding.Location.StartLine);
        Assert.Equal("Run", finding.MessageArgs["name"]);
        Assert.Equal("31", finding.MessageArgs["lines"]);
        Assert.Equal("30", finding.MessageArgs["limit"]);
        Assert.False(finding.IsAutoFixable);
    }

    [Fact]
    public void Method_exactly_at_the_limit_is_not_reported()
    {
        Assert.Empty(FindingsOf(MethodWithStatements(30), RuleId));
    }

    [Fact]
    public void Blank_lines_comments_and_braces_do_not_count()
    {
        var filler = "\n        // a comment line\n        {\n        }\n";

        Assert.Empty(FindingsOf(MethodWithStatements(30, filler), RuleId));
    }

    [Fact]
    public void Limit_comes_from_configuration()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.LongMethodMaxLines = 5);

        var result = provider.Analyzer.Analyze(MethodWithStatements(6), CancellationToken.None);

        var finding = Assert.Single(result.Findings, f => f.RuleId == RuleId);
        Assert.Equal("5", finding.MessageArgs["limit"]);
    }

    [Fact]
    public void Constructors_and_local_functions_are_measured_too()
    {
        var statements = string.Concat(Enumerable.Range(0, 31).Select(i => $"            System.Console.WriteLine({i});\n"));
        var source = "public class Sample\n{\n    public Sample()\n    {\n" + statements + "    }\n\n"
            + "    public void Outer()\n    {\n        void Inner()\n        {\n" + statements + "        }\n        Inner();\n    }\n}\n";

        var names = FindingsOf(source, RuleId).Select(finding => finding.MessageArgs["name"]).ToList();

        // Outer contains Inner, so it is long as well.
        Assert.Equal(["Sample", "Outer", "Inner"], names);
    }

    [Fact]
    public void Abstract_and_interface_methods_without_a_body_are_ignored()
    {
        var source = "public interface IShape { double Area(); }\npublic abstract class Shape { public abstract double Area(); }\n";

        Assert.Empty(FindingsOf(source, RuleId));
    }
}

using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Detectors;

[Trait("Category", "Unit")]
public class LongParameterListDetectorTests
{
    private const string RuleId = "RF005";

    [Fact]
    public void Method_with_five_parameters_is_reported_on_its_parameter_list()
    {
        var source = "public class Sample\n{\n    public void Run(int a, int b, int c, int d, int e) { }\n}\n";

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("(int a, int b, int c, int d, int e)", finding.Snippet);
        Assert.Equal("Run", finding.MessageArgs["name"]);
        Assert.Equal("5", finding.MessageArgs["count"]);
        Assert.Equal("4", finding.MessageArgs["limit"]);
        Assert.False(finding.IsAutoFixable);
    }

    [Fact]
    public void Method_with_exactly_four_parameters_is_not_reported()
    {
        Assert.Empty(FindingsOf("public class Sample { public void Run(int a, int b, int c, int d) { } }", RuleId));
    }

    [Theory]
    [InlineData("public Sample(int a, int b, int c, int d, int e) { }", "Sample")]
    [InlineData("public delegate void Handler(int a, int b, int c, int d, int e);", "Handler")]
    [InlineData("public void Outer() { void Inner(int a, int b, int c, int d, int e) { } Inner(1, 1, 1, 1, 1); }", "Inner")]
    public void Constructors_delegates_and_local_functions_are_checked(string member, string expectedName)
    {
        var finding = Assert.Single(FindingsOf("public class Sample { " + member + " }", RuleId));

        Assert.Equal(expectedName, finding.MessageArgs["name"]);
    }

    [Fact]
    public void Signatures_dictated_by_a_base_type_are_not_reported()
    {
        var source = """
            public interface IHandler { void Handle(int a, int b, int c, int d, int e); }
            public abstract class Base { public abstract void Run(int a, int b, int c, int d, int e); }
            public class Derived : Base, IHandler
            {
                public override void Run(int a, int b, int c, int d, int e) { }
                void IHandler.Handle(int a, int b, int c, int d, int e) { }
            }
            """;

        var names = FindingsOf(source, RuleId).Select(finding => finding.MessageArgs["name"]).ToList();

        // Only the two declarations that own their signature are reported.
        Assert.Equal(["Handle", "Run"], names);
        Assert.All(FindingsOf(source, RuleId), finding => Assert.True(finding.Location.StartLine <= 2));
    }

    [Fact]
    public void Call_sites_with_many_arguments_are_not_reported()
    {
        var source = "public class Sample { public string Run() => string.Join(\",\", 1, 2, 3, 4, 5, 6); }";

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Limit_comes_from_configuration()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.MaxParameters = 2);

        var result = provider.Analyzer.Analyze("public class Sample { public void Run(int a, int b, int c) { } }", CancellationToken.None);

        Assert.Single(result.Findings, finding => finding.RuleId == RuleId);
    }
}

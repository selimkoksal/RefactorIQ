using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Detectors;

[Trait("Category", "Unit")]
public class MagicNumberDetectorTests
{
    private const string RuleId = "RF006";

    private static List<string> ReportedValues(string source) =>
        FindingsOf(source, RuleId).Select(finding => finding.MessageArgs["value"]).ToList();

    [Theory]
    [InlineData("return number > 65 ? 1 : 0;", "65")]
    [InlineData("return number * 0.8 > 1 ? 1 : 0;", "0.8")]
    [InlineData("return number + 0xFF;", "0xFF")]
    [InlineData("return number - 1_000;", "1_000")]
    [InlineData("return number + -5;", "-5")]
    [InlineData("var items = new int[1]; return items[0] + number % 7;", "7")]
    public void Unnamed_numbers_in_logic_are_reported_as_written(string body, string expectedValue)
    {
        var source = InMethod(body, "int", "int number");

        Assert.Equal([expectedValue], ReportedValues(source));
        Assert.False(Assert.Single(FindingsOf(source, RuleId)).IsAutoFixable);
    }

    [Theory]
    [InlineData("return number + 1;")]
    [InlineData("return number - 1;")]
    [InlineData("return number * -1;")]
    [InlineData("return number > 0 ? 1 : 0;")]
    [InlineData("return number + (int)1.0;")]
    public void Allowed_values_are_not_reported(string body)
    {
        Assert.Empty(FindingsOf(InMethod(body, "int", "int number"), RuleId));
    }

    [Theory]
    [InlineData("const int Limit = 65; return number > Limit ? 1 : 0;")]
    [InlineData("const int Limit = 60 + 5; return number > Limit ? 1 : 0;")]
    [InlineData("int timeout = 30; return timeout + number;")]
    [InlineData("var timeout = 30; return timeout + number;")]
    [InlineData("return number.ToString(\"65\").Length + '7';")]
    public void Numbers_that_already_have_a_name_are_not_reported(string body)
    {
        Assert.Empty(FindingsOf(InMethod(body, "int", "int number"), RuleId));
    }

    [Fact]
    public void Declarations_that_explain_the_number_are_not_reported()
    {
        var source = """
            using System;
            public enum Level { Low = 10, High = 20 }
            public class Sample
            {
                private const int MaxRetries = 3;
                private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(30);
                private int _capacity = 16;
                public int Size { get; set; } = 8;

                [Obsolete("x", DiagnosticId = "A")]
                [System.ComponentModel.DataAnnotations.Range(5, 50)]
                public int Wait(int seconds = 15) => seconds;

                public override int GetHashCode() => _capacity * 397;
            }
            """;

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Every_occurrence_is_reported_in_source_order()
    {
        var source = InMethod("var area = number * 3 + 42; return area / 12;", "int", "int number");

        Assert.Equal(["3", "42", "12"], ReportedValues(source));
    }

    [Fact]
    public void Allowed_values_come_from_configuration()
    {
        var provider = CSharpTestHost.CreateProvider(options => options.MagicNumberAllowedValues = [0, 1, 100]);
        var source = InMethod("return number * 100 + 2;", "int", "int number");

        var values = provider.Analyzer.Analyze(source, CancellationToken.None).Findings
            .Where(finding => finding.RuleId == RuleId)
            .Select(finding => finding.MessageArgs["value"]);

        Assert.Equal(["2"], values);
    }
}

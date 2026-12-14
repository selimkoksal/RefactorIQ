using RefactorIQ.Common.Errors;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Rules;

[Trait("Category", "Unit")]
public class UnusedUsingDirectiveTests
{
    private const string RuleId = "RF011";

    private const string Body = """
        public class Sample
        {
            public string Run(int value) => Convert.ToString(value);
        }

        """;

    [Theory]
    [InlineData("using System;\nusing System.Text;\n", "using System;\n")]
    [InlineData("using System.Text;\nusing System;\n", "using System;\n")]
    [InlineData("using System;\nusing System.Text;\nusing System.Net;\n", "using System;\n")]
    [InlineData("using System;\nusing static System.Math;\n", "using System;\n")]
    [InlineData("using System;\nusing Builder = System.Text.StringBuilder;\n", "using System;\n")]
    [InlineData("using System;\r\nusing System.Text;\r\n", "using System;\r\n")]
    [InlineData("using System;\n\nusing System.Text;\n\n", "using System;\n\n\n")]
    public void Unused_directive_is_detected_and_removed_with_its_line(string usings, string remaining)
    {
        var source = usings + Body;

        Assert.NotEmpty(FindingsOf(source, RuleId));
        Assert.All(FindingsOf(source, RuleId), finding => Assert.True(finding.IsAutoFixable));
        var outcome = RefactorAll(source);
        Assert.Equal(remaining + Body, outcome.RefactoredSource);
        Assert.True(outcome.Validation.CompilationValid);
        Assert.Empty(FindingsOf(outcome.RefactoredSource, RuleId));
    }

    [Fact]
    public void Finding_names_the_namespace_and_covers_the_directive()
    {
        var source = "using System;\nusing System.Text;\n" + Body;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal("using System.Text;", finding.Snippet);
        Assert.Equal("System.Text", finding.MessageArgs["name"]);
        Assert.Equal(2, finding.Location.StartLine);
        Assert.Equal(string.Empty, finding.SuggestedSnippet);
    }

    [Fact]
    public void Directive_inside_a_namespace_is_removed_too()
    {
        var source = "namespace Demo\n{\n    using System;\n    using System.Text;\n\n    public class Sample { public string Run() => String.Empty; }\n}\n";

        Assert.Equal(
            "namespace Demo\n{\n    using System;\n\n    public class Sample { public string Run() => String.Empty; }\n}\n",
            RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Directives_needed_by_extension_methods_queries_and_attributes_are_kept()
    {
        var source = """
            using System;
            using System.Collections.Generic;
            using System.Linq;
            using System.Runtime.CompilerServices;

            public class Sample
            {
                public int Count(List<int> numbers) => numbers.Where(number => number > 0).Count();

                public IEnumerable<int> Positive(List<int> numbers) => from number in numbers where number > 0 select number;

                public string Name([CallerMemberName] string name = "") => String.Concat(name);
            }

            """;

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Directive_that_only_the_assumed_implicit_usings_make_redundant_is_kept()
    {
        // The analysis adds "global using System;" for convenience. The user's project may not have it,
        // so a directive that the file itself needs is never called unused.
        var source = "using System;\nusing System.Linq;\n\npublic class Sample\n{\n    public int Run(int[] values) => Math.Abs(values.Max());\n}\n";

        Assert.Empty(FindingsOf(source, RuleId));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void File_that_relies_on_implicit_usings_is_not_judged()
    {
        // Without its own "using System;" the file does not compile on its own, so nothing can be said for sure.
        var source = "using System.Text;\n\npublic class Sample\n{\n    public string Run(int value) => Convert.ToString(value);\n}\n";

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Global_using_is_reported_but_never_removed()
    {
        var source = "global using System.Text;\nusing System;\n" + Body;

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.False(finding.IsAutoFixable);
        Assert.Equal(ReasonCodes.AffectsOtherFiles, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Theory]
    [InlineData("using System;\nusing System.Text; // for StringBuilder\n")]
    [InlineData("using System;\n#if DEBUG\nusing System.Text;\n#endif\n")]
    [InlineData("using System;\n#pragma warning disable CS8019\nusing System.Text;\n")]
    public void Comment_or_directive_on_the_line_blocks_the_fix(string usings)
    {
        var source = usings + Body;

        Assert.All(FindingsOf(source, RuleId), finding => Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason));
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Directive_that_code_switched_off_by_a_directive_may_need_is_reported_but_kept()
    {
        var member = "#if LEGACY_FORMAT\n    private static readonly StringBuilder Buffer = new StringBuilder();\n#endif\n";
        var source = "using System;\nusing System.Text;\n" + Body.Replace("{\n", "{\n" + member, StringComparison.Ordinal);

        var finding = Assert.Single(FindingsOf(source, RuleId));

        Assert.Equal(ReasonCodes.ContainsCommentOrDirective, finding.NotFixableReason);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Directive_needed_only_by_a_cref_link_is_kept()
    {
        var member = "    /// <summary>Works like <see cref=\"StringBuilder\"/>.</summary>\n";
        var source = "using System;\nusing System.Text;\n" + Body.Replace("{\n", "{\n" + member, StringComparison.Ordinal);

        Assert.DoesNotContain(FindingsOf(source, RuleId), finding => finding.IsAutoFixable);
        Assert.Equal(source, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void File_header_above_the_first_directive_is_kept()
    {
        var source = "// Copyright (c) Demo\n// All rights reserved.\n\nusing System.Text;\nusing System;\n" + Body;

        Assert.Equal("// Copyright (c) Demo\n// All rights reserved.\n\nusing System;\n" + Body, RefactorAll(source).RefactoredSource);
    }

    [Fact]
    public void Source_with_compile_errors_is_not_judged()
    {
        var source = "using System;\nusing System.Text;\n\npublic class Sample\n{\n    public Missing Run() => null;\n}\n";

        Assert.Empty(FindingsOf(source, RuleId));
    }

    [Fact]
    public void Directive_becomes_unused_after_another_fix_and_is_removed_in_a_later_pass()
    {
        var source = "using System.Text;\n\npublic class Sample\n{\n    public int Run(int value)\n    {\n        StringBuilder unused = null;\n        return value;\n    }\n}\n";

        Assert.Empty(FindingsOf(source, RuleId));

        var outcome = RefactorAll(source);

        Assert.Equal("\npublic class Sample\n{\n    public int Run(int value)\n    {\n        return value;\n    }\n}\n", outcome.RefactoredSource);
        Assert.Equal(["RF008", "RF011"], outcome.Fixes.Select(fix => fix.RuleId));
        Assert.True(outcome.ReachedFixedPoint);
        Assert.False(RefactorAll(outcome.RefactoredSource).Changed);
    }

    [Fact]
    public void Only_the_selected_directive_is_removed()
    {
        var source = "using System;\nusing System.Text;\nusing System.Net;\n" + Body;
        var net = FindingsOf(source, RuleId).Single(finding => finding.MessageArgs["name"] == "System.Net");

        Assert.Equal("using System;\nusing System.Text;\n" + Body, RefactorSelected(source, net).RefactoredSource);
    }

    [Fact]
    public void Repeated_analysis_gives_the_same_findings_in_source_order()
    {
        var source = "using System.Net;\nusing System;\nusing System.Text;\n" + Body;

        var first = FindingsOf(source, RuleId).Select(finding => finding.MessageArgs["name"]).ToList();
        var second = FindingsOf(source, RuleId).Select(finding => finding.MessageArgs["name"]).ToList();

        Assert.Equal(["System.Net", "System.Text"], first);
        Assert.Equal(first, second);
    }
}

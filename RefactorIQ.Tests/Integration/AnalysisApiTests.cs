using System.Net;
using Microsoft.EntityFrameworkCore;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Errors;
using RefactorIQ.Tests.Integration.Support;

namespace RefactorIQ.Tests.Integration;

/// <summary>Analysing code, history, dashboard, download and delete through the API, stored in PostgreSQL.</summary>
[Collection(IntegrationFixture.CollectionName)]
[Trait("Category", "Integration")]
public class AnalysisApiTests(IntegrationFixture fixture)
{
    private const string CompileErrorSource =
        "public class A\n{\n    public bool F(bool x)\n    {\n        Missing();\n        return x == true;\n    }\n}\n";

    [Fact]
    public async Task Analysis_is_stored_with_its_findings_and_returned_with_a_location()
    {
        var session = await fixture.RegisterAsync();
        var source = IntegrationFixture.Sample("BasicBooleanSmells.cs");

        var response = await session.Client.PostAsync("/api/analyses", new CreateAnalysisRequest("csharp", "BasicBooleanSmells.cs", source));
        var created = await response.ReadAsync<AnalysisDetailDto>(HttpStatusCode.Created);
        var fetched = await (await session.Client.GetAsync(response.Headers.Location)).ReadAsync<AnalysisDetailDto>();

        Assert.Equal(created.Id, fetched.Id);
        Assert.Equal("Completed", created.Status);
        Assert.Equal("Valid", created.SourceStatus);
        Assert.Equal(source, fetched.OriginalCode); // byte for byte, line endings included
        Assert.Null(fetched.RefactoredCode);
        Assert.False(fetched.CanUndo);
        Assert.Equal(5, fetched.Smells.Count);
        Assert.All(fetched.Smells, smell =>
        {
            Assert.Equal("RF001", smell.RuleId);
            Assert.True(smell.IsAutoFixable);
            Assert.Equal("Open", smell.Status);
            Assert.Equal("Pending", Assert.Single(smell.Suggestions).AppliedStatus);
        });

        await using var context = fixture.CreateContext();
        Assert.Equal(5, await context.CodeSmells.CountAsync(smell => smell.AnalysisId == created.Id));
        Assert.Equal(session.User.Id, (await context.Analyses.SingleAsync(analysis => analysis.Id == created.Id)).UserId);
    }

    [Fact]
    public async Task Source_with_syntax_errors_is_stored_as_invalid_without_findings()
    {
        var session = await fixture.RegisterAsync();

        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("InvalidSyntaxExample.cs"));
        var preview = await session.Client.PostAsync($"/api/analyses/{analysis.Id}/refactor/preview", new RefactorRequest("all", null, null, null));

        Assert.Equal("InvalidSource", analysis.Status);
        Assert.Equal("SyntaxErrors", analysis.SourceStatus);
        Assert.Empty(analysis.Smells);
        Assert.Contains(analysis.Diagnostics, diagnostic => diagnostic is { Level: "Error", Line: > 0 });
        await preview.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.RefactoringUnavailable);
    }

    [Fact]
    public async Task Source_with_compile_errors_is_analysed_but_never_fixed()
    {
        var session = await fixture.RegisterAsync();

        var analysis = await IntegrationFixture.AnalyzeAsync(session, CompileErrorSource);
        var apply = await session.Client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/apply", new RefactorRequest("all", null, analysis.Version, null));

        Assert.Equal("CompilationErrors", analysis.SourceStatus);
        var smell = Assert.Single(analysis.Smells);
        Assert.False(smell.IsAutoFixable);
        Assert.Equal(ReasonCodes.SourceHasCompilationErrors, smell.NotFixableReason);
        Assert.Equal("Unavailable", Assert.Single(smell.Suggestions).ValidationStatus); // not "Passed", not "Failed": it could not run
        await apply.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.RefactoringUnavailable);
    }

    [Fact]
    public async Task Unsafe_patterns_are_reported_with_a_reason_and_left_untouched()
    {
        var session = await fixture.RegisterAsync();

        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("UnsafeRefactoringExample.cs"));
        var preview = await (await session.Client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/preview", new RefactorRequest("all", null, null, null))).ReadAsync<RefactoringPreviewDto>();

        Assert.Equal(
            [
                ReasonCodes.NullableOperand, ReasonCodes.DynamicOperand, ReasonCodes.UserDefinedOperator, ReasonCodes.ImplicitConversion,
                ReasonCodes.InsideExpressionTree, ReasonCodes.ContainsCommentOrDirective, ReasonCodes.CallerArgumentExpression,
                ReasonCodes.ReturnTypeNotBoolean
            ],
            analysis.Smells.Select(smell => smell.NotFixableReason));
        Assert.All(analysis.Smells, smell => Assert.False(smell.IsAutoFixable));
        Assert.False(preview.Changed);
        Assert.Equal(preview.CurrentCode, preview.PreviewCode);
        Assert.Equal("NotRun", preview.Validation.SemanticPreconditions);
    }

    public static TheoryData<string, string?, string, HttpStatusCode, string> RejectedRequests => new()
    {
        { "python", "a.py", "x = 1", HttpStatusCode.BadRequest, ErrorCodes.LanguageUnsupported },
        { "csharp", "Empty.cs", "   \n ", HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed },
        { "csharp", "notes.txt", "class A { }", HttpStatusCode.BadRequest, ErrorCodes.InvalidFileName },
        { "csharp", "..\\..\\run.exe", "class A { }", HttpStatusCode.BadRequest, ErrorCodes.InvalidFileName },
        { "csharp", "Big.cs", "// " + new string('x', 200_000), HttpStatusCode.RequestEntityTooLarge, ErrorCodes.SourceTooLarge },
        { "csharp", "Deep.cs", "class A { int F() => " + new string('(', 3000) + "1" + new string(')', 3000) + "; }", HttpStatusCode.UnprocessableEntity, ErrorCodes.SourceTooComplex },
    };

    [Theory]
    [MemberData(nameof(RejectedRequests))]
    public async Task Unacceptable_input_gets_a_controlled_error_and_is_not_stored(
        string language, string? fileName, string source, HttpStatusCode status, string code)
    {
        var session = await fixture.RegisterAsync();

        var response = await session.Client.PostAsync("/api/analyses", new CreateAnalysisRequest(language, fileName, source));
        var history = await (await session.Client.GetAsync("/api/analyses")).ReadAsync<PagedResult<AnalysisSummaryDto>>();

        await response.AssertProblemAsync(status, code);
        Assert.Equal(0, history.TotalCount);
    }

    [Fact]
    public async Task Binary_data_sent_as_source_gets_a_controlled_error_and_is_not_stored()
    {
        var session = await fixture.RegisterAsync();

        // PostgreSQL cannot store the NUL character; without the check this request ended in a 500.
        var response = await session.Client.PostAsync("/api/analyses", new CreateAnalysisRequest("csharp", "Binary.cs", "class A { }\0"));
        var history = await (await session.Client.GetAsync("/api/analyses")).ReadAsync<PagedResult<AnalysisSummaryDto>>();

        await response.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
        Assert.Equal(0, history.TotalCount);
    }

    [Fact]
    public async Task A_very_long_fixable_expression_is_analysed_and_stored_with_a_shortened_suggestion()
    {
        var session = await fixture.RegisterAsync();
        var call = "Check(" + string.Join(", ", Enumerable.Repeat("1", 900)) + ")"; // about 2 700 characters
        var source = "public class A\n{\n    static bool Check(params int[] values) => values.Length > 0;\n\n"
            + "    public bool F()\n    {\n        return " + call + " == true;\n    }\n}\n";

        var analysis = await IntegrationFixture.AnalyzeAsync(session, source, "Long.cs");
        var applied = await (await session.Client.PostAsync(
            $"/api/analyses/{analysis.Id}/refactor/apply", new RefactorRequest("all", null, analysis.Version, null))).ReadAsync<RefactoringResultDto>();

        var smell = Assert.Single(analysis.Smells);
        Assert.Equal("RF001", smell.RuleId);
        Assert.True(smell.IsAutoFixable);
        Assert.Equal(2000, Assert.Single(smell.Suggestions).SuggestedSnippet!.Length); // display text only
        Assert.Contains("return " + call + ";", applied.Analysis.RefactoredCode, StringComparison.Ordinal); // the fix itself is complete
    }

    [Fact]
    public async Task An_absurd_page_number_returns_an_empty_page_instead_of_an_error()
    {
        var session = await fixture.RegisterAsync();
        await IntegrationFixture.AnalyzeAsync(session, "class A { }", "One.cs");
        var admin = await fixture.LoginAdminAsync();

        var history = await (await session.Client.GetAsync("/api/analyses?page=2147483647")).ReadAsync<PagedResult<AnalysisSummaryDto>>();
        var logs = await (await admin.Client.GetAsync("/api/admin/logs?page=2147483647&pageSize=200")).ReadAsync<PagedResult<AuditLogDto>>();

        Assert.Empty(history.Items);
        Assert.Equal(1, history.TotalCount);
        Assert.Empty(logs.Items);
    }

    [Fact]
    public async Task File_name_is_reduced_to_a_safe_display_name()
    {
        var session = await fixture.RegisterAsync();

        var analysis = await IntegrationFixture.AnalyzeAsync(session, "class A { }", "C:\\Users\\me\\..\\<script>alert(1)</script>Order.cs");
        var unnamed = await (await session.Client.PostAsync("/api/analyses", new CreateAnalysisRequest("csharp", null, "class A { }")))
            .ReadAsync<AnalysisDetailDto>(HttpStatusCode.Created);

        Assert.Equal("script_Order.cs", analysis.FileName);
        Assert.Equal("Untitled.cs", unnamed.FileName);
    }

    [Fact]
    public async Task History_is_paged_searchable_and_shows_only_the_callers_analyses()
    {
        var session = await fixture.RegisterAsync();
        var other = await fixture.RegisterAsync();
        await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"), "Alpha.cs");
        await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("CleanCodeExample.cs"), "Beta.cs");
        await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("MagicNumberExample.cs"), "Gamma.cs");
        await IntegrationFixture.AnalyzeAsync(other, "class A { }", "Alpha.cs");

        var page = await (await session.Client.GetAsync("/api/analyses?page=1&pageSize=2")).ReadAsync<PagedResult<AnalysisSummaryDto>>();
        var search = await (await session.Client.GetAsync("/api/analyses?search=ALPHA")).ReadAsync<PagedResult<AnalysisSummaryDto>>();

        Assert.Equal(3, page.TotalCount);
        Assert.Equal(["Gamma.cs", "Beta.cs"], page.Items.Select(item => item.FileName)); // newest first
        var alpha = Assert.Single(search.Items);
        Assert.Equal(5, alpha.SmellCount);
        Assert.Equal(5, alpha.AutoFixableCount);
        Assert.False(alpha.HasRefactoredCode);
    }

    [Fact]
    public async Task Findings_endpoint_filters_on_the_server()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("CombinedSmellsExample.cs"));

        var byRule = await (await session.Client.GetAsync($"/api/analyses/{analysis.Id}/smells?ruleId=RF003")).ReadAsync<List<CodeSmellDto>>();
        var manual = await (await session.Client.GetAsync($"/api/analyses/{analysis.Id}/smells?autoFixable=false")).ReadAsync<List<CodeSmellDto>>();

        Assert.Equal("RF003", Assert.Single(byRule).RuleId);
        Assert.Empty(manual);
    }

    [Fact]
    public async Task Dashboard_numbers_are_computed_from_the_stored_data()
    {
        var session = await fixture.RegisterAsync();
        var empty = await (await session.Client.GetAsync("/api/dashboard")).ReadAsync<DashboardDto>();
        var first = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));
        await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("MagicNumberExample.cs"));
        await session.Client.PostAsync($"/api/analyses/{first.Id}/refactor/apply", new RefactorRequest("all", null, first.Version, null));

        var dashboard = await (await session.Client.GetAsync("/api/dashboard")).ReadAsync<DashboardDto>();

        Assert.Equal(new[] { 0, 0, 0, 0 }, new[] { empty.TotalAnalyses, empty.TotalSmells, empty.AutoFixableSmells, empty.AppliedRefactorings });
        Assert.Equal(2, dashboard.TotalAnalyses);
        Assert.Equal(11, dashboard.TotalSmells);          // 5 x RF001 + 6 x RF006
        Assert.Equal(5, dashboard.AutoFixableSmells);
        Assert.Equal(5, dashboard.AppliedRefactorings);
        Assert.Equal([new CountByKeyDto("RF001", 5), new CountByKeyDto("RF006", 6)], dashboard.RuleDistribution);
        Assert.Equal(11, dashboard.SeverityDistribution.Sum(group => group.Count));
        Assert.Equal(2, dashboard.RecentAnalyses.Count);
    }

    [Fact]
    public async Task Download_returns_the_exact_code_as_a_plain_text_attachment()
    {
        var session = await fixture.RegisterAsync();
        var source = "public class A\r\n{\r\n    public bool F(bool x)\r\n    {\r\n        return x == true; // çğıöşü\r\n    }\r\n}\r\n";
        var analysis = await IntegrationFixture.AnalyzeAsync(session, source, "Download.cs");

        var original = await session.Client.GetAsync($"/api/analyses/{analysis.Id}/download?version=original");
        var missing = await session.Client.GetAsync($"/api/analyses/{analysis.Id}/download?version=refactored");
        var invalid = await session.Client.GetAsync($"/api/analyses/{analysis.Id}/download?version=latest");

        Assert.Equal(source, await original.Content.ReadAsStringAsync());
        Assert.Equal("text/plain", original.Content.Headers.ContentType?.MediaType);
        Assert.Equal("attachment", original.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal("Download.cs", original.Content.Headers.ContentDisposition?.FileNameStar ?? original.Content.Headers.ContentDisposition?.FileName);
        await missing.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.NoRefactoredCode);
        await invalid.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);

        await session.Client.PostAsync($"/api/analyses/{analysis.Id}/refactor/apply", new RefactorRequest("all", null, analysis.Version, null));
        var refactored = await session.Client.GetAsync($"/api/analyses/{analysis.Id}/download?version=refactored");

        Assert.Equal(source.Replace("x == true", "x", StringComparison.Ordinal), await refactored.Content.ReadAsStringAsync());
        Assert.Contains("Download.refactored.cs", refactored.Content.Headers.ContentDisposition?.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Delete_needs_the_current_version_and_removes_everything()
    {
        var session = await fixture.RegisterAsync();
        var analysis = await IntegrationFixture.AnalyzeAsync(session, IntegrationFixture.Sample("BasicBooleanSmells.cs"));

        var withoutVersion = await session.Client.DeleteAsync($"/api/analyses/{analysis.Id}");
        var staleVersion = await session.Client.DeleteAsync($"/api/analyses/{analysis.Id}?version={analysis.Version + 1}");
        var deleted = await session.Client.DeleteAsync($"/api/analyses/{analysis.Id}?version={analysis.Version}");
        var afterwards = await session.Client.GetAsync($"/api/analyses/{analysis.Id}");

        await withoutVersion.AssertProblemAsync(HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed);
        await staleVersion.AssertProblemAsync(HttpStatusCode.Conflict, ErrorCodes.ConcurrencyConflict);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        await afterwards.AssertProblemAsync(HttpStatusCode.NotFound, ErrorCodes.AnalysisNotFound);

        await using var context = fixture.CreateContext();
        Assert.False(await context.CodeSmells.AnyAsync(smell => smell.AnalysisId == analysis.Id));
    }
}

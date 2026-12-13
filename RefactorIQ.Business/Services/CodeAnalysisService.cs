using System.Diagnostics;
using Microsoft.Extensions.Options;
using RefactorIQ.Business.Interfaces;
using RefactorIQ.Business.Mapping;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Dtos;
using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;
using RefactorIQ.DataAccess.Interfaces;

namespace RefactorIQ.Business.Services;

/// <summary>
/// Use case "analyse source code": validate the request, run the language module's analyzer under
/// resource limits and store the result. It knows no language and no Roslyn - only ILanguageProvider.
/// </summary>
public class CodeAnalysisService(
    ILanguageRegistry languages,
    IAnalysisRunner runner,
    IAnalysisRepository analyses,
    IUnitOfWork unitOfWork,
    IAuditLogService audit,
    ICurrentUser currentUser,
    IOptions<AnalysisOptions> options) : ICodeAnalysisService
{
    private readonly int _maxSourceLength = options.Value.MaxSourceLength;

    public async Task<AnalysisDetailDto> CreateAsync(CreateAnalysisRequest request, CancellationToken cancellationToken)
    {
        var userId = currentUser.RequireUserId();
        var provider = languages.GetRequired(request.Language);
        var source = request.SourceCode;

        if (string.IsNullOrWhiteSpace(source))
        {
            throw new RequestValidationException(ErrorCodes.SourceEmpty, "The source code is empty.");
        }

        if (source.Length > _maxSourceLength)
        {
            throw new PayloadTooLargeException(_maxSourceLength);
        }

        // PostgreSQL text cannot store the NUL character; it only appears when a binary file is sent as source.
        if (source.Contains('\0'))
        {
            throw new RequestValidationException(ErrorCodes.ValidationFailed, "The source code contains binary data and cannot be analysed.");
        }

        var fileName = SourceText.NormalizeFileName(request.FileName, provider.Language);
        await audit.WriteAsync(AuditAction.AnalysisStarted, true, fileName, nameof(Analysis));

        var stopwatch = Stopwatch.StartNew();
        AnalysisResult result;
        try
        {
            result = await runner.RunAsync(token => provider.Analyzer.Analyze(source, token), cancellationToken);
        }
        catch (AppException exception)
        {
            await audit.WriteAsync(AuditAction.AnalysisFailed, false, $"{fileName}: {exception.Code}", nameof(Analysis));
            throw;
        }

        var analysis = CreateEntity(userId, provider, fileName, source, result, stopwatch.ElapsedMilliseconds);
        analyses.Add(analysis);
        await unitOfWork.SaveChangesAsync(cancellationToken); // analysis + findings + suggestions in one transaction

        await audit.WriteAsync(
            AuditAction.AnalysisCompleted, true, $"{fileName}: {analysis.CodeSmells.Count} findings, {result.Status}", nameof(Analysis), analysis.Id);

        return AnalysisMapper.ToDetail(analysis);
    }

    private static Analysis CreateEntity(
        int userId, ILanguageProvider provider, string fileName, string source, AnalysisResult result, long durationMs)
    {
        var now = DateTime.UtcNow;
        var rules = provider.Rules.ToDictionary(rule => rule.Id, StringComparer.Ordinal);
        var analysis = new Analysis
        {
            UserId = userId,
            FileName = fileName,
            Language = provider.Language.Id,
            OriginalCode = source, // kept unchanged for ever; every refactoring starts from it
            SourceHash = SourceText.Hash(source),
            Status = result.Status == SourceStatus.SyntaxErrors ? AnalysisStatus.InvalidSource : AnalysisStatus.Completed,
            SourceStatus = result.Status,
            DiagnosticsJson = AnalysisMapper.WriteDiagnostics(result.Validation.Diagnostics),
            LineCount = SourceText.CountLines(source),
            DurationMs = durationMs,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        foreach (var finding in result.Findings)
        {
            analysis.CodeSmells.Add(AnalysisMapper.ToEntity(finding, rules[finding.RuleId], result.Validation.CompilationValid, now));
        }

        return analysis;
    }
}

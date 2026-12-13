using RefactorIQ.Common.Entities;
using RefactorIQ.Common.Enums;

namespace RefactorIQ.Tests.Integration.Support;

/// <summary>Builds valid entities for tests that talk to the database directly.</summary>
internal static class TestData
{
    public static User NewUser(string prefix = "db")
    {
        var name = $"{prefix}_{Guid.NewGuid():N}"[..(prefix.Length + 9)];
        return new User
        {
            UserName = name,
            NormalizedUserName = name.ToUpperInvariant(),
            Email = name + "@example.test",
            NormalizedEmail = (name + "@example.test").ToUpperInvariant(),
            PasswordHash = "not-a-real-hash",
            Role = UserRole.User,
            CreatedAtUtc = DateTime.UtcNow
        };
    }

    public static Analysis NewAnalysis(User user, string fileName = "File.cs", int smellCount = 1)
    {
        var now = DateTime.UtcNow;
        var analysis = new Analysis
        {
            User = user,
            FileName = fileName,
            Language = "csharp",
            OriginalCode = "class A { }",
            SourceHash = new string('0', 64),
            Status = AnalysisStatus.Completed,
            SourceStatus = SourceStatus.Valid,
            LineCount = 1,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        for (var index = 0; index < smellCount; index++)
        {
            analysis.CodeSmells.Add(NewSmell("RF001", spanStart: index * 10));
        }

        return analysis;
    }

    public static CodeSmell NewSmell(string ruleId, int spanStart, Severity severity = Severity.Low, bool autoFixable = true)
    {
        var now = DateTime.UtcNow;
        var smell = new CodeSmell
        {
            RuleId = ruleId,
            RuleName = "Test rule",
            Category = RuleCategory.Redundancy,
            Severity = severity,
            Description = "Test finding",
            MessageArgsJson = "{}",
            StartLine = 1,
            StartColumn = 1,
            EndLine = 1,
            EndColumn = 5,
            SpanStart = spanStart,
            SpanLength = 4,
            Snippet = "x == true",
            IsAutoFixable = autoFixable,
            Status = SmellStatus.Open,
            CreatedAtUtc = now
        };
        smell.Suggestions.Add(new RefactoringSuggestion
        {
            Kind = autoFixable ? SuggestionKind.Automatic : SuggestionKind.Manual,
            Description = "Test suggestion",
            OriginalSnippet = "x == true",
            SuggestedSnippet = "x",
            AppliedStatus = autoFixable ? RefactoringStatus.Pending : RefactoringStatus.Advisory,
            ValidationStatus = ValidationStatus.NotValidated,
            CreatedAtUtc = now
        });
        return smell;
    }
}

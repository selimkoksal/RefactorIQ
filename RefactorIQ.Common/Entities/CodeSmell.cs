using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Entities;

/// <summary>One occurrence of a rule violation in the original code of an analysis.</summary>
public class CodeSmell : BaseEntity
{
    public int AnalysisId { get; set; }
    public Analysis Analysis { get; set; } = null!;

    public string RuleId { get; set; } = string.Empty;
    public string RuleName { get; set; } = string.Empty;
    public RuleCategory Category { get; set; }
    public Severity Severity { get; set; }

    /// <summary>English description of this occurrence (the UI translates by rule id and arguments).</summary>
    public string Description { get; set; } = string.Empty;

    /// <summary>Message arguments as JSON, e.g. {"name":"Process","lines":"42"}.</summary>
    public string MessageArgsJson { get; set; } = "{}";

    // 1-based position in the original code, as shown to the user.
    public int StartLine { get; set; }
    public int StartColumn { get; set; }
    public int EndLine { get; set; }
    public int EndColumn { get; set; }

    // 0-based character span in the original code, used to address the finding precisely.
    public int SpanStart { get; set; }
    public int SpanLength { get; set; }

    public string Snippet { get; set; } = string.Empty;

    public bool IsAutoFixable { get; set; }

    /// <summary>Reason code explaining why no automatic fix is offered (null when fixable).</summary>
    public string? NotFixableReason { get; set; }

    public SmellStatus Status { get; set; } = SmellStatus.Open;

    public ICollection<RefactoringSuggestion> Suggestions { get; set; } = new List<RefactoringSuggestion>();
}

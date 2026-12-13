using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Entities;

/// <summary>One analysed source file together with its findings and refactoring state.</summary>
public class Analysis : BaseEntity
{
    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public string FileName { get; set; } = string.Empty;

    /// <summary>Programming language id, e.g. "csharp". Stored so new languages need no schema change.</summary>
    public string Language { get; set; } = string.Empty;

    /// <summary>The submitted source. Never modified after creation.</summary>
    public string OriginalCode { get; set; } = string.Empty;

    /// <summary>Result of the applied refactorings; null while nothing has been applied.</summary>
    public string? RefactoredCode { get; set; }

    /// <summary>SHA-256 of the original code; makes "same input" visible for the determinism demo.</summary>
    public string SourceHash { get; set; } = string.Empty;

    public AnalysisStatus Status { get; set; }
    public SourceStatus SourceStatus { get; set; }

    /// <summary>Compiler diagnostics serialised as JSON (only when the source has errors).</summary>
    public string? DiagnosticsJson { get; set; }

    public int LineCount { get; set; }
    public long DurationMs { get; set; }

    /// <summary>Number of the most recent apply operation; 0 means nothing is applied. Used by undo.</summary>
    public int CurrentBatch { get; set; }

    /// <summary>True when "apply all" ran to a fixed point in the current batch.</summary>
    public bool CleanupApplied { get; set; }

    /// <summary>Fixes applied in later fixed-point passes that have no finding row of their own.</summary>
    public int FollowUpFixCount { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    /// <summary>Optimistic concurrency token (PostgreSQL xmin). Changes on every update of the row.</summary>
    public uint Version { get; set; }

    public ICollection<CodeSmell> CodeSmells { get; set; } = new List<CodeSmell>();
}

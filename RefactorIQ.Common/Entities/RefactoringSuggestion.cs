using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Entities;

/// <summary>A proposed way to remove a code smell: an automatic rewrite or manual advice.</summary>
public class RefactoringSuggestion : BaseEntity
{
    public int CodeSmellId { get; set; }
    public CodeSmell CodeSmell { get; set; } = null!;

    public SuggestionKind Kind { get; set; }
    public string Description { get; set; } = string.Empty;

    public string? OriginalSnippet { get; set; }
    public string? SuggestedSnippet { get; set; }

    public RefactoringStatus AppliedStatus { get; set; }
    public ValidationStatus ValidationStatus { get; set; } = ValidationStatus.NotValidated;

    /// <summary>Reason code when the engine refused or rolled back the fix.</summary>
    public string? FailureReason { get; set; }

    /// <summary>The apply operation that applied this suggestion; undo reverts the latest batch.</summary>
    public int? AppliedBatch { get; set; }

    public DateTime? AppliedAtUtc { get; set; }
}

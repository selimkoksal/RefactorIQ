using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Entities;

public class User : BaseEntity
{
    public string UserName { get; set; } = string.Empty;

    /// <summary>Upper-cased (invariant) copy used for case-insensitive uniqueness.</summary>
    public string NormalizedUserName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;
    public string NormalizedEmail { get; set; } = string.Empty;

    /// <summary>Output of PasswordHasher. The plain password is never stored.</summary>
    public string PasswordHash { get; set; } = string.Empty;

    public UserRole Role { get; set; } = UserRole.User;
    public bool IsActive { get; set; } = true;

    /// <summary>True only for accounts created by the development seed; lets the reset script target demo data only.</summary>
    public bool IsDemoAccount { get; set; }

    public DateTime? LastLoginAtUtc { get; set; }

    public ICollection<Analysis> Analyses { get; set; } = new List<Analysis>();
    public ICollection<AuditLog> AuditLogs { get; set; } = new List<AuditLog>();
}

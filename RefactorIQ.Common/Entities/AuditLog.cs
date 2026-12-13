using RefactorIQ.Common.Enums;

namespace RefactorIQ.Common.Entities;

/// <summary>Immutable record of a security- or business-relevant event. Never contains secrets or source code.</summary>
public class AuditLog : BaseEntity
{
    public int? UserId { get; set; }
    public User? User { get; set; }

    /// <summary>Copied at write time so the entry stays readable if the user is removed.</summary>
    public string? UserName { get; set; }

    public AuditAction Action { get; set; }
    public string? EntityType { get; set; }
    public int? EntityId { get; set; }
    public bool Success { get; set; }
    public string? Message { get; set; }
    public string? IpAddress { get; set; }
    public string? TraceId { get; set; }
}

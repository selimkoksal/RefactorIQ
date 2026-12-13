namespace RefactorIQ.Common.Entities;

/// <summary>Common shape of every persisted entity: an identity key and a UTC creation time.</summary>
public abstract class BaseEntity
{
    public int Id { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

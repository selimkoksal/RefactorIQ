using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data.Configurations;

public class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.ToTable("AuditLogs");

        builder.HasKey(log => log.Id);
        builder.Property(log => log.UserName).HasMaxLength(254);
        builder.Property(log => log.Action).HasConversion<string>().HasMaxLength(32);
        builder.Property(log => log.EntityType).HasMaxLength(64);
        builder.Property(log => log.Message).HasMaxLength(500);
        builder.Property(log => log.IpAddress).HasMaxLength(64);
        builder.Property(log => log.TraceId).HasMaxLength(64);

        // The log outlives the user: the row stays, only the link is cleared (UserName keeps the name).
        builder.HasOne(log => log.User)
            .WithMany(user => user.AuditLogs)
            .HasForeignKey(log => log.UserId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(log => log.CreatedAtUtc);
        builder.HasIndex(log => log.Action);
    }
}

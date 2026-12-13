using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data.Configurations;

public class AnalysisConfiguration : IEntityTypeConfiguration<Analysis>
{
    public void Configure(EntityTypeBuilder<Analysis> builder)
    {
        builder.ToTable("Analyses");

        builder.HasKey(analysis => analysis.Id);
        builder.Property(analysis => analysis.FileName).IsRequired().HasMaxLength(200);
        // The language is plain data (e.g. "csharp"): a new language needs no schema change.
        builder.Property(analysis => analysis.Language).IsRequired().HasMaxLength(32);
        builder.Property(analysis => analysis.OriginalCode).IsRequired();
        builder.Property(analysis => analysis.SourceHash).IsRequired().HasMaxLength(64);
        builder.Property(analysis => analysis.Status).HasConversion<string>().HasMaxLength(32);
        builder.Property(analysis => analysis.SourceStatus).HasConversion<string>().HasMaxLength(32);
        builder.Property(analysis => analysis.DiagnosticsJson).HasColumnType("jsonb");

        // Optimistic concurrency: PostgreSQL changes the system column "xmin" on every update of a row.
        // EF Core adds "WHERE xmin = <value read earlier>" to UPDATE and DELETE; if another request
        // changed the row in the meantime, nothing is written and the caller receives HTTP 409.
        builder.Property(analysis => analysis.Version).IsRowVersion();

        // A user who still has analyses cannot be deleted by accident.
        builder.HasOne(analysis => analysis.User)
            .WithMany(user => user.Analyses)
            .HasForeignKey(analysis => analysis.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(analysis => new { analysis.UserId, analysis.CreatedAtUtc });
    }
}

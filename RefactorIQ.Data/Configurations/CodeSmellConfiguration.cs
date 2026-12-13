using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data.Configurations;

public class CodeSmellConfiguration : IEntityTypeConfiguration<CodeSmell>
{
    public void Configure(EntityTypeBuilder<CodeSmell> builder)
    {
        builder.ToTable("CodeSmells");

        builder.HasKey(smell => smell.Id);
        builder.Property(smell => smell.RuleId).IsRequired().HasMaxLength(16);
        builder.Property(smell => smell.RuleName).IsRequired().HasMaxLength(100);
        builder.Property(smell => smell.Category).HasConversion<string>().HasMaxLength(32);
        builder.Property(smell => smell.Severity).HasConversion<string>().HasMaxLength(16);
        builder.Property(smell => smell.Description).IsRequired().HasMaxLength(1000);
        builder.Property(smell => smell.MessageArgsJson).IsRequired().HasColumnType("jsonb");
        builder.Property(smell => smell.Snippet).IsRequired().HasMaxLength(500);
        builder.Property(smell => smell.NotFixableReason).HasMaxLength(64);
        builder.Property(smell => smell.Status).HasConversion<string>().HasMaxLength(16);

        // Findings belong to their analysis and disappear with it.
        builder.HasOne(smell => smell.Analysis)
            .WithMany(analysis => analysis.CodeSmells)
            .HasForeignKey(smell => smell.AnalysisId)
            .OnDelete(DeleteBehavior.Cascade);

        // One rule can report a given piece of code only once per analysis.
        builder.HasIndex(smell => new { smell.AnalysisId, smell.RuleId, smell.SpanStart, smell.SpanLength }).IsUnique();
    }
}

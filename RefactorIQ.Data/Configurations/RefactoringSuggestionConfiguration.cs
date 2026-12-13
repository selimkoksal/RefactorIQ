using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data.Configurations;

public class RefactoringSuggestionConfiguration : IEntityTypeConfiguration<RefactoringSuggestion>
{
    public void Configure(EntityTypeBuilder<RefactoringSuggestion> builder)
    {
        builder.ToTable("RefactoringSuggestions");

        builder.HasKey(suggestion => suggestion.Id);
        builder.Property(suggestion => suggestion.Kind).HasConversion<string>().HasMaxLength(16);
        builder.Property(suggestion => suggestion.Description).IsRequired().HasMaxLength(1000);
        builder.Property(suggestion => suggestion.OriginalSnippet).HasMaxLength(500);
        builder.Property(suggestion => suggestion.SuggestedSnippet).HasMaxLength(2000);
        builder.Property(suggestion => suggestion.AppliedStatus).HasConversion<string>().HasMaxLength(16);
        builder.Property(suggestion => suggestion.ValidationStatus).HasConversion<string>().HasMaxLength(16);
        builder.Property(suggestion => suggestion.FailureReason).HasMaxLength(64);

        builder.HasOne(suggestion => suggestion.CodeSmell)
            .WithMany(smell => smell.Suggestions)
            .HasForeignKey(suggestion => suggestion.CodeSmellId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

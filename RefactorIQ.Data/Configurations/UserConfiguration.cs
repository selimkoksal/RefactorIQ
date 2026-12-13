using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RefactorIQ.Common.Entities;

namespace RefactorIQ.Data.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("Users", table =>
            table.HasCheckConstraint("CK_Users_Role", "\"Role\" IN ('User', 'Admin')"));

        builder.HasKey(user => user.Id);
        builder.Property(user => user.UserName).IsRequired().HasMaxLength(50);
        builder.Property(user => user.NormalizedUserName).IsRequired().HasMaxLength(50);
        builder.Property(user => user.Email).IsRequired().HasMaxLength(254);
        builder.Property(user => user.NormalizedEmail).IsRequired().HasMaxLength(254);
        builder.Property(user => user.PasswordHash).IsRequired().HasMaxLength(500);
        // Enums are stored as readable text, not as numbers that silently change meaning when reordered.
        builder.Property(user => user.Role).HasConversion<string>().HasMaxLength(16);

        // Uniqueness is enforced by the database, so two simultaneous registrations cannot both succeed.
        builder.HasIndex(user => user.NormalizedUserName).IsUnique();
        builder.HasIndex(user => user.NormalizedEmail).IsUnique();
    }
}

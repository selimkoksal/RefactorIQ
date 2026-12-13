namespace RefactorIQ.Business.Interfaces;

public interface IDemoAccountSeeder
{
    /// <summary>Creates the demo administrator and demo user if they do not exist yet. Existing accounts are left alone.</summary>
    Task SeedAsync(string adminPassword, string demoPassword, CancellationToken cancellationToken);
}

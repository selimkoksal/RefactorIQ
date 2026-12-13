using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Languages.CSharp.Detectors;
using RefactorIQ.Tests.Support;
using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Engine;

/// <summary>Same input, same output: across runs, cultures and detector registration orders.</summary>
[Trait("Category", "Unit")]
public class DeterminismTests
{
    private static readonly string Source = Provider.Samples.Single(sample => sample.Name == "IdempotenceExample").Content
        + Provider.Samples.Single(sample => sample.Name == "MagicNumberExample").Content
        + Provider.Samples.Single(sample => sample.Name == "DeepNestingExample").Content.Replace("using System.Collections.Generic;", string.Empty);

    private static string Fingerprint(ILanguageProvider provider) =>
        JsonSerializer.Serialize(new
        {
            Analysis = provider.Analyzer.Analyze(Source, CancellationToken.None),
            Refactoring = provider.Refactorer.Refactor(new RefactoringRequest(Source, null), CancellationToken.None)
        });

    [Fact]
    public void Repeated_runs_give_identical_results()
    {
        var first = Fingerprint(Provider);

        Assert.Contains("RF001", first);
        Assert.All(Enumerable.Range(0, 5), _ => Assert.Equal(first, Fingerprint(Provider)));
    }

    [Fact]
    public void A_fresh_module_instance_gives_the_same_result()
    {
        Assert.Equal(Fingerprint(Provider), Fingerprint(CSharpTestHost.CreateProvider()));
    }

    [Theory]
    [InlineData("tr-TR")]
    [InlineData("de-DE")]
    [InlineData("ar-SA")]
    public void Machine_culture_does_not_change_the_result(string cultureName)
    {
        var expected = Fingerprint(Provider);
        var previous = (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture);
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(cultureName);

            Assert.Equal(expected, Fingerprint(CSharpTestHost.CreateProvider()));
        }
        finally
        {
            (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture) = previous;
        }
    }

    [Fact]
    public void Detector_registration_order_does_not_change_the_result()
    {
        var reversed = CSharpTestHost.CreateProvider(configureServices: services =>
        {
            foreach (var serviceType in new[] { typeof(ICodeSmellDetector), typeof(RefactorIQ.Languages.CSharp.Refactoring.IRefactoringRule) })
            {
                var registrations = services.Where(descriptor => descriptor.ServiceType == serviceType).ToList();
                foreach (var registration in registrations)
                {
                    services.Remove(registration);
                }

                foreach (var registration in Enumerable.Reverse(registrations))
                {
                    services.Add(registration);
                }
            }
        });

        Assert.Equal(Fingerprint(Provider), Fingerprint(reversed));
    }
}

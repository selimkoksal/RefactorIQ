using System.Reflection;
using RefactorIQ.Common.Analysis;

namespace RefactorIQ.Languages.CSharp.Samples;

/// <summary>Loads the demo sources of the repository's /Samples folder, which are embedded into this assembly.</summary>
public sealed class SampleCatalog
{
    private const string ResourcePrefix = "Samples.";

    private readonly Lazy<IReadOnlyList<CodeSample>> _samples = new(Load);

    public IReadOnlyList<CodeSample> Samples => _samples.Value;

    private static IReadOnlyList<CodeSample> Load()
    {
        var assembly = Assembly.GetExecutingAssembly();
        return assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(ResourcePrefix, StringComparison.Ordinal))
            .OrderBy(name => name, StringComparer.Ordinal)
            .Select(name =>
            {
                using var stream = assembly.GetManifestResourceStream(name)!;
                using var reader = new StreamReader(stream);
                var fileName = name[ResourcePrefix.Length..];
                return new CodeSample(Path.GetFileNameWithoutExtension(fileName), fileName, reader.ReadToEnd());
            })
            .ToList();
    }
}

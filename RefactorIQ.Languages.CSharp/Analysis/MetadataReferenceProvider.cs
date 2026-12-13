using Microsoft.CodeAnalysis;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Supplies the assemblies user code is compiled against: only the local .NET runtime itself.
/// The list is built once and cached (the references are immutable, so a singleton is safe).
/// </summary>
public sealed class MetadataReferenceProvider
{
    private readonly Lazy<IReadOnlyList<MetadataReference>> _references = new(LoadReferences);

    public IReadOnlyList<MetadataReference> References => _references.Value;

    private static IReadOnlyList<MetadataReference> LoadReferences()
    {
        // Only assemblies that live next to System.Private.CoreLib are used, so user code can never
        // bind against this application's own assemblies or third-party packages.
        var runtimeDirectory = Path.GetDirectoryName(typeof(object).Assembly.Location)!;
        var trustedAssemblies = (AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES") as string ?? string.Empty)
            .Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries);

        return trustedAssemblies
            .Where(path => string.Equals(Path.GetDirectoryName(path), runtimeDirectory, StringComparison.OrdinalIgnoreCase))
            .OrderBy(path => path, StringComparer.Ordinal) // fixed order keeps compilation deterministic
            .Select(path => (MetadataReference)MetadataReference.CreateFromFile(path))
            .ToList();
    }
}

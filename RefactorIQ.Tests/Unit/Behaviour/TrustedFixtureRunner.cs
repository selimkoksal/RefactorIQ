using System.Reflection;
using System.Runtime.Loader;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace RefactorIQ.Tests.Unit.Behaviour;

/// <summary>
/// Compiles and RUNS a piece of C#. This exists only in the test project and is only ever given
/// fixtures written by us. The application itself never emits or executes code (see the architecture tests).
/// </summary>
internal static class TrustedFixtureRunner
{
    private static readonly IReadOnlyList<MetadataReference> References =
        ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!)
        .Split(Path.PathSeparator)
        .Select(path => (MetadataReference)MetadataReference.CreateFromFile(path))
        .ToList();

    /// <summary>Runs <c>Fixture.Run()</c> of the given source and returns what it produced.</summary>
    public static string Run(string source)
    {
        var compilation = CSharpCompilation.Create(
            "TrustedFixture",
            [CSharpSyntaxTree.ParseText(source)],
            References,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));

        using var stream = new MemoryStream();
        var emitted = compilation.Emit(stream);
        Assert.True(emitted.Success, string.Join(Environment.NewLine, emitted.Diagnostics));

        var loadContext = new AssemblyLoadContext("TrustedFixture", isCollectible: true);
        try
        {
            stream.Position = 0;
            var method = loadContext.LoadFromStream(stream).GetType("Fixture")!.GetMethod("Run", BindingFlags.Public | BindingFlags.Static)!;
            return (string)method.Invoke(null, null)!;
        }
        finally
        {
            loadContext.Unload();
        }
    }
}

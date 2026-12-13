using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Text;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Errors;
using RefactorIQ.Common.Options;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Builds the Roslyn context for a piece of C# source: parse -> compilation -> semantic model.
/// The source is only analysed. It is never emitted to an assembly and never executed.
/// </summary>
public sealed class CSharpAnalysisContextFactory(MetadataReferenceProvider references, IOptions<AnalysisOptions> options)
{
    // The language version is pinned so the same input always produces the same tree,
    // regardless of which Roslyn version happens to be installed later.
    private static readonly CSharpParseOptions ParseOptions = new(LanguageVersion.CSharp14);

    // Mirrors the SDK's <ImplicitUsings>, so pasted modern C# compiles without its using directives.
    private static readonly SyntaxTree ImplicitUsings = CSharpSyntaxTree.ParseText(
        """
        global using System;
        global using System.Collections.Generic;
        global using System.IO;
        global using System.Linq;
        global using System.Threading;
        global using System.Threading.Tasks;
        """,
        ParseOptions);

    private readonly AnalysisOptions _options = options.Value;

    public CSharpAnalysisContext Create(string source, CancellationToken cancellationToken)
    {
        SourceNestingGuard.EnsureWithinLimit(source, _options.MaxBracketNesting);

        var tree = CSharpSyntaxTree.ParseText(SourceText.From(source), ParseOptions, cancellationToken: cancellationToken);
        var root = (CompilationUnitSyntax)tree.GetRoot(cancellationToken);
        EnsureWithinDepthLimit(root);

        // Top-level statements are only legal in an executable; everything else is compiled as a library.
        var outputKind = root.Members.OfType<GlobalStatementSyntax>().Any()
            ? OutputKind.ConsoleApplication
            : OutputKind.DynamicallyLinkedLibrary;

        var compilation = CSharpCompilation.Create(
            assemblyName: "RefactorIQ.UserCode",
            syntaxTrees: [tree, ImplicitUsings],
            references: references.References,
            options: new CSharpCompilationOptions(outputKind, allowUnsafe: true));

        return new CSharpAnalysisContext(tree, compilation, cancellationToken);
    }

    /// <summary>
    /// Creates the context for a transformed tree. The compilation is updated instead of rebuilt,
    /// and syntax annotations on the new root are preserved (a re-parse from text would drop them).
    /// </summary>
    public CSharpAnalysisContext WithRoot(CSharpAnalysisContext current, SyntaxNode newRoot)
    {
        var newTree = current.Tree.WithRootAndOptions(newRoot, current.Tree.Options);
        var newCompilation = current.Compilation.ReplaceSyntaxTree(current.Tree, newTree);
        return new CSharpAnalysisContext(newTree, newCompilation, current.CancellationToken);
    }

    /// <summary>Parses text with the same pinned options (used for the structural round-trip check).</summary>
    public static SyntaxTree Parse(string source, CancellationToken cancellationToken) =>
        CSharpSyntaxTree.ParseText(SourceText.From(source), ParseOptions, cancellationToken: cancellationToken);

    /// <summary>
    /// Rejects pathologically nested input before any recursive walker touches it.
    /// The traversal uses an explicit stack, so the check itself cannot overflow the call stack.
    /// </summary>
    private void EnsureWithinDepthLimit(SyntaxNode root)
    {
        var pending = new Stack<(SyntaxNode Node, int Depth)>();
        pending.Push((root, 1));
        while (pending.Count > 0)
        {
            var (node, depth) = pending.Pop();
            if (depth > _options.MaxSyntaxDepth)
            {
                throw new SourceTooComplexException();
            }

            foreach (var child in node.ChildNodes())
            {
                pending.Push((child, depth + 1));
            }
        }
    }
}

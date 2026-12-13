using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Text;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// Translates Roslyn types into the language-agnostic models of RefactorIQ.Common.
/// This is the boundary that keeps Roslyn out of the rest of the application.
/// </summary>
internal static class RoslynMapper
{
    private const int MaxSnippetLength = 500;

    public static SourceLocation ToLocation(SyntaxTree tree, TextSpan span)
    {
        var lineSpan = tree.GetLineSpan(span);
        // Roslyn positions are 0-based; editors and users count from 1.
        return new SourceLocation(
            lineSpan.StartLinePosition.Line + 1,
            lineSpan.StartLinePosition.Character + 1,
            lineSpan.EndLinePosition.Line + 1,
            lineSpan.EndLinePosition.Character + 1,
            span.Start,
            span.Length);
    }

    public static SourceDiagnostic ToDiagnostic(Diagnostic diagnostic)
    {
        var tree = diagnostic.Location.SourceTree;
        var location = tree is null
            ? new SourceLocation(1, 1, 1, 1, 0, 0)
            : ToLocation(tree, diagnostic.Location.SourceSpan);

        // InvariantCulture keeps compiler messages identical on every machine (determinism).
        return new SourceDiagnostic(
            diagnostic.Id,
            diagnostic.GetMessage(CultureInfo.InvariantCulture),
            DiagnosticLevel.Error,
            location);
    }

    public static string ToSnippet(SyntaxTree tree, TextSpan span)
    {
        var text = tree.GetText().ToString(span);
        return text.Length <= MaxSnippetLength ? text : text[..MaxSnippetLength];
    }
}

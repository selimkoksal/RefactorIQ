using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp.Analysis;

namespace RefactorIQ.Languages.CSharp.Detectors;

/// <summary>RF005 - reports declarations that take more parameters than the configured limit.</summary>
public sealed class LongParameterListDetector(IOptions<AnalysisOptions> options) : ICodeSmellDetector
{
    private readonly int _limit = options.Value.MaxParameters;

    public RuleDescriptor Rule => new(
        Id: "RF005",
        Name: "Long Parameter List",
        Category: RuleCategory.Complexity,
        Severity: Severity.Medium,
        Description: "A method, constructor, local function or delegate declares more parameters than the configured limit.",
        Rationale: "Many parameters are hard to remember, easy to pass in the wrong order and usually signal a missing concept.",
        Suggestion: "Apply Introduce Parameter Object: group related parameters into a small class or record.",
        SupportsAutoFix: false,
        DetectionCriteria: "Counts declared parameters. Overrides, explicit interface implementations and extern methods are skipped because their signature is dictated elsewhere.",
        SafetyConditions: [],
        ExampleBefore: "void CreateUser(string name, string email, string city, string street, int zip) { }",
        ExampleAfter: "void CreateUser(UserProfile profile) { }",
        Parameters: new Dictionary<string, string> { ["maxParameters"] = _limit.ToString(CultureInfo.InvariantCulture) });

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var node in context.Root.DescendantNodes())
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            var (name, parameters) = node switch
            {
                MethodDeclarationSyntax method when !HasFixedSignature(method) => (method.Identifier.ValueText, method.ParameterList),
                ConstructorDeclarationSyntax constructor => (constructor.Identifier.ValueText, constructor.ParameterList),
                LocalFunctionStatementSyntax localFunction => (localFunction.Identifier.ValueText, localFunction.ParameterList),
                DelegateDeclarationSyntax @delegate => (@delegate.Identifier.ValueText, @delegate.ParameterList),
                _ => (string.Empty, null)
            };

            if (parameters is null || parameters.Parameters.Count <= _limit)
            {
                continue;
            }

            var args = new Dictionary<string, string>
            {
                ["name"] = name,
                ["count"] = parameters.Parameters.Count.ToString(CultureInfo.InvariantCulture),
                ["limit"] = _limit.ToString(CultureInfo.InvariantCulture)
            };
            smells.Add(new DetectedSmell(
                node,
                parameters.Span,
                $"'{name}' takes {args["count"]} parameters (limit: {args["limit"]}).",
                args,
                FixDecision.Manual));
        }

        return smells;
    }

    /// <summary>The author of an override or interface implementation cannot shorten the signature.</summary>
    private static bool HasFixedSignature(MethodDeclarationSyntax method) =>
        method.ExplicitInterfaceSpecifier is not null
        || method.Modifiers.Any(SyntaxKind.OverrideKeyword)
        || method.Modifiers.Any(SyntaxKind.ExternKeyword);
}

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

/// <summary>RF006 - reports numeric literals whose meaning is not explained by a name.</summary>
public sealed class MagicNumberDetector(IOptions<AnalysisOptions> options) : ICodeSmellDetector
{
    private readonly double[] _allowedValues = options.Value.MagicNumberAllowedValues;

    public RuleDescriptor Rule => new(
        Id: "RF006",
        Name: "Magic Number",
        Category: RuleCategory.Maintainability,
        Severity: Severity.Low,
        Description: "A numeric literal is used directly in logic without a name that explains what it means.",
        Rationale: "The reader cannot tell why the value was chosen, and the same number tends to be repeated and changed inconsistently.",
        Suggestion: "Apply Introduce Named Constant: declare a const with a descriptive name and use it instead.",
        SupportsAutoFix: false,
        DetectionCriteria: "Numeric literals inside expressions. Not reported: the allowed values, const and static readonly declarations, enum members, attribute arguments, default parameter values, a literal that is the whole initializer of a variable, field or property, and GetHashCode bodies.",
        SafetyConditions: [],
        ExampleBefore: "if (age > 65) { price = price * 0.8; }",
        ExampleAfter: "const int RetirementAge = 65;\nconst double SeniorDiscountRate = 0.8;\nif (age > RetirementAge) { price = price * SeniorDiscountRate; }",
        Parameters: new Dictionary<string, string>
        {
            ["allowedValues"] = string.Join(", ", _allowedValues.Select(value => value.ToString(CultureInfo.InvariantCulture)))
        });

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var literal in context.Root.DescendantNodes().OfType<LiteralExpressionSyntax>())
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            if (!literal.IsKind(SyntaxKind.NumericLiteralExpression))
            {
                continue;
            }

            // "-5" is a unary minus applied to the literal 5; treat both together as one number.
            var isNegated = literal.Parent is PrefixUnaryExpressionSyntax parent && parent.IsKind(SyntaxKind.UnaryMinusExpression);
            ExpressionSyntax number = isNegated ? (ExpressionSyntax)literal.Parent! : literal;
            var value = Convert.ToDouble(literal.Token.Value, CultureInfo.InvariantCulture) * (isNegated ? -1 : 1);

            if (_allowedValues.Contains(value) || IsSelfExplainingContext(number))
            {
                continue;
            }

            var args = new Dictionary<string, string> { ["value"] = number.ToString() };
            smells.Add(new DetectedSmell(
                number,
                number.Span,
                $"The number {args["value"]} has no name explaining its meaning.",
                args,
                FixDecision.Manual));
        }

        return smells;
    }

    /// <summary>Contexts where the surrounding declaration already gives the number a name or a fixed meaning.</summary>
    private static bool IsSelfExplainingContext(ExpressionSyntax number)
    {
        // "int timeout = 30;" - the variable name is the explanation.
        if (number.Parent is EqualsValueClauseSyntax { Parent: VariableDeclaratorSyntax or PropertyDeclarationSyntax })
        {
            return true;
        }

        foreach (var ancestor in number.Ancestors())
        {
            switch (ancestor)
            {
                case EnumMemberDeclarationSyntax:
                case AttributeSyntax:
                case ParameterSyntax:
                    return true;
                case LocalDeclarationStatementSyntax local when local.Modifiers.Any(SyntaxKind.ConstKeyword):
                    return true;
                case FieldDeclarationSyntax field when field.Modifiers.Any(SyntaxKind.ConstKeyword)
                    || (field.Modifiers.Any(SyntaxKind.StaticKeyword) && field.Modifiers.Any(SyntaxKind.ReadOnlyKeyword)):
                    return true;
                case MethodDeclarationSyntax { Identifier.ValueText: "GetHashCode" }:
                    return true;
            }
        }

        return false;
    }
}

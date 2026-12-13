using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Text;
using Microsoft.Extensions.Options;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Enums;
using RefactorIQ.Common.Options;
using RefactorIQ.Languages.CSharp.Analysis;

namespace RefactorIQ.Languages.CSharp.Detectors;

/// <summary>RF007 - reports control-flow statements nested deeper than the configured limit.</summary>
public sealed class DeepNestingDetector(IOptions<AnalysisOptions> options) : ICodeSmellDetector
{
    private const string TopLevelName = "top-level statements";

    private readonly int _limit = options.Value.MaxNestingDepth;

    public RuleDescriptor Rule => new(
        Id: "RF007",
        Name: "Deep Nesting",
        Category: RuleCategory.Complexity,
        Severity: Severity.Medium,
        Description: "Conditions and loops are nested deeper than the configured limit.",
        Rationale: "Every nesting level adds a condition the reader must keep in mind; deeply nested code hides the main path.",
        Suggestion: "Use guard clauses with early return, or apply Extract Method to the inner block.",
        SupportsAutoFix: false,
        DetectionCriteria: "Depth increases for if, for, foreach, while, do, switch and try. An 'else if' continues the same level. Local functions and top-level statements are measured on their own. The statement that first exceeds the limit is reported once.",
        SafetyConditions: [],
        ExampleBefore: "if (order != null)\n{\n    if (order.IsPaid)\n    {\n        foreach (var item in order.Items)\n        {\n            if (item.InStock) { Ship(item); }\n        }\n    }\n}",
        ExampleAfter: "if (order == null || !order.IsPaid) { return; }\nforeach (var item in order.Items)\n{\n    if (item.InStock) { Ship(item); }\n}",
        Parameters: new Dictionary<string, string> { ["maxDepth"] = _limit.ToString(CultureInfo.InvariantCulture) });

    public IReadOnlyList<DetectedSmell> Detect(CSharpAnalysisContext context)
    {
        var smells = new List<DetectedSmell>();
        foreach (var node in context.Root.DescendantNodes())
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            // Top-level statements have no method around them: each one is measured like a method body.
            var method = node is GlobalStatementSyntax global
                ? new MethodLikeDeclaration(TopLevelName, global.GetFirstToken(), global.Statement)
                : MethodLikeDeclaration.TryCreate(node);
            if (method is not { Body: not null })
            {
                continue;
            }

            // A fresh walker per method keeps the detector itself stateless (it is a singleton).
            var walker = new NestingWalker(_limit);
            walker.Visit(method.Body);

            foreach (var (statement, depth) in walker.TooDeepStatements)
            {
                var args = new Dictionary<string, string>
                {
                    ["name"] = method.Name,
                    ["depth"] = depth.ToString(CultureInfo.InvariantCulture),
                    ["limit"] = _limit.ToString(CultureInfo.InvariantCulture)
                };
                smells.Add(new DetectedSmell(
                    statement,
                    HeaderSpan(statement),
                    $"Code is nested {args["depth"]} levels deep in '{method.Name}' (limit: {args["limit"]}).",
                    args,
                    FixDecision.Manual));
            }
        }

        return smells;
    }

    /// <summary>Highlights only the statement header (e.g. "if (x > 0)"), not its whole body.</summary>
    private static TextSpan HeaderSpan(StatementSyntax statement)
    {
        var headerEnd = statement switch
        {
            IfStatementSyntax @if => @if.CloseParenToken.Span.End,
            ForStatementSyntax @for => @for.CloseParenToken.Span.End,
            CommonForEachStatementSyntax @foreach => @foreach.CloseParenToken.Span.End,
            WhileStatementSyntax @while => @while.CloseParenToken.Span.End,
            SwitchStatementSyntax @switch => @switch.OpenBraceToken.GetPreviousToken().Span.End,
            _ => statement.GetFirstToken().Span.End // do, try
        };
        return TextSpan.FromBounds(statement.SpanStart, headerEnd);
    }

    private sealed class NestingWalker(int limit) : CSharpSyntaxWalker
    {
        private int _depth;
        private int _deepestInRegion;

        public List<(StatementSyntax Statement, int Depth)> TooDeepStatements { get; } = [];

        public override void VisitIfStatement(IfStatementSyntax node)
        {
            // "else if" is another branch of the same decision, not a deeper level.
            if (node.Parent is ElseClauseSyntax)
            {
                base.VisitIfStatement(node);
            }
            else
            {
                Nest(node, () => base.VisitIfStatement(node));
            }
        }

        public override void VisitForStatement(ForStatementSyntax node) => Nest(node, () => base.VisitForStatement(node));
        public override void VisitForEachStatement(ForEachStatementSyntax node) => Nest(node, () => base.VisitForEachStatement(node));
        public override void VisitForEachVariableStatement(ForEachVariableStatementSyntax node) => Nest(node, () => base.VisitForEachVariableStatement(node));
        public override void VisitWhileStatement(WhileStatementSyntax node) => Nest(node, () => base.VisitWhileStatement(node));
        public override void VisitDoStatement(DoStatementSyntax node) => Nest(node, () => base.VisitDoStatement(node));
        public override void VisitSwitchStatement(SwitchStatementSyntax node) => Nest(node, () => base.VisitSwitchStatement(node));
        public override void VisitTryStatement(TryStatementSyntax node) => Nest(node, () => base.VisitTryStatement(node));

        public override void VisitLocalFunctionStatement(LocalFunctionStatementSyntax node)
        {
            // Not visited here: a local function is analysed as a method of its own, starting at depth 0.
        }

        private void Nest(StatementSyntax statement, Action visitChildren)
        {
            _depth++;
            if (_depth == limit + 1)
            {
                // First statement beyond the limit: report it once, with the deepest level found inside it.
                var index = TooDeepStatements.Count;
                TooDeepStatements.Add((statement, _depth));
                _deepestInRegion = _depth;
                visitChildren();
                TooDeepStatements[index] = (statement, _deepestInRegion);
            }
            else
            {
                _deepestInRegion = Math.Max(_deepestInRegion, _depth);
                visitChildren();
            }

            _depth--;
        }
    }
}

using RefactorIQ.Common.Errors;

namespace RefactorIQ.Languages.CSharp.Analysis;

/// <summary>
/// First line of defence against input that would exhaust the parser's stack: before Roslyn sees the
/// text, count how deeply brackets are nested and reject absurd values.
/// This is deliberately a plain character count, not a parser: it must be cheap, must not recurse and must
/// not depend on Roslyn (whose lexer itself recurses on nested interpolated strings). Brackets inside
/// strings and comments are counted too, which is why the limit is far above anything real code reaches;
/// the precise check on the real syntax tree (MaxSyntaxDepth) follows after parsing.
/// It only decides "analyse or refuse" - it never analyses or changes code.
/// </summary>
internal static class SourceNestingGuard
{
    public static void EnsureWithinLimit(string source, int maxBracketNesting)
    {
        var brackets = 0; // ( [ {
        var angles = 0;   // < > of nested generic types

        foreach (var character in source)
        {
            switch (character)
            {
                case '(' or '[' or '{':
                    brackets++;
                    break;
                case ')' or ']' or '}':
                    brackets = Math.Max(0, brackets - 1);
                    break;
                case '<':
                    angles++;
                    break;
                case '>':
                    angles = Math.Max(0, angles - 1);
                    break;
                case ';':
                    // A type name never spans statements, so "a < b; c < d; ..." does not add up.
                    angles = 0;
                    break;
            }

            if (brackets > maxBracketNesting || angles > maxBracketNesting)
            {
                throw new SourceTooComplexException();
            }
        }
    }
}

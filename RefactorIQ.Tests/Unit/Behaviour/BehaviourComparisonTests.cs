using static RefactorIQ.Tests.Support.CSharpTestHost;

namespace RefactorIQ.Tests.Unit.Behaviour;

/// <summary>
/// Extra evidence on top of the static checks: for fixtures we wrote ourselves, the original and the
/// refactored code are executed with every input combination and must behave identically
/// (same results, same number and order of side effects). This is a test, not a proof.
/// </summary>
[Trait("Category", "Unit")]
public class BehaviourComparisonTests
{
    private const string Fixture = """
        using System.Collections.Generic;
        using System.Text;

        public static class Fixture
        {
            private static readonly StringBuilder Trace = new();

            private static bool Probe(string name, bool value)
            {
                Trace.Append(name);
                return value;
            }

            private static bool Comparisons(bool a, bool b) =>
                (a == true) != (b == false) || Probe("c", a) == false && Probe("d", b) != false;

            private static bool Negations(bool a, bool b) =>
                !!a ? !!!Probe("n", b) : !(!(a || Probe("m", b)));

            private static bool IfElse(bool a, bool b)
            {
                if (Probe("i", a) && b == true)
                {
                    return false;
                }
                else
                {
                    return true;
                }
            }

            private static bool Nested(bool a, bool b)
            {
                if (!(a == false) == !!Probe("x", b)) return true; else return false;
            }

            private static bool Precedence(bool a, bool b) =>
                a ^ b == false | (a & b) == true || (a ? b : a) != true;

            public static string Run()
            {
                Trace.Clear();
                foreach (var a in new[] { false, true })
                {
                    foreach (var b in new[] { false, true })
                    {
                        Trace.Append('[').Append(a).Append(b).Append(':');
                        Trace.Append(Comparisons(a, b)).Append(',');
                        Trace.Append(Negations(a, b)).Append(',');
                        Trace.Append(IfElse(a, b)).Append(',');
                        Trace.Append(Nested(a, b)).Append(',');
                        Trace.Append(Precedence(a, b)).Append(']');
                    }
                }

                return Trace.ToString();
            }
        }
        """;

    [Fact]
    public void Refactored_fixture_behaves_exactly_like_the_original_for_every_input()
    {
        var outcome = RefactorAll(Fixture);

        // Guard against a vacuous test: the fixture really was rewritten, and nothing fixable is left.
        Assert.True(outcome.Changed);
        Assert.True(outcome.Fixes.Count(fix => fix.Status == RefactorIQ.Common.Enums.FixStatus.Applied) >= 12);
        Assert.DoesNotContain(Analyze(outcome.RefactoredSource).Findings, finding => finding.IsAutoFixable);

        Assert.Equal(TrustedFixtureRunner.Run(Fixture), TrustedFixtureRunner.Run(outcome.RefactoredSource));
    }

    [Fact]
    public void Comparison_detects_a_real_behaviour_change()
    {
        // Sanity check of the method itself: a deliberately wrong "refactoring" must produce a different trace.
        var broken = Fixture.Replace("return false;", "return true;");

        Assert.NotEqual(TrustedFixtureRunner.Run(Fixture), TrustedFixtureRunner.Run(broken));
    }
}

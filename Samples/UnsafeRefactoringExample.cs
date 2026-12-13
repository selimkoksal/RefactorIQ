using System;
using System.Linq.Expressions;
using System.Runtime.CompilerServices;

// Every method below matches a smell pattern, but the automatic fix is NOT safe.
// RefactorIQ reports these findings with a reason and leaves the code untouched.
public class UnsafeCases
{
    // bool? has three states: "== true" also answers "is it null?".
    public bool IsConfirmed(bool? confirmed)
    {
        return confirmed == true;
    }

    // dynamic is bound at run time; the compiler cannot verify the rewrite.
    public bool IsSet(dynamic value)
    {
        return value == true;
    }

    // Switch declares its own == operator, which may do anything.
    public bool IsOn(Switch power)
    {
        return power == true;
    }

    // Level converts itself to bool through a user-defined conversion.
    public bool IsHigh(Level level)
    {
        return !!level;
    }

    // The lambda becomes an expression tree: its exact shape is data.
    public Expression<Func<bool, bool>> BuildFilter()
    {
        return isActive => isActive == true;
    }

    // The comment inside the expression would be lost.
    public bool IsReady(bool ready)
    {
        return ready /* checked by the caller */ == true;
    }

    // The source text of the argument is captured by the callee.
    public string Explain(bool enabled)
    {
        return Describe(enabled == true);
    }

    // The method returns object: "return true" boxes a literal.
    public object AsObject(bool flag)
    {
        if (flag)
        {
            return true;
        }
        else
        {
            return false;
        }
    }

    private static string Describe(bool condition, [CallerArgumentExpression(nameof(condition))] string text = "")
    {
        return text + " = " + condition;
    }
}

public class Switch
{
    public static bool operator ==(Switch left, bool right) => left is not null && right;
    public static bool operator !=(Switch left, bool right) => !(left == right);
    public override bool Equals(object? obj) => ReferenceEquals(this, obj);
    public override int GetHashCode() => 0;
}

public class Level
{
    public static implicit operator bool(Level level) => level is not null;
}

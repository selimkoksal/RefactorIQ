using System;
using System.Collections.Generic;
using System.Text;

// Teaching sample for the rules RF008-RF012.
// Most methods show a smell that RefactorIQ removes automatically.
// The methods marked "reported only" show the same smell in a place where the
// fix cannot be proven safe: RefactorIQ explains why and leaves the code alone.
// Note the third using directive: nothing in this file needs System.Text (RF011).
public class OrderProcessor
{
    private readonly List<string> history = new List<string>();

    // RF008 Unused Local Variable: "retries" is never read and its value is a constant.
    public int CountItems(int[] items)
    {
        int retries = 0;
        return items.Length;
    }

    // RF008, reported only: DateTime.Now is a call. Removing the line would remove the call.
    public int CountNames(string[] names)
    {
        var started = DateTime.Now;
        return names.Length;
    }

    // RF009 Redundant Else: the if-branch always throws, so the else adds only indentation.
    public string Register(string name)
    {
        if (name == null)
        {
            throw new ArgumentNullException(nameof(name));
        }
        else
        {
            history.Add(name);
            return name.Trim();
        }
    }

    // RF009, reported only: an "else if" chain cannot be unfolded line by line.
    public int Compare(int left, int right)
    {
        if (left < right)
        {
            return -1;
        }
        else if (left > right)
        {
            return 1;
        }

        return 0;
    }

    // RF010 Redundant Cast: both values already have the type they are cast to.
    public long Total(int count, long price)
    {
        return (int)count * (long)price;
    }

    // RF010, reported only: the cast copies the struct, so Next() changes the copy and not "counter".
    public int Peek(Counter counter)
    {
        return ((Counter)counter).Next() + counter.Value;
    }

    // RF012 Redundant Parentheses: no operator competes with these expressions.
    public bool IsLarge(int count, int limit)
    {
        var over = (count > limit);
        return (over);
    }

    // All together: RF001, RF008, RF009, RF010 and RF012 in one method.
    public int Discount(bool isMember, int price)
    {
        bool copy = isMember;
        if ((isMember == true))
        {
            return (int)price - 1;
        }
        else
        {
            history.Add("full price");
            return (price);
        }
    }
}

public struct Counter
{
    public int Value;

    public int Next()
    {
        Value++;
        return Value;
    }
}

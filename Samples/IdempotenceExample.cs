public class AccessRules
{
    // Needs two passes: the comparison becomes a negation, which then forms a double negation.
    public bool IsLocked(bool isLocked)
    {
        return !(isLocked == false);
    }

    // Two smells overlap: a redundant comparison inside a redundant if-else.
    public bool IsMember(bool hasCard, bool isExpired)
    {
        if (hasCard == true && !!(isExpired == false))
        {
            return true;
        }
        else
        {
            return false;
        }
    }

    // Swapped branches: the result is the negated condition.
    public bool IsGuest(bool isRegistered)
    {
        if (isRegistered != false)
            return false;
        else
            return true;
    }
}

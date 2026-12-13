public class AccountPolicy
{
    public bool CanLogin(bool isActive, bool isLocked)
    {
        return isActive == true && isLocked == false;
    }

    public bool NeedsVerification(bool emailConfirmed)
    {
        return emailConfirmed != true;
    }

    public string Describe(bool isPremium)
    {
        if (true == isPremium)
        {
            return "Premium";
        }

        return "Standard";
    }

    public bool HasAccess(bool isAdmin, bool isOwner)
    {
        return (isAdmin || isOwner) == true;
    }
}

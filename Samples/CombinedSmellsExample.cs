public class CustomerService
{
    public bool IsCustomerActive(bool isActive)
    {
        if (isActive == true)
        {
            return true;
        }
        else
        {
            return false;
        }
    }

    public bool CanPurchase(bool hasPermission)
    {
        return !!hasPermission;
    }
}

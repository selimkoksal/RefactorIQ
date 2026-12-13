public class OrderValidator
{
    public bool IsValid(int quantity)
    {
        if (quantity > 0)
        {
            return true;
        }
        else
        {
            return false;
        }
    }

    public bool IsEmpty(int itemCount)
    {
        if (itemCount > 0)
            return false;
        else
            return true;
    }

    public bool CanShip(bool isPaid, bool inStock)
    {
        if (isPaid && inStock) return true; else return false;
    }
}

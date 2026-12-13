using System.Collections.Generic;
using System.Linq;

public class Basket
{
    private const decimal FreeShippingThreshold = 500m;
    private readonly List<decimal> _prices = new();

    public void Add(decimal price)
    {
        _prices.Add(price);
    }

    public bool IsEmpty()
    {
        return _prices.Count == 0;
    }

    public decimal Total()
    {
        return _prices.Sum();
    }

    public bool HasFreeShipping()
    {
        return Total() >= FreeShippingThreshold;
    }
}

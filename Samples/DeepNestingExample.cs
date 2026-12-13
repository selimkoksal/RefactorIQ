using System.Collections.Generic;

public class ShipmentPlanner
{
    public int CountShippable(List<List<int>> warehouses, bool isOpen)
    {
        var count = 0;
        if (isOpen)
        {
            foreach (var shelf in warehouses)
            {
                if (shelf.Count > 0)
                {
                    foreach (var stock in shelf)
                    {
                        if (stock > 0)
                        {
                            count++;
                        }
                    }
                }
            }
        }

        return count;
    }
}

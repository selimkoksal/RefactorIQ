public class TicketPricing
{
    private const int ChildAgeLimit = 12;

    public decimal Calculate(int age, decimal basePrice)
    {
        if (age < ChildAgeLimit)
        {
            return basePrice / 2;
        }

        if (age > 65)
        {
            return basePrice * 0.8m;
        }

        return basePrice + 15;
    }

    public bool IsWeekendSurcharge(int dayOfWeek)
    {
        return dayOfWeek == 6 || dayOfWeek == 7;
    }
}

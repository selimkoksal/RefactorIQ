using System.Collections.Generic;
using System.Text;

public class InvoicePrinter
{
    public string Print(string customer, List<decimal> prices)
    {
        var builder = new StringBuilder();
        builder.AppendLine("INVOICE");
        builder.AppendLine("=======");
        builder.Append("Customer: ");
        builder.AppendLine(customer);
        builder.AppendLine();

        decimal subtotal = 0;
        var lineNumber = 0;
        foreach (var price in prices)
        {
            lineNumber++;
            builder.Append(lineNumber);
            builder.Append(". ");
            builder.Append(price);
            builder.AppendLine();
            subtotal += price;
        }

        builder.AppendLine("-------");
        builder.Append("Subtotal: ");
        builder.Append(subtotal);
        builder.AppendLine();

        var taxRate = 0.2m;
        var tax = subtotal * taxRate;
        builder.Append("Tax: ");
        builder.Append(tax);
        builder.AppendLine();

        var shipping = 0m;
        if (subtotal < 500)
        {
            shipping = 49.9m;
        }

        builder.Append("Shipping: ");
        builder.Append(shipping);
        builder.AppendLine();

        var total = subtotal + tax + shipping;
        builder.AppendLine("=======");
        builder.Append("TOTAL: ");
        builder.Append(total);
        builder.AppendLine();
        builder.AppendLine("Thank you for your purchase.");

        return builder.ToString();
    }
}

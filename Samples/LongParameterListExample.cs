public class CustomerRegistration
{
    public string Register(string firstName, string lastName, string email, string city, string street, int postalCode)
    {
        return firstName + " " + lastName + " <" + email + "> " + street + ", " + postalCode + " " + city;
    }

    public string RegisterShort(string firstName, string lastName, string email, string city)
    {
        return firstName + " " + lastName + " <" + email + "> " + city;
    }
}

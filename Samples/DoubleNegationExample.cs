public class FeatureToggle
{
    public bool IsEnabled(bool flag)
    {
        return !!flag;
    }

    public bool IsDisabled(bool flag)
    {
        return !!!flag;
    }

    public bool IsVisible(bool isHidden, bool isDeleted)
    {
        return !(!(isHidden || isDeleted));
    }
}

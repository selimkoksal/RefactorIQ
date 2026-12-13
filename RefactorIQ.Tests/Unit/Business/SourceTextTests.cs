using RefactorIQ.Business.Mapping;
using RefactorIQ.Common.Analysis;
using RefactorIQ.Common.Errors;

namespace RefactorIQ.Tests.Unit.Business;

[Trait("Category", "Unit")]
public class SourceTextTests
{
    private static readonly LanguageDescriptor CSharp = new("csharp", "C#", "csharp", [".cs"]);

    [Theory]
    [InlineData("Order.cs", "Order.cs")]
    [InlineData("  Order.CS  ", "Order.CS")]
    [InlineData(null, "Untitled.cs")]
    [InlineData("   ", "Untitled.cs")]
    [InlineData("C:\\temp\\Order.cs", "Order.cs")]
    [InlineData("../../etc/Order.cs", "Order.cs")]
    [InlineData("My File (v2)-final_1.cs", "My File (v2)-final_1.cs")]
    [InlineData("a<b>:c\"d|e?.cs", "a_b__c_d_e_.cs")]
    [InlineData("Şiparişİşlemi.cs", "Şiparişİşlemi.cs")]
    public void File_name_becomes_a_safe_display_name(string? input, string expected) =>
        Assert.Equal(expected, SourceText.NormalizeFileName(input, CSharp));

    [Theory]
    [InlineData("Order.txt")]
    [InlineData("Order.cs.exe")]
    [InlineData("Order")]
    [InlineData(".cs")]
    [InlineData("folder/")]
    public void File_name_with_another_extension_is_refused(string input)
    {
        var exception = Assert.Throws<RequestValidationException>(() => SourceText.NormalizeFileName(input, CSharp));

        Assert.Equal(ErrorCodes.InvalidFileName, exception.Code);
    }

    [Fact]
    public void Overlong_file_name_is_refused() =>
        Assert.Throws<RequestValidationException>(() => SourceText.NormalizeFileName(new string('a', 198) + ".cs", CSharp));

    [Fact]
    public void Hash_is_sha256_in_lower_case_hex_and_depends_on_every_character()
    {
        Assert.Equal("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", SourceText.Hash("abc"));
        Assert.NotEqual(SourceText.Hash("a\r\nb"), SourceText.Hash("a\nb"));
    }

    [Theory]
    [InlineData("", 0)]
    [InlineData("a", 1)]
    [InlineData("a\n", 2)]
    [InlineData("a\r\nb\r\nc", 3)]
    public void Lines_are_counted_like_an_editor_does(string text, int expected) =>
        Assert.Equal(expected, SourceText.CountLines(text));
}

using System.Net;
using System.Text.RegularExpressions;

namespace BlueDental.Labo;

/// <summary>
/// Yêu cầu is rich text (P1211): an editor left empty still sends markup such
/// as "&lt;p&gt;&lt;br&gt;&lt;/p&gt;", so "written" means some character
/// survives once the tags are gone and the entities read as text.
/// </summary>
public static partial class LaboRichText
{
    public static bool HasText(string? html)
    {
        if (string.IsNullOrWhiteSpace(html))
            return false;
        var text = WebUtility.HtmlDecode(Tag().Replace(html, " "));
        // HtmlDecode turns &nbsp; into U+00A0, which string.IsNullOrWhiteSpace counts as white space.
        return !string.IsNullOrWhiteSpace(text);
    }

    [GeneratedRegex("<[^>]*>", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    private static partial Regex Tag();
}

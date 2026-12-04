using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace BlueDental;

/// <summary>
/// Turns what somebody typed into a search box into the terms a row has to
/// match.
///
/// Neither the whitespace around what they typed nor the case they happened to
/// use is part of what they meant, so both are dropped here and every
/// comparison downstream is made in lower case. PostgreSQL's <c>lower()</c>
/// runs under a UTF-8 collation, so it folds Vietnamese the same way
/// <see cref="string.ToLowerInvariant"/> does on this side — "ĐIỀU" and "điều"
/// meet in the middle.
///
/// What was typed is one phrase: its words have to stand together and in order
/// inside one searchable field, the way "%huynh van%" would. "huynh van" finds
/// "Huỳnh Văn Khánh" and "Nguyễn Huỳnh Văn Anh" but not "Huỳnh Thị Thủy Vân",
/// and "răng trám" no longer finds "Trám răng composite" (R-1368, clinic chat
/// 2026-12-04; before, every word was looked for on its own, anywhere, in any
/// order). Runs of whitespace count as one space. The list form is kept so a
/// blank box gives no term at all and every caller keeps its one loop.
/// </summary>
public static class SearchTerms
{
    public static IReadOnlyList<string> From(string? filter) =>
        string.IsNullOrWhiteSpace(filter) ? Array.Empty<string>() : [Squash(filter.ToLowerInvariant())];

    /// <summary>
    /// Case- and mark-blind form of a text, for the few searches matched in
    /// memory rather than in the database (where <see cref="DbText.Unaccent"/>
    /// does the job): "Văn Định" and "van dinh" fold to the same "van dinh",
    /// whether the marks came precomposed or as combining characters (R-1051).
    /// </summary>
    public static string Fold(string? text)
    {
        if (string.IsNullOrEmpty(text))
        {
            return string.Empty;
        }

        var builder = new StringBuilder(text.Length);
        foreach (var c in text.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            builder.Append(c is 'đ' or 'Đ' ? 'd' : c);
        }

        return builder.ToString().ToLowerInvariant();
    }

    /// <summary>
    /// <see cref="Fold"/> with runs of whitespace cut to one space, for a text
    /// searched in memory with a folded term from <see cref="From"/>: a name
    /// keyed in with two spaces, or a chat message broken over lines, still
    /// holds the phrase (R-1368).
    /// </summary>
    public static string FoldPhrase(string? text) => Squash(Fold(text));

    private static string Squash(string text) =>
        string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
}

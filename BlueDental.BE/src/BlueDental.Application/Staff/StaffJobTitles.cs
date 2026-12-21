using System;
using System.Collections.Generic;
using System.Linq;
using Volo.Abp.Data;
using Volo.Abp.Identity;

namespace BlueDental.Staff;

/// <summary>
/// A person's Danh xưng and Chức danh ("Hồ sơ công việc", extra properties of the
/// IdentityUser).
///
/// Danh xưng — "BS.CKII. BÙI VĂN TỚI" — is how printed sheets name a doctor, and
/// their name only when none is set (owner, 2026-10-19), so the DTOs those sheets
/// read carry it beside the name. It was labelled "Chức danh" until BA 2026-12-21
/// (R-1393); its property is still <see cref="Property"/> = "JobTitle", so no
/// stored value moved.
///
/// Chức danh — "Bs phụ trách chuyên môn" — is the professional title, a separate
/// field since R-1393.
/// </summary>
public static class StaffJobTitles
{
    /// <summary>The Danh xưng's property.</summary>
    public const string Property = "JobTitle";

    /// <summary>The Chức danh's property (R-1393).</summary>
    public const string ProfessionalTitleProperty = "ProfessionalTitle";

    /// <summary>Their Danh xưng, or null when none is set.</summary>
    public static string? Of(IdentityUser user) => Text(user, Property);

    /// <summary>The Danh xưng of those who have one, by user id.</summary>
    public static Dictionary<Guid, string> Of(IEnumerable<IdentityUser> users) =>
        users
            .Select(user => (user.Id, Title: Of(user)))
            .Where(pair => pair.Title is not null)
            .ToDictionary(pair => pair.Id, pair => pair.Title!);

    /// <summary>Their Chức danh, or null when none is set.</summary>
    public static string? ProfessionalTitleOf(IdentityUser user) => Text(user, ProfessionalTitleProperty);

    /// <summary>How a printed sheet names them: the Danh xưng, else the name.</summary>
    public static string PrintedName(IdentityUser user) => Of(user) ?? NameOf(user);

    /// <summary>
    /// Their name without the degrees in front: what the Danh xưng reads after
    /// its last ".", "BS.CKII. BÙI VĂN TỚI" → "BÙI VĂN TỚI" (BA 2026-12-21,
    /// R-1393). With no Danh xưng, none of it after a ".", or no "." in it at
    /// all, their name as it is on the staff record.
    /// </summary>
    public static string PlainName(IdentityUser user) => AfterLastDot(Of(user)) ?? NameOf(user);

    public static string? Lookup(IReadOnlyDictionary<Guid, string> titles, Guid? id) =>
        id.HasValue ? titles.GetValueOrDefault(id.Value) : null;

    /// <summary>What follows the last "." of the text, trimmed; null when there is none.</summary>
    public static string? AfterLastDot(string? text)
    {
        var dot = text?.LastIndexOf('.') ?? -1;
        return dot < 0 ? null : text![(dot + 1)..].Trim() is { Length: > 0 } rest ? rest : null;
    }

    private static string NameOf(IdentityUser user) => user.Name ?? user.UserName;

    private static string? Text(IdentityUser user, string property) =>
        (user.ExtraProperties.GetOrDefault(property) as string)?.Trim() is { Length: > 0 } text ? text : null;
}

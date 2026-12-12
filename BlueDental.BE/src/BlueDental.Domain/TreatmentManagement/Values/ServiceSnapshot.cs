using System.Collections.Generic;
using BlueDental.Catalogs;
using Volo.Abp;
using Volo.Abp.Domain.Values;

namespace BlueDental.TreatmentManagement.Values;

/// <summary>
/// The catalog service as it was sold (R-1385, owner 2026-12-12): its name, ĐVT and
/// code at the moment a consulting line or a slip line was written. Renaming the
/// service in Danh mục afterwards, or deleting it, no longer changes what an old
/// line, its receipts, reports and prints call it.
///
/// Only the words are kept. Price, "% thuế" (its own snapshot), warranty days,
/// the service's công đoạn steps and its group stay live in the catalog.
/// </summary>
public class ServiceSnapshot : ValueObject
{
    public const int MaxNameLength = 300;
    public const int MaxUnitLength = 50;
    public const int MaxCodeLength = 64;

    public string Name { get; }
    public string? Unit { get; }
    public string? Code { get; }

    public ServiceSnapshot(string name, string? unit, string? code)
    {
        Name = Check.NotNullOrWhiteSpace(name, nameof(name), MaxNameLength);
        Unit = string.IsNullOrWhiteSpace(unit) ? null : Check.Length(unit, nameof(unit), MaxUnitLength);
        Code = string.IsNullOrWhiteSpace(code) ? null : Check.Length(code, nameof(code), MaxCodeLength);
    }

    /// <summary>The service as Danh mục has it now; none for a nameless legacy row.</summary>
    public static ServiceSnapshot? Of(CatalogEntry service) =>
        string.IsNullOrWhiteSpace(service.Name) ? null : new(service.Name, service.Unit, service.Code);

    protected override IEnumerable<object?> GetAtomicValues()
    {
        yield return Name;
        yield return Unit;
        yield return Code;
    }
}

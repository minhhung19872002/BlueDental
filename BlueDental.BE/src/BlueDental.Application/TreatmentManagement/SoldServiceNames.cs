using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Catalogs;
using Volo.Abp;
using Volo.Abp.Data;
using Volo.Abp.Domain.Repositories;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// The name a slip line shows (R-1385): the one it was sold under, kept on the
/// line, so renaming or deleting the service in Danh mục leaves it alone. A
/// line sold before the snapshot existed, and not backfilled because its
/// service was gone from the catalog, reads Danh mục: deleted services
/// included.
/// </summary>
internal static class SoldServiceNames
{
    /// <summary>Each line's name by line id; a line with no name at all is left out.</summary>
    public static async Task<Dictionary<Guid, string>> OfAsync(
        IEnumerable<TreatmentService> lines,
        IRepository<CatalogEntry, Guid> catalog,
        IDataFilter dataFilter)
    {
        var all = lines.ToList();
        var catalogNames = await CatalogNamesAsync(
            all.Where(l => l.ServiceName is null).Select(l => l.ServiceId),
            catalog,
            dataFilter);

        var names = new Dictionary<Guid, string>();
        foreach (var line in all)
        {
            if (line.ServiceNameOr(catalogNames) is { } name)
            {
                names[line.Id] = name;
            }
        }

        return names;
    }

    /// <summary>
    /// The sold name of each given slip line that carries one, by line id —
    /// for callers that hold a line id only (công đoạn, CSKH, tái khám). Lines
    /// sold before the snapshot are left out: the caller falls back to Danh mục.
    /// </summary>
    public static async Task<Dictionary<Guid, string>> OfLinesAsync(
        IEnumerable<Guid> lineIds,
        IRepository<TreatmentPlan, Guid> plans,
        IDataFilter dataFilter)
    {
        var ids = lineIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return [];
        }

        using (dataFilter.Disable<ISoftDelete>())
        {
            var query = await plans.WithDetailsAsync(p => p.Services);
            var lines = await plans.AsyncExecuter.ToListAsync(query
                .SelectMany(p => p.Services)
                .Where(s => ids.Contains(s.Id) && s.ServiceName != null)
                .Select(s => new { s.Id, s.ServiceName }));
            return lines.ToDictionary(l => l.Id, l => l.ServiceName!);
        }
    }

    /// <summary>Danh mục's current names of the given services, deleted ones included.</summary>
    public static async Task<Dictionary<Guid, string>> CatalogNamesAsync(
        IEnumerable<Guid> serviceIds,
        IRepository<CatalogEntry, Guid> catalog,
        IDataFilter dataFilter)
    {
        var ids = serviceIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return [];
        }

        using (dataFilter.Disable<ISoftDelete>())
        {
            return (await catalog.GetListAsync(c => ids.Contains(c.Id)))
                .ToDictionary(c => c.Id, c => c.Name);
        }
    }
}

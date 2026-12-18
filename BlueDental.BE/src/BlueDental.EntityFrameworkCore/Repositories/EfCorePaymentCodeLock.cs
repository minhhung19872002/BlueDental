using System;
using System.Threading.Tasks;
using BlueDental.Billing;
using Microsoft.EntityFrameworkCore;
using Volo.Abp.DependencyInjection;
using Volo.Abp.EntityFrameworkCore;

namespace BlueDental.EntityFrameworkCore.Repositories;

/// <summary>
/// A PostgreSQL transaction-level advisory lock per day: released by the
/// commit or rollback of the request's unit of work, never left behind.
/// </summary>
public class EfCorePaymentCodeLock : IPaymentCodeLock, ITransientDependency
{
    /// <summary>The lock's first key, keeping it apart from any other advisory lock.</summary>
    private const int PaymentCodeKey = 101;

    private readonly IDbContextProvider<BlueDentalDbContext> _dbContextProvider;

    public EfCorePaymentCodeLock(IDbContextProvider<BlueDentalDbContext> dbContextProvider)
    {
        _dbContextProvider = dbContextProvider;
    }

    public async Task WaitForDayAsync(DateOnly day)
    {
        var dbContext = await _dbContextProvider.GetDbContextAsync();
        var dayKey = day.DayNumber;
        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock({PaymentCodeKey}, {dayKey})");
    }
}

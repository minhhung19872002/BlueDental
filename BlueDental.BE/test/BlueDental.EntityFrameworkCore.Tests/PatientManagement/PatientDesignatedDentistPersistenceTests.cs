using System;
using System.Threading.Tasks;
using BlueDental.PatientManagement;
using BlueDental.PatientManagement.Values;
using Shouldly;
using Volo.Abp;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Uow;
using Xunit;

namespace BlueDental.EntityFrameworkCore.Tests.PatientManagement;

/// <summary>
/// F-99 Bác sĩ chỉ định on real PostgreSQL with the real migration: the
/// doctor round-trips, a change replaces it and clearing stores NULL.
/// </summary>
public class PatientDesignatedDentistPersistenceTests : BlueDentalPostgresTestBase
{
    protected override void SetAbpApplicationCreationOptions(AbpApplicationCreationOptions options) =>
        options.UseAutofac();

    [Fact]
    public async Task The_Doctor_Is_Stored_Changed_And_Cleared()
    {
        var (first, second) = (Guid.NewGuid(), Guid.NewGuid());
        var patient = Patient.Register(
            Guid.NewGuid(), $"F99{Guid.NewGuid():N}"[..12], "An", "Nguyễn Văn",
            new DateOnly(1990, 1, 1), Gender.Female,
            new ContactInfo("0901234567", null, null), Guid.NewGuid());
        patient.SetDesignatedDentist(first);

        await WithUnitOfWorkAsync(() => Patients.InsertAsync(patient, autoSave: true));
        (await Reload(patient.Id)).DesignatedDentistId.ShouldBe(first);

        await WithUnitOfWorkAsync(async () =>
        {
            var stored = await Patients.GetAsync(patient.Id);
            await Patients.UpdateAsync(stored.SetDesignatedDentist(second), autoSave: true);
            return true;
        });
        (await Reload(patient.Id)).DesignatedDentistId.ShouldBe(second);

        await WithUnitOfWorkAsync(async () =>
        {
            var stored = await Patients.GetAsync(patient.Id);
            await Patients.UpdateAsync(stored.SetDesignatedDentist(null), autoSave: true);
            return true;
        });
        (await Reload(patient.Id)).DesignatedDentistId.ShouldBeNull();
    }

    private IRepository<Patient, Guid> Patients => GetRequiredService<IRepository<Patient, Guid>>();

    private Task<Patient> Reload(Guid id) => WithUnitOfWorkAsync(() => Patients.GetAsync(id));

    private async Task<T> WithUnitOfWorkAsync<T>(Func<Task<T>> action)
    {
        using var uow = GetRequiredService<IUnitOfWorkManager>().Begin(requiresNew: true);
        var result = await action();
        await uow.CompleteAsync();
        return result;
    }
}

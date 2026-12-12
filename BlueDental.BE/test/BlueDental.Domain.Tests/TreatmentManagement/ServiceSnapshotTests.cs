using System;
using System.Collections.Generic;
using BlueDental.Catalogs;
using BlueDental.TreatmentManagement;
using BlueDental.TreatmentManagement.Values;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.TreatmentManagement;

/// <summary>
/// R-1385 (owner 2026-12-12): a consulting line and a slip line keep the service's
/// name, ĐVT and code as they were sold; Danh mục renaming or deleting it later
/// changes nothing on them.
/// </summary>
public class ServiceSnapshotTests
{
    private static CatalogEntry Service(string name = "Trám răng", string? code = "TR01", string? unit = "Răng")
    {
        var service = CatalogEntry.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), "care_service", name, code, 500_000m);
        service.UpdateDetails(null, null, unit);
        return service;
    }

    private static TreatmentService Line(Guid serviceId)
    {
        var plan = TreatmentPlan.Open(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), "DT01", "Kế hoạch");
        return plan.AddService(
            Guid.NewGuid(), serviceId, null, 500_000m, 1, DiscountType.None, 0m,
            [new ToothSelection(36, selected: true)]);
    }

    private static PatientAdvise Advise(Guid serviceId) =>
        PatientAdvise.Offer(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            serviceId, Guid.NewGuid(), "TV26-0001",
            originalPrice: 500_000m, price: 500_000m, quantity: 1,
            teeth: [new ToothSelection(36, selected: true)],
            discountType: DiscountType.None, discountValue: 0m);

    [Fact]
    public void A_snapshot_takes_the_service_name_unit_and_code()
    {
        var snapshot = ServiceSnapshot.Of(Service())!;

        snapshot.Name.ShouldBe("Trám răng");
        snapshot.Unit.ShouldBe("Răng");
        snapshot.Code.ShouldBe("TR01");
    }

    [Fact]
    public void Blank_unit_and_code_are_kept_as_none()
    {
        var snapshot = ServiceSnapshot.Of(Service(code: "  ", unit: ""))!;

        snapshot.Unit.ShouldBeNull();
        snapshot.Code.ShouldBeNull();
    }

    [Fact]
    public void A_nameless_legacy_service_gives_no_snapshot()
    {
        var service = Service();
        typeof(CatalogEntry).GetProperty(nameof(CatalogEntry.Name))!.SetValue(service, " ");

        ServiceSnapshot.Of(service).ShouldBeNull();
    }

    [Fact]
    public void A_snapshot_needs_a_name_within_the_column()
    {
        Should.Throw<ArgumentException>(() => new ServiceSnapshot(" ", null, null));
        Should.Throw<ArgumentException>(() => new ServiceSnapshot(new string('x', ServiceSnapshot.MaxNameLength + 1), null, null));
        Should.Throw<ArgumentException>(() => new ServiceSnapshot("Trám", new string('x', ServiceSnapshot.MaxUnitLength + 1), null));
        Should.Throw<ArgumentException>(() => new ServiceSnapshot("Trám", null, new string('x', ServiceSnapshot.MaxCodeLength + 1)));
    }

    [Fact]
    public void A_slip_line_keeps_its_name_after_the_service_is_renamed()
    {
        var service = Service();
        var line = Line(service.Id).StampService(ServiceSnapshot.Of(service)!);

        service.Rename("Trám răng thẩm mỹ").ChangeCode("TR02").UpdateDetails(null, null, "Lần");

        line.ServiceName.ShouldBe("Trám răng");
        line.ServiceUnit.ShouldBe("Răng");
        line.ServiceCode.ShouldBe("TR01");
        line.SoldAs!.ValueEquals(new ServiceSnapshot("Trám răng", "Răng", "TR01")).ShouldBeTrue();
        line.ServiceNameOr(new Dictionary<Guid, string> { [service.Id] = service.Name }).ShouldBe("Trám răng");
    }

    [Fact]
    public void A_line_without_a_snapshot_reads_the_catalog_name()
    {
        var service = Service();
        var line = Line(service.Id);

        line.SoldAs.ShouldBeNull();
        line.ServiceNameOr(new Dictionary<Guid, string> { [service.Id] = "Tên hiện tại" }).ShouldBe("Tên hiện tại");
        line.ServiceNameOr(new Dictionary<Guid, string>()).ShouldBeNull();
    }

    [Fact]
    public void A_line_is_stamped_once()
    {
        var service = Service();
        var line = Line(service.Id).StampService(ServiceSnapshot.Of(service)!);
        var advise = Advise(service.Id).StampService(ServiceSnapshot.Of(service)!);

        Should.Throw<InvalidOperationException>(() => line.StampService(new ServiceSnapshot("Khác", null, null)));
        Should.Throw<InvalidOperationException>(() => advise.StampService(new ServiceSnapshot("Khác", null, null)));
        line.ServiceName.ShouldBe("Trám răng");
        advise.ServiceName.ShouldBe("Trám răng");
    }

    [Fact]
    public void A_consulting_line_keeps_what_it_was_offered_as()
    {
        var service = Service();
        var advise = Advise(service.Id).StampService(ServiceSnapshot.Of(service)!);

        service.Rename("Tên mới");

        advise.SoldAs!.ValueEquals(new ServiceSnapshot("Trám răng", "Răng", "TR01")).ShouldBeTrue();
    }
}

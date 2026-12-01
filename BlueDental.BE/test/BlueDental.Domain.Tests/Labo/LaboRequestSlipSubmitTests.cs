using System;
using System.Collections.Generic;
using System.Linq;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Labo;

/// <summary>
/// Tạo phiếu Labo on the Phiếu yêu cầu (R-1355, BA): Răng, Dịch vụ / Vật liệu
/// and Màu răng may stay empty, Yêu cầu may not — unless the Mẫu phiếu hides it.
/// The slip's own spec is kept on the order, so a slip with no tooth keeps it.
/// </summary>
public class LaboRequestSlipSubmitTests
{
    private static readonly TimeSpan Clinic = TimeSpan.FromHours(7);
    private static readonly Guid Material = Guid.NewGuid();
    private static readonly Guid FinishLine = Guid.NewGuid();

    private static LaboOrderDetails Slip(string? notes, params int[] teeth) => new()
    {
        Layout = LaboOrderLayout.RequestSlip,
        LabSlipNo = "DH26001-20261201-001",
        DentistId = Guid.NewGuid(),
        SupplierId = Guid.NewGuid(),
        SentAt = new DateTimeOffset(2026, 12, 1, 9, 0, 0, Clinic),
        DueAt = new DateTimeOffset(2026, 12, 8, 9, 0, 0, Clinic),
        Teeth = teeth,
        Notes = notes,
    };

    private static LaboOrder Draft(LaboOrderDetails details) =>
        new(Guid.NewGuid(), "LABO-1", Guid.NewGuid(), Guid.NewGuid(), details);

    /// <summary>The default layout with Yêu cầu switched off.</summary>
    private static LaboExtraForm NotesHidden()
    {
        var blocks = LaboFormLayout.Default(withCustom: false)
            .Select(b => b.Kind == LaboFormBlockKind.Notes
                ? LaboFormBlock.Create(null, LaboFormBlockKind.Notes, null, false, 3)
                : b)
            .ToList();
        var template = LaboFormTemplate.Create(Guid.NewGuid(), Guid.NewGuid(), "Không yêu cầu", null, [], blocks);
        return LaboExtraForm.From(template, new Dictionary<string, IReadOnlyList<string>>());
    }

    [Fact]
    public void A_Slip_With_Only_Yeu_Cau_Should_Be_Sent()
    {
        var order = Draft(Slip("<p>Làm mão sứ theo mẫu hàm</p>")).Submit();

        order.Status.ShouldBe(LaboStatus.Sent);
        order.Teeth.ShouldBeEmpty();
        order.Restorations.ShouldBeEmpty();
        order.ShadeZones.ShouldBeNull();
        order.Quantity.ShouldBe(1);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    [InlineData("<p><br></p>")]
    [InlineData("<p>&nbsp;</p><p> </p>")]
    public void A_Slip_With_No_Text_In_Yeu_Cau_Should_Be_Refused(string? notes)
    {
        var order = Draft(Slip(notes, 11) with
        {
            Restorations = [new LaboToothRestoration(Material, false)],
            ShadeZones = new LaboShadeZones("A2", null, null, null, null, null),
        });

        Should.Throw<BusinessException>(() => order.Submit()).Code
            .ShouldBe(BlueDentalDomainErrorCodes.Labo.NotesRequired);
        order.Status.ShouldBe(LaboStatus.Draft);
    }

    [Fact]
    public void A_Mau_Phieu_Hiding_Yeu_Cau_Should_Not_Ask_For_It()
    {
        var order = Draft(Slip(null) with { ExtraForm = NotesHidden() }).Submit();

        order.Status.ShouldBe(LaboStatus.Sent);
    }

    [Fact]
    public void The_Slip_Spec_Should_Stay_On_The_Order_With_No_Tooth()
    {
        var order = Draft(Slip("<p>Răng tạm</p>") with
        {
            ShadeZones = new LaboShadeZones("A2", "A2", "A3", null, null, null),
            FinishLineIds = [FinishLine, FinishLine],
            Restorations = [new LaboToothRestoration(Material, true), new LaboToothRestoration(Material, true)],
        });

        order.ShadeZones!.Summary.ShouldBe("A2/A3");
        order.ToothShade.ShouldBe("A2/A3");
        order.FinishLineIds.ShouldBe([FinishLine]);
        order.FinishLineId.ShouldBe(FinishLine);
        order.Restorations.Single().MaterialId.ShouldBe(Material);
        order.Restorations.Single().OnImplant.ShouldBeTrue();
        order.MaterialId.ShouldBe(Material);
    }

    [Fact]
    public void Each_Tooth_Should_Still_Get_The_Slip_Spec_For_The_Check()
    {
        var order = Draft(Slip("<p>Mão sứ</p>", 11, 21) with
        {
            ShadeZones = new LaboShadeZones(null, null, "B1", null, null, null),
            Restorations = [new LaboToothRestoration(Material, false)],
        });

        order.Teeth.Count.ShouldBe(2);
        order.Teeth.ShouldAllBe(t => t.ShadeZones!.Summary == "B1");
        order.Teeth.ShouldAllBe(t => t.Restorations.Single().MaterialId == Material);
        order.Teeth.ShouldAllBe(t => !ReferenceEquals(t.ShadeZones, order.ShadeZones));
    }

    [Fact]
    public void An_Empty_Shade_Should_Be_Kept_As_None()
    {
        var order = Draft(Slip("<p>x</p>") with { ShadeZones = new LaboShadeZones(" ", null, null, null, null, null) });

        order.ShadeZones.ShouldBeNull();
        order.ToothShade.ShouldBeNull();
    }

    [Fact]
    public void The_Other_Fields_Should_Still_Be_Required()
    {
        ShouldFail(Slip("<p>x</p>") with { LabSlipNo = null }, BlueDentalDomainErrorCodes.Labo.LabSlipNoRequired);
        ShouldFail(Slip("<p>x</p>") with { SupplierId = null }, BlueDentalDomainErrorCodes.Labo.SupplierRequired);
        ShouldFail(Slip("<p>x</p>") with { DentistId = null }, BlueDentalDomainErrorCodes.Labo.OrderIncomplete);
        ShouldFail(Slip("<p>x</p>") with { DueAt = null }, BlueDentalDomainErrorCodes.Labo.OrderIncomplete);
    }

    private static void ShouldFail(LaboOrderDetails details, string code) =>
        Should.Throw<BusinessException>(() => Draft(details).Submit()).Code.ShouldBe(code);
}

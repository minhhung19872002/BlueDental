using System;
using System.Collections.Generic;
using System.Linq;
using BlueDental.TreatmentManagement;
using BlueDental.TreatmentManagement.Values;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Labo;

/// <summary>
/// Bảo hành of a Phiếu yêu cầu with no tooth (BA 2026-12-01, R-1358): one
/// card, tooth <see cref="LaboOrder.WholeSlipCard"/>, covers the whole slip —
/// activated once from the day it was found Đạt, expiring the day after it
/// ends, and «Tiếp tục bảo hành» under it may take every tooth of the line.
/// </summary>
public class LaboNoToothWarrantyTests
{
    private static readonly TimeSpan Clinic = TimeSpan.FromHours(7);
    private static readonly DateTimeOffset SentAt = new(2026, 12, 1, 9, 0, 0, Clinic);
    private static readonly DateTimeOffset ReceivedAt = new(2026, 12, 8, 10, 0, 0, Clinic);
    private static readonly DateTimeOffset CheckedAt = new(2026, 12, 8, 11, 0, 0, Clinic);
    private static readonly DateOnly PassDay = new(2026, 12, 8);
    private static readonly DateTimeOffset ActivatedAt = new(2026, 12, 9, 9, 0, 0, Clinic);

    private static LaboOrder Received(Guid? lineId = null)
    {
        var details = new LaboOrderDetails
        {
            Layout = LaboOrderLayout.RequestSlip,
            LabSlipNo = "DH26001-20261201-001",
            DentistId = Guid.NewGuid(),
            SupplierId = Guid.NewGuid(),
            SentAt = SentAt,
            DueAt = SentAt.AddDays(7),
            Teeth = [],
            Notes = "<p>Làm hàm tháo lắp theo mẫu</p>",
            TreatmentServiceId = lineId,
        };
        return new LaboOrder(Guid.NewGuid(), "LABO-1", Guid.NewGuid(), Guid.NewGuid(), details)
            .Submit()
            .Receive(Guid.NewGuid(), ReceivedAt, 1, null);
    }

    private static LaboOrder Passed(Guid? lineId = null) => Received(lineId).ConfirmPassed([], CheckedAt);

    private static LaboWarrantyActivation Card(DateOnly start, int months, int tooth = LaboOrder.WholeSlipCard) =>
        new(tooth, start, months, " SN-9 ", " Tái khám 6 tháng ");

    private static LaboOrder Activated(Guid? lineId = null, int months = 12) =>
        Passed(lineId).ActivateWarranty([Card(PassDay, months)], ["BH-DT01-02-08122026-01"], ActivatedAt, null);

    private static void ShouldFail(Action action, string code) =>
        Should.Throw<BusinessException>(action).Code.ShouldBe(code);

    [Fact]
    public void A_Passed_Slip_Should_Await_Its_Card_From_The_Pass_Day()
    {
        var order = Passed();

        order.SlipPassedAt.ShouldBe(CheckedAt);
        order.QualityPassedOn.ShouldBe(PassDay);
        order.HasTeethAwaitingWarranty.ShouldBeTrue();
        order.IsSlipWarrantyActivated.ShouldBeFalse();
        order.WarrantyCards.ShouldBeEmpty();
        order.IsWarrantyExpiredOn(PassDay.AddYears(5)).ShouldBeFalse();
    }

    [Fact]
    public void An_Unchecked_Or_Returned_Slip_Should_Not_Be_Passed()
    {
        Received().SlipPassedAt.ShouldBeNull();
        Received().HasTeethAwaitingWarranty.ShouldBeFalse();
        Received().ReturnToLab([], new LaboReturnRequest(true, null, null, null, []), CheckedAt)
            .SlipPassedAt.ShouldBeNull();
    }

    [Fact]
    public void The_Slip_Card_Should_Move_The_Order_To_Warranty()
    {
        var order = Activated(months: 24);

        order.Status.ShouldBe(LaboStatus.Warranty);
        order.IsSlipWarrantyActivated.ShouldBeTrue();
        order.HasTeethAwaitingWarranty.ShouldBeFalse();
        order.SlipWarrantyCardCode.ShouldBe("BH-DT01-02-08122026-01");
        order.SlipWarrantyStartDate.ShouldBe(PassDay);
        order.SlipWarrantyMonths.ShouldBe(24);
        order.SlipWarrantyEndDate.ShouldBe(new DateOnly(2028, 12, 8));
        order.SlipManufacturerSerial.ShouldBe("SN-9");
        order.SlipWarrantyConditions.ShouldBe("Tái khám 6 tháng");
        order.SlipWarrantyActivatedAt.ShouldBe(ActivatedAt);
        var card = order.WarrantyCards.Single();
        card.IsWholeSlip.ShouldBeTrue();
        card.Code.ShouldBe("BH-DT01-02-08122026-01");
        card.EndDate.ShouldBe(new DateOnly(2028, 12, 8));
    }

    [Fact]
    public void Blank_Serial_And_Conditions_Should_Be_Kept_As_None()
    {
        var order = Passed().ActivateWarranty(
            [new(LaboOrder.WholeSlipCard, PassDay, 6, "  ", "")], ["BH-1"], ActivatedAt, null);

        order.SlipManufacturerSerial.ShouldBeNull();
        order.SlipWarrantyConditions.ShouldBeNull();
    }

    [Fact]
    public void The_Slip_Card_Should_Be_Activated_Only_Once()
    {
        var order = Activated();

        ShouldFail(() => order.ActivateWarranty([Card(PassDay, 12)], ["BH-2"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
        order.SlipWarrantyCardCode.ShouldBe("BH-DT01-02-08122026-01");
    }

    [Fact]
    public void A_Tooth_Card_Should_Be_Refused_On_A_Slip_With_No_Tooth()
    {
        ShouldFail(() => Passed().ActivateWarranty([Card(PassDay, 12, tooth: 11)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
        ShouldFail(() => Passed().ActivateWarranty(
                [Card(PassDay, 12), Card(PassDay, 12, tooth: 11)], ["BH-1", "BH-2"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
        ShouldFail(() => Passed().ActivateWarranty([], [], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(601)]
    public void The_Slip_Card_Should_Refuse_Months_Out_Of_Range(int months)
    {
        ShouldFail(() => Passed().ActivateWarranty([Card(PassDay, months)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.WarrantyMonthsInvalid);
    }

    [Fact]
    public void The_Slip_Card_Should_Take_The_Longest_Term()
    {
        Passed().ActivateWarranty([Card(PassDay, 600)], ["BH-1"], ActivatedAt, null)
            .SlipWarrantyEndDate.ShouldBe(PassDay.AddYears(50));
    }

    [Fact]
    public void The_Slip_Card_Should_Not_Start_Before_The_Pass_Day()
    {
        ShouldFail(() => Passed().ActivateWarranty([Card(PassDay.AddDays(-1), 12)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.WarrantyStartBeforePass);
        Passed().ActivateWarranty([Card(PassDay.AddDays(30), 12)], ["BH-1"], ActivatedAt, null)
            .SlipWarrantyStartDate.ShouldBe(PassDay.AddDays(30));
    }

    [Fact]
    public void The_Slip_Card_Should_Wait_Until_The_Slip_Passed()
    {
        ShouldFail(() => Received().ActivateWarranty([Card(PassDay, 12)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.WarrantyNotAvailable);
        var returned = Received().ReturnToLab([], new LaboReturnRequest(true, null, null, null, []), CheckedAt);
        ShouldFail(() => returned.ActivateWarranty([Card(PassDay, 12)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.WarrantyNotAvailable);
    }

    [Fact]
    public void A_Slip_Passed_In_Round_Two_Should_Count_From_That_Pass()
    {
        var redelivered = new DateTimeOffset(2026, 12, 15, 10, 0, 0, Clinic);
        var order = Received()
            .ReturnToLab([], new LaboReturnRequest(true, null, null, null, []), CheckedAt)
            .Receive(Guid.NewGuid(), redelivered, 1, null)
            .ConfirmPassed([], redelivered.AddHours(1));

        order.QualityPassedOn.ShouldBe(new DateOnly(2026, 12, 15));
        ShouldFail(() => order.ActivateWarranty([Card(PassDay, 12)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.WarrantyStartBeforePass);
    }

    [Fact]
    public void Tooth_Zero_Should_Be_Refused_On_A_Slip_With_Teeth()
    {
        var details = new LaboOrderDetails
        {
            DentistId = Guid.NewGuid(),
            LabProviderName = "Labo A",
            SupplierId = Guid.NewGuid(),
            MaterialId = Guid.NewGuid(),
            Teeth = [11],
            ToothSpecs = LaboTestSpecs.For([11]),
            ToothShade = "A2",
            FinishLineId = Guid.NewGuid(),
            Quantity = 1,
            SentAt = SentAt,
            DueAt = SentAt.AddDays(7),
            TreatmentServiceId = Guid.NewGuid(),
        };
        var order = new LaboOrder(Guid.NewGuid(), "LABO-2", Guid.NewGuid(), Guid.NewGuid(), details)
            .Submit()
            .Receive(Guid.NewGuid(), ReceivedAt, 1, null)
            .ConfirmPassed([new(11, LaboToothCheckResult.Passed)], CheckedAt);

        ShouldFail(() => order.ActivateWarranty([Card(PassDay, 12)], ["BH-1"], ActivatedAt, null),
            BlueDentalDomainErrorCodes.Labo.ToothNotOnOrder);
        order.SlipPassedAt.ShouldBeNull();
        order.IsSlipWarrantyActivated.ShouldBeFalse();
    }

    [Fact]
    public void The_Slip_Should_Expire_The_Day_After_Its_Card_Ends()
    {
        var order = Activated(months: 1);
        var end = new DateOnly(2027, 1, 8);
        var expired = LaboOrder.WarrantyExpiredOn(end.AddDays(1)).Compile();
        var stillValid = LaboOrder.WarrantyValidOn(end).Compile();

        order.IsWarrantyExpiredOn(end).ShouldBeFalse();
        order.IsWarrantyExpiredOn(end.AddDays(1)).ShouldBeTrue();
        expired(order).ShouldBeTrue();
        LaboOrder.WarrantyExpiredOn(end).Compile()(order).ShouldBeFalse();
        stillValid(order).ShouldBeTrue();
        LaboOrder.WarrantyValidOn(end.AddDays(1)).Compile()(order).ShouldBeFalse();
    }

    [Fact]
    public void A_Passed_Slip_Without_A_Card_Should_Never_Read_As_Expired()
    {
        var order = Passed();

        LaboOrder.WarrantyExpiredOn(PassDay.AddYears(1)).Compile()(order).ShouldBeFalse();
        LaboOrder.WarrantyValidOn(PassDay).Compile()(order).ShouldBeFalse();
    }

    [Fact]
    public void Tiep_Tuc_Bao_Hanh_Under_The_Slip_Card_Should_Cover_The_Whole_Line()
    {
        var lineId = Guid.NewGuid();
        var order = Activated(lineId);

        var cover = WarrantyCover.Resolve(WarrantyCardKind.Labo, order.Id, lineId, [], [order], PassDay.AddMonths(6));

        cover.Kind.ShouldBe(WarrantyCardKind.Labo);
        cover.LaboOrderId.ShouldBe(order.Id);
        cover.Teeth.ShouldBeNull();
        cover.EnsureCovers(new List<ToothSelection> { new(11, selected: true), new(48, selected: true) });
    }

    [Fact]
    public void Tiep_Tuc_Bao_Hanh_Should_Refuse_An_Expired_Or_Missing_Slip_Card()
    {
        var lineId = Guid.NewGuid();
        var expired = Activated(lineId, months: 1);
        var notActivated = Passed(lineId);
        var code = BlueDentalDomainErrorCodes.TreatmentManagement.WarrantyLaboOrderInvalid;

        Should.Throw<BusinessException>(() => WarrantyCover.Resolve(
            WarrantyCardKind.Labo, expired.Id, lineId, [], [expired], new DateOnly(2027, 1, 9))).Code.ShouldBe(code);
        Should.NotThrow(() => WarrantyCover.Resolve(
            WarrantyCardKind.Labo, expired.Id, lineId, [], [expired], new DateOnly(2027, 1, 8)));
        Should.Throw<BusinessException>(() => WarrantyCover.Resolve(
            WarrantyCardKind.Labo, notActivated.Id, lineId, [], [notActivated], PassDay)).Code.ShouldBe(code);
    }

    private static readonly Guid SlipId = Guid.Parse("0f088ec5-0000-4000-8000-000000001358");
    private const string OrderCode = "LABO-202612010001";

    /// <summary>
    /// A slip with no service line numbers its cards on its whole Mã số, the
    /// patient code kept, so two patients' "20261201-001" stay apart (R-1358).
    /// </summary>
    [Theory]
    [InlineData("DH26001-20261201-001", "DH26001-20261201-001")]
    [InlineData("DH26002-20261201-001", "DH26002-20261201-001")]
    [InlineData("  ab1 ", "ab1")]
    [InlineData(null, OrderCode)]
    [InlineData("   ", OrderCode)]
    public void The_Card_Scope_Of_A_Slip_Should_Be_Its_Whole_Number(string? stored, string scope)
    {
        LaboSlipNumber.CardScope(stored, OrderCode, SlipId).ShouldBe(scope);
        WarrantyCardCode.Format(LaboSlipNumber.CardScope(stored, OrderCode, SlipId), PassDay, 1)
            .ShouldBe($"BH-{scope}-08122026-01");
    }

    /// <summary>The longest Mã số still fits a card code of 50, even at the 100th card of the day.</summary>
    [Fact]
    public void The_Longest_Slip_Number_Should_Fit_The_Card_Code()
    {
        var longest = new string('9', LaboSlipNumber.MaxLength);

        LaboSlipNumber.CardScope(longest, OrderCode, SlipId).ShouldBe(longest);
        WarrantyCardCode.Format(longest, PassDay, 100).Length.ShouldBeLessThanOrEqualTo(50);
    }

    /// <summary>
    /// A number too long for the card code — saved before the limit, or made
    /// from a very long patient code — falls back to the Mã phiếu, then to the
    /// order Id; the card is always numbered, never a failed save.
    /// </summary>
    [Fact]
    public void A_Slip_Number_Too_Long_Should_Fall_Back_To_The_Order_Code_Then_The_Id()
    {
        var tooLong = new string('9', LaboSlipNumber.MaxLength + 1);

        LaboSlipNumber.CardScope(tooLong, OrderCode, SlipId).ShouldBe(OrderCode);
        LaboSlipNumber.CardScope(tooLong, tooLong, SlipId).ShouldBe(SlipId.ToString("N"));
        WarrantyCardCode.Format(SlipId.ToString("N"), PassDay, 100).Length.ShouldBeLessThanOrEqualTo(50);
    }
}

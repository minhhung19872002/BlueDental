using System;
using System.Linq;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Labo;

/// <summary>
/// Nhận hàng &amp; kiểm tra of a Phiếu yêu cầu with no tooth (BA 2026-12-01,
/// R-1357): no tooth to judge, so the check is Xác nhận đạt or Trả hàng of the
/// whole delivery; Ngày trả hàng and Hẹn Labo giao lại are optional and the
/// round is the log of what happened.
/// </summary>
public class LaboNoToothCheckTests
{
    private static readonly TimeSpan Clinic = TimeSpan.FromHours(7);
    private static readonly DateTimeOffset SentAt = new(2026, 12, 1, 9, 0, 0, Clinic);
    private static readonly DateTimeOffset ReceivedAt = new(2026, 12, 8, 10, 0, 0, Clinic);
    private static readonly DateTimeOffset CheckedAt = new(2026, 12, 8, 11, 0, 0, Clinic);
    private static readonly DateTimeOffset Redelivery = new(2026, 12, 15, 0, 0, 0, Clinic);

    private static LaboOrder Received()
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
        };
        return new LaboOrder(Guid.NewGuid(), "LABO-1", Guid.NewGuid(), Guid.NewGuid(), details)
            .Submit()
            .Receive(Guid.NewGuid(), ReceivedAt, 1, null);
    }

    private static LaboReturnRequest ReturnGoods(DateTimeOffset? returnedAt = null, DateTimeOffset? redelivery = null) =>
        new(true, null, returnedAt, redelivery, []);

    [Fact]
    public void Xac_Nhan_Dat_Should_Complete_The_Order()
    {
        var order = Received().ConfirmPassed([], CheckedAt);

        order.Status.ShouldBe(LaboStatus.Completed);
        var round = order.Rounds.Single();
        round.Outcome.ShouldBe(LaboRoundOutcome.Passed);
        round.CheckedAt.ShouldBe(CheckedAt);
        round.ToothResults.ShouldBeEmpty();
    }

    [Fact]
    public void Tra_Hang_Without_Dates_Should_Log_The_Round_And_Drop_The_Due_Stamp()
    {
        var order = Received().ReturnToLab([], ReturnGoods(), CheckedAt);

        order.Status.ShouldBe(LaboStatus.Returned);
        order.DueAt.ShouldBeNull();
        var round = order.Rounds.Single();
        round.Outcome.ShouldBe(LaboRoundOutcome.ReturnedAll);
        round.CheckedAt.ShouldBe(CheckedAt);
        round.ReturnedAt.ShouldBe(CheckedAt);
        round.RedeliveryDueAt.ShouldBeNull();
        round.ReturnDescription.ShouldBeNull();
        round.ToothResults.ShouldBeEmpty();
    }

    [Fact]
    public void Tra_Hang_With_Dates_Should_Keep_Them_And_Move_The_Due_Stamp()
    {
        var returnedAt = new DateTimeOffset(2026, 12, 9, 0, 0, 0, Clinic);

        var order = Received().ReturnToLab([], ReturnGoods(returnedAt, Redelivery), CheckedAt);

        order.DueAt.ShouldBe(Redelivery);
        var round = order.Rounds.Single();
        round.ReturnedAt.ShouldBe(returnedAt);
        round.RedeliveryDueAt.ShouldBe(Redelivery);
    }

    [Fact]
    public void Tra_Hang_Should_Refuse_A_Redelivery_Not_After_The_Return()
    {
        Should.Throw<BusinessException>(
                () => Received().ReturnToLab([], ReturnGoods(Redelivery, Redelivery), CheckedAt))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Labo.RedeliveryBeforeReturn);
    }

    [Fact]
    public void Tra_Hang_Bi_Loi_Should_Be_Refused_With_No_Tooth_To_Fault()
    {
        Should.Throw<BusinessException>(
                () => Received().ReturnToLab([], new LaboReturnRequest(false, null, null, null, []), CheckedAt))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Labo.ReturnNeedsDefect);
    }

    [Fact]
    public void A_Returned_Slip_Should_Be_Received_Again_In_Round_Two()
    {
        var order = Received().ReturnToLab([], ReturnGoods(), CheckedAt);

        order.Receive(Guid.NewGuid(), Redelivery, 1, null).ConfirmPassed([], Redelivery.AddHours(1));

        order.Status.ShouldBe(LaboStatus.Completed);
        order.Rounds.Select(r => (r.RoundNo, r.Outcome))
            .ShouldBe([(1, LaboRoundOutcome.ReturnedAll), (2, LaboRoundOutcome.Passed)]);
    }

    [Fact]
    public void A_Result_For_A_Tooth_Should_Be_Refused()
    {
        Should.Throw<BusinessException>(
                () => Received().ConfirmPassed([new(11, LaboToothCheckResult.Passed)], CheckedAt))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Labo.ToothNotOnOrder);
    }
}

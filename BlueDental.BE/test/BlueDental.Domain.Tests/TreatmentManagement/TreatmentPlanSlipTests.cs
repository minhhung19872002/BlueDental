using System;
using System.Collections.Generic;
using BlueDental.Billing;
using BlueDental.TreatmentManagement;
using Shouldly;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.TreatmentManagement;

/// <summary>
/// Phiếu điều trị: the money rollup and the progress the reference shows on the
/// treatment-plan table.
/// </summary>
public class TreatmentPlanSlipTests
{
    private readonly Guid _patientId = Guid.NewGuid();
    private readonly Guid _branchId = Guid.NewGuid();
    private readonly Guid _dentistId = Guid.NewGuid();
    private readonly PatientMoneyCalculator _money = new();

    private TreatmentPlan OpenPlan(
        DiscountType discountType = DiscountType.None,
        decimal discountValue = 0m)
    {
        return TreatmentPlan.Open(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            "DT01",
            "Kế hoạch điều trị",
            discountType: discountType,
            discountValue: discountValue);
    }

    private static TreatmentService AddLine(
        TreatmentPlan plan,
        decimal price,
        int quantity = 1,
        DiscountType discountType = DiscountType.None,
        decimal discountValue = 0m)
    {
        return plan.AddService(
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            price,
            quantity,
            discountType,
            discountValue);
    }

    private PatientPayment Pay(
        TreatmentPlan plan,
        decimal amount,
        PatientPaymentKind kind = PatientPaymentKind.Payment,
        PaymentMethodKind method = PaymentMethodKind.Cash)
    {
        return PatientPayment.Record(
            Guid.NewGuid(),
            _patientId,
            _branchId,
            kind,
            method,
            amount,
            "PT26-0001",
            _dentistId,
            DateTimeOffset.UtcNow,
            kind == PatientPaymentKind.Prepaid ? null : plan.Id);
    }

    [Fact]
    public void A_slip_opens_in_progress_with_no_lines_and_no_progress()
    {
        var plan = OpenPlan();

        plan.Status.ShouldBe(TreatmentPlanStatus.InProgress);
        plan.Services.ShouldBeEmpty();
        plan.ProgressPercent.ShouldBe(0);
        plan.TotalAmount.ShouldBe(0m);
    }

    [Fact]
    public void Service_lines_are_numbered_inside_their_slip()
    {
        var plan = OpenPlan();

        AddLine(plan, 1_000_000m).Code.ShouldBe("DT01-01");
        AddLine(plan, 2_000_000m).Code.ShouldBe("DT01-02");
    }

    [Fact]
    public void A_created_line_can_be_removed_and_stops_counting()
    {
        var plan = OpenPlan();
        var kept = AddLine(plan, 1_000_000m);
        var removed = AddLine(plan, 2_000_000m);

        plan.RemoveService(removed.Id).ShouldBeSameAs(removed);

        plan.Services.ShouldBe([kept]);
        plan.TotalAmount.ShouldBe(1_000_000m);
    }

    [Fact]
    public void A_removed_line_keeps_its_number()
    {
        var plan = OpenPlan();
        AddLine(plan, 1_000_000m);
        var last = AddLine(plan, 2_000_000m);

        plan.RemoveService(last.Id);

        AddLine(plan, 3_000_000m).Code.ShouldBe("DT01-03");
    }

    [Fact]
    public void Only_a_created_line_can_be_removed()
    {
        var plan = OpenPlan();
        var started = AddLine(plan, 1_000_000m).Start();
        var done = AddLine(plan, 1_000_000m).Complete();
        var cancelled = AddLine(plan, 1_000_000m).Cancel();

        foreach (var line in new[] { started, done, cancelled })
        {
            Should.Throw<BusinessException>(() => plan.RemoveService(line.Id))
                .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.ServiceNotRemovable);
        }

        plan.Services.Count.ShouldBe(3);
    }

    [Fact]
    public void No_line_can_be_removed_from_a_cancelled_slip()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        plan.Cancel();

        Should.Throw<BusinessException>(() => plan.RemoveService(line.Id))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition);
    }

    [Fact]
    public void The_same_consulting_line_cannot_be_pulled_in_twice()
    {
        var plan = OpenPlan();
        var adviseId = Guid.NewGuid();

        plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m);

        Should.Throw<BusinessException>(() =>
                plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition);
    }

    [Fact]
    public void A_converted_consulting_line_still_cannot_be_pulled_in_again()
    {
        var plan = OpenPlan();
        var adviseId = Guid.NewGuid();
        var old = plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m);

        var line = plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 400_000m);

        // R-1399: the new line answers the consulting line now; the closed one keeps it.
        line.SourceAdviseId.ShouldBe(adviseId);
        old.SourceAdviseId.ShouldBe(adviseId);
        Should.Throw<BusinessException>(() =>
                plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition);
    }

    [Fact]
    public void A_consulting_line_whose_converted_line_was_removed_can_be_pulled_in_again()
    {
        var plan = OpenPlan();
        var adviseId = Guid.NewGuid();
        var old = plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m);
        var line = plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 400_000m);

        plan.RemoveService(line.Id);

        // Only the closed (Replaced) line still names it, and that one is no longer sold.
        plan.AddService(Guid.NewGuid(), Guid.NewGuid(), adviseId, 500_000m, 1, DiscountType.None, 0m)
            .SourceAdviseId.ShouldBe(adviseId);
    }

    [Fact]
    public void A_line_converted_from_scratch_stays_unlinked()
    {
        var plan = OpenPlan();
        var old = plan.AddService(Guid.NewGuid(), Guid.NewGuid(), null, 500_000m, 1, DiscountType.None, 0m);

        plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 400_000m)
            .SourceAdviseId.ShouldBeNull();
    }

    [Fact]
    public void A_slip_discount_applies_on_top_of_the_line_discounts()
    {
        var plan = OpenPlan(DiscountType.Percentage, 10m);
        AddLine(plan, 1_000_000m, quantity: 2);                                    // 2.000.000
        AddLine(plan, 1_000_000m, discountType: DiscountType.Money, discountValue: 200_000m); // 800.000

        plan.ServicesTotal.ShouldBe(2_800_000m);
        plan.PlanDiscountAmount.ShouldBe(280_000m);
        plan.TotalAmount.ShouldBe(2_520_000m);
    }

    [Fact]
    public void A_discount_never_exceeds_the_slip()
    {
        var plan = OpenPlan(DiscountType.Money, 10_000_000m);
        AddLine(plan, 1_000_000m);

        plan.PlanDiscountAmount.ShouldBe(1_000_000m);
        plan.TotalAmount.ShouldBe(0m);
    }

    [Fact]
    public void A_cancelled_line_is_worth_nothing_and_leaves_the_progress()
    {
        var plan = OpenPlan();
        var kept = AddLine(plan, 1_000_000m);
        var dropped = AddLine(plan, 4_000_000m);

        dropped.Cancel();

        plan.ServicesTotal.ShouldBe(1_000_000m);
        plan.ProgressPercent.ShouldBe(0);

        kept.Complete();
        plan.ProgressPercent.ShouldBe(100);
    }

    /// <summary>
    /// A "Chuyển đổi" line has been superseded and an "Đã chuyển" line has moved
    /// to another slip, so neither is charged here. Measured on the reference
    /// (staging, 2026-09-21): DT33 carries a 1.000.000 đ line plus a 909.091 đ
    /// <c>replaced</c> one and answers <c>totalPrice: 1000000</c>.
    /// </summary>
    [Fact]
    public void A_converted_or_transferred_line_is_not_charged_on_this_slip()
    {
        var plan = OpenPlan();
        AddLine(plan, 1_000_000m);
        AddLine(plan, 909_091m).SetInitialStatus(TreatmentServiceStatus.Replaced);
        AddLine(plan, 500_000m).SetInitialStatus(TreatmentServiceStatus.Transferred);

        plan.ServicesTotal.ShouldBe(1_000_000m);
        plan.TotalAmount.ShouldBe(1_000_000m);
        plan.ProgressPercent.ShouldBe(0);
    }

    [Fact]
    public void The_rollup_discount_and_what_is_owed_add_back_up_to_the_gross()
    {
        // The treatment-plan table prints "Tổng phiếu" − "Giảm giá" = "Thành tiền",
        // and reads the last two straight off this rollup, so the first has to be
        // recoverable from them.
        var plan = OpenPlan(DiscountType.Money, 820_000m);
        AddLine(plan, 2_500_000m, discountType: DiscountType.Money, discountValue: 100_000m);

        var rollup = _money.ForPlan(plan, new List<PatientPayment>());

        rollup.TotalPrice.ShouldBe(1_580_000m);
        rollup.Discount.ShouldBe(920_000m);
        (rollup.TotalPrice + rollup.Discount).ShouldBe(2_500_000m);
    }

    [Fact]
    public void A_cancelled_line_discounts_nothing()
    {
        var plan = OpenPlan();
        AddLine(plan, 1_000_000m);
        var dropped = AddLine(plan, 4_000_000m, discountType: DiscountType.Money, discountValue: 500_000m);

        dropped.Cancel();

        var rollup = _money.ForPlan(plan, new List<PatientPayment>());

        rollup.Discount.ShouldBe(0m);
        (rollup.TotalPrice + rollup.Discount).ShouldBe(1_000_000m);
    }

    [Fact]
    public void A_slip_closes_once_every_counted_line_is_done()
    {
        var plan = OpenPlan();
        var first = AddLine(plan, 1_000_000m);
        var second = AddLine(plan, 2_000_000m);

        first.Complete();
        plan.CloseIfAllServicesDone();
        plan.Status.ShouldBe(TreatmentPlanStatus.InProgress);

        second.Complete();
        plan.CloseIfAllServicesDone();
        plan.Status.ShouldBe(TreatmentPlanStatus.Completed);
    }

    [Fact]
    public void Cong_no_ton_sums_each_slips_unpaid_finished_work_and_never_goes_negative()
    {
        // Finished and unpaid: 1.000.000 is owed.
        var owed = OpenPlan();
        AddLine(owed, 1_000_000m).Complete();
        // Paid in full ahead of the work: Tạm ứng, not a negative debt.
        var prepaid = OpenPlan();
        AddLine(prepaid, 90_000_000m);

        var payments = new List<PatientPayment> { Pay(prepaid, 90_000_000m) };

        _money.UnpaidFinishedWork([owed, prepaid], payments).ShouldBe(1_000_000m);
        _money.UnpaidFinishedWork([prepaid], payments).ShouldBe(0m);
    }

    [Fact]
    public void Phai_thu_only_counts_the_lines_already_finished()
    {
        var plan = OpenPlan();
        var done = AddLine(plan, 1_000_000m);
        AddLine(plan, 3_000_000m);
        done.Complete();

        var payments = new List<PatientPayment>();
        var summary = _money.ForPlan(plan, payments);

        summary.TotalPrice.ShouldBe(4_000_000m);
        summary.CompletedValue.ShouldBe(1_000_000m);

        // Nothing paid yet, so the finished work is what the clinic may collect
        // now, while the whole slip is still owed.
        summary.Receivable.ShouldBe(1_000_000m);
        summary.Debt.ShouldBe(4_000_000m);
    }

    /// <summary>
    /// The slip discount is spread over the lines in proportion, so the share of
    /// a finished line is a repeating decimal as soon as the ratio is not exact.
    /// Đồng has no minor unit, and the table printed "204.545,455 đ" until this
    /// was rounded (R-459).
    /// </summary>
    [Fact]
    public void Phai_thu_stays_a_whole_dong_when_the_discount_does_not_divide()
    {
        // 2.750.000 over three lines, 500.000 off the slip, one 250.000 line done.
        var plan = OpenPlan(DiscountType.Money, 500_000m);
        var done = AddLine(plan, 250_000m);
        AddLine(plan, 1_500_000m);
        AddLine(plan, 1_000_000m);
        done.Complete();

        plan.ServicesTotal.ShouldBe(2_750_000m);
        plan.PlanDiscountAmount.ShouldBe(500_000m);

        // 250.000 − 500.000×250.000/2.750.000 = 204545,4545… → 204.545.
        plan.CompletedValue.ShouldBe(204_545m);
        plan.CompletedValue.ShouldBe(decimal.Truncate(plan.CompletedValue));

        var summary = _money.ForPlan(plan, new List<PatientPayment>());
        summary.CompletedValue.ShouldBe(204_545m);
        summary.Receivable.ShouldBe(204_545m);
    }

    /// <summary>
    /// BA item 23: a voucher slip was collected at its pre-voucher price. What a
    /// line can be charged is its price less its share of the slip discount, and
    /// the charged lines add back up to Thành tiền — never to Tổng phiếu.
    /// </summary>
    [Fact]
    public void A_line_is_charged_its_price_less_its_share_of_the_voucher()
    {
        // 18.000.000 over two lines, a 1.800.000 voucher on the slip.
        var plan = OpenPlan();
        var implant = AddLine(plan, 12_000_000m);
        var crown = AddLine(plan, 6_000_000m);
        plan.ApplyVoucher(1_800_000m);

        plan.ServicesTotal.ShouldBe(18_000_000m);
        plan.PlanDiscountAmount.ShouldBe(1_800_000m);
        plan.TotalAmount.ShouldBe(16_200_000m);

        plan.ChargedAmountOf(implant).ShouldBe(10_800_000m);
        plan.ChargedAmountOf(crown).ShouldBe(5_400_000m);
        (plan.ChargedAmountOf(implant) + plan.ChargedAmountOf(crown)).ShouldBe(plan.TotalAmount);
    }

    /// <summary>
    /// The shares are whole đồng each and still add up to the discount exactly:
    /// the rounding leftover goes on the largest line.
    /// </summary>
    [Fact]
    public void Discount_shares_are_whole_dong_and_add_up_to_the_discount()
    {
        // 500.000 over 2.750.000: 45454,5… + 272727,2… + 181818,1… rounds to
        // 45.455 + 272.727 + 181.818 = 500.000 — and when the rounding does not
        // land, the largest line absorbs the difference.
        var plan = OpenPlan(DiscountType.Money, 500_000m);
        var small = AddLine(plan, 250_000m);
        var large = AddLine(plan, 1_500_000m);
        var mid = AddLine(plan, 1_000_000m);

        var shares = plan.DiscountShares();
        shares[small.Id].ShouldBe(45_455m);
        shares[large.Id].ShouldBe(272_727m);
        shares[mid.Id].ShouldBe(181_818m);

        // Three equal lines with a discount that does not split in three.
        var thirds = OpenPlan(DiscountType.Money, 100_000m);
        var a = AddLine(thirds, 1_000_000m);
        var b = AddLine(thirds, 1_000_000m);
        var c = AddLine(thirds, 1_000_000m);

        var thirdShares = thirds.DiscountShares();
        foreach (var share in thirdShares.Values)
        {
            share.ShouldBe(decimal.Truncate(share));
        }
        (thirdShares[a.Id] + thirdShares[b.Id] + thirdShares[c.Id]).ShouldBe(100_000m);
        (thirds.ChargedAmountOf(a) + thirds.ChargedAmountOf(b) + thirds.ChargedAmountOf(c))
            .ShouldBe(thirds.TotalAmount);
    }

    /// <summary>
    /// A voucher on top of a percentage slip discount and a line discount: the
    /// share is taken from what the line is worth after its own discount, and a
    /// cancelled line is charged nothing and takes no share.
    /// </summary>
    [Fact]
    public void A_cancelled_line_is_charged_nothing_and_takes_no_share_of_the_voucher()
    {
        var plan = OpenPlan(DiscountType.Percentage, 10m);
        var kept = AddLine(plan, 2_000_000m, discountType: DiscountType.Money, discountValue: 200_000m);
        var other = AddLine(plan, 1_200_000m);
        var cancelled = AddLine(plan, 5_000_000m);
        cancelled.Cancel();
        plan.ApplyVoucher(300_000m);

        // 1.800.000 + 1.200.000 = 3.000.000; 10% = 300.000; + voucher = 600.000.
        plan.ServicesTotal.ShouldBe(3_000_000m);
        plan.PlanDiscountAmount.ShouldBe(600_000m);

        plan.ChargedAmountOf(cancelled).ShouldBe(0m);
        plan.ChargedAmountOf(kept).ShouldBe(1_800_000m - 360_000m);
        plan.ChargedAmountOf(other).ShouldBe(1_200_000m - 240_000m);
        (plan.ChargedAmountOf(kept) + plan.ChargedAmountOf(other)).ShouldBe(plan.TotalAmount);
    }

    /// <summary>A voucher larger than the slip leaves every line charged nothing.</summary>
    [Fact]
    public void A_voucher_that_covers_the_slip_leaves_nothing_to_collect()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 500_000m);
        plan.ApplyVoucher(900_000m);

        plan.TotalAmount.ShouldBe(0m);
        plan.ChargedAmountOf(line).ShouldBe(0m);
    }

    /// <summary>A percentage that does not land on a whole đồng is rounded too.</summary>
    /// <summary>
    /// R-586: the payment dialog's plan block opens on the gross prices and
    /// every discount, the lines' own included: 250.000 − 50.000 = 200.000.
    /// </summary>
    [Fact]
    public void The_gross_total_less_every_discount_is_what_the_slip_charges()
    {
        var plan = OpenPlan(DiscountType.Money, 10_000m);
        AddLine(plan, 250_000m, 1, DiscountType.Money, 50_000m);
        AddLine(plan, 100_000m, 2, DiscountType.Percentage, 10m);
        var cancelled = AddLine(plan, 999_000m, 1, DiscountType.Money, 1_000m);
        cancelled.Cancel();

        plan.ServicesGrossTotal.ShouldBe(450_000m);
        plan.ServicesDiscountAmount.ShouldBe(70_000m);
        plan.ServicesTotal.ShouldBe(380_000m);
        plan.PlanDiscountAmount.ShouldBe(10_000m);
        plan.TotalDiscountAmount.ShouldBe(80_000m);
        plan.TotalAmount.ShouldBe(370_000m);
        (plan.ServicesGrossTotal - plan.TotalDiscountAmount).ShouldBe(plan.TotalAmount);
    }

    [Fact]
    public void A_percentage_discount_is_rounded_to_a_whole_dong()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 333_333m, discountType: DiscountType.Percentage, discountValue: 7m);

        // 333.333 × 7% = 23333,31 → 23.333.
        line.DiscountAmount.ShouldBe(23_333m);
        line.EffectiveAmount.ShouldBe(310_000m);
    }

    [Fact]
    public void Paying_more_than_the_finished_work_shows_as_paid_uncompleted()
    {
        var plan = OpenPlan();
        var done = AddLine(plan, 1_000_000m);
        AddLine(plan, 3_000_000m);
        done.Complete();

        var summary = _money.ForPlan(plan, [Pay(plan, 2_500_000m)]);

        summary.TotalPaid.ShouldBe(2_500_000m);
        summary.Receivable.ShouldBe(-1_500_000m);   // the UI clamps this at zero
        summary.PaidUncompleted.ShouldBe(1_500_000m);
        summary.Debt.ShouldBe(1_500_000m);          // 4tr slip, 2,5tr collected
    }

    [Fact]
    public void A_refund_takes_money_back_out_of_the_rollup()
    {
        var plan = OpenPlan();
        AddLine(plan, 2_000_000m).Complete();

        var summary = _money.ForPlan(plan, [
            Pay(plan, 2_000_000m),
            Pay(plan, 500_000m, PatientPaymentKind.Refund)
        ]);

        summary.TotalPaid.ShouldBe(2_000_000m);
        summary.TotalRefund.ShouldBe(500_000m);
        summary.Receivable.ShouldBe(500_000m);
        summary.Debt.ShouldBe(500_000m);
    }

    [Fact]
    public void Money_held_for_the_patient_is_what_was_topped_up_less_what_was_spent()
    {
        var plan = OpenPlan();
        AddLine(plan, 1_000_000m);

        var payments = new List<PatientPayment>
        {
            Pay(plan, 3_000_000m, PatientPaymentKind.Prepaid),
            Pay(plan, 1_000_000m, PatientPaymentKind.Payment, PaymentMethodKind.OutstandingDebt)
        };

        _money.HeldForPatient(payments).ShouldBe(2_000_000m);
    }

    [Fact]
    public void Held_money_never_goes_negative()
    {
        var plan = OpenPlan();
        var payments = new List<PatientPayment>
        {
            Pay(plan, 500_000m, PatientPaymentKind.Payment, PaymentMethodKind.OutstandingDebt)
        };

        _money.HeldForPatient(payments).ShouldBe(0m);
    }

    [Fact]
    public void Held_money_cannot_belong_to_a_slip()
    {
        var plan = OpenPlan();

        Should.Throw<BusinessException>(() => PatientPayment.Record(
                Guid.NewGuid(),
                _patientId,
                _branchId,
                PatientPaymentKind.Prepaid,
                PaymentMethodKind.Cash,
                100_000m,
                "GH26-0001",
                _dentistId,
                DateTimeOffset.UtcNow,
                plan.Id))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Billing.InvalidInvoiceTransition);
    }

    [Fact]
    public void A_payment_must_name_its_slip()
    {
        Should.Throw<BusinessException>(() => PatientPayment.Record(
                Guid.NewGuid(),
                _patientId,
                _branchId,
                PatientPaymentKind.Payment,
                PaymentMethodKind.Cash,
                100_000m,
                "PT26-0001",
                _dentistId,
                DateTimeOffset.UtcNow))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Billing.InvalidInvoiceTransition);
    }

    [Fact]
    public void A_money_movement_is_always_positive()
    {
        var plan = OpenPlan();

        Should.Throw<BusinessException>(() => Pay(plan, 0m))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.Billing.InsufficientPaymentAmount);
    }

    [Fact]
    public void A_finished_line_cannot_be_cancelled()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        line.Complete();

        Should.Throw<BusinessException>(() => line.Cancel())
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition);
    }
    [Fact]
    public void A_finished_line_goes_back_to_work_when_a_step_is_re_opened()
    {
        // Un-ticking Hoàn thành on the last open công đoạn has to carry the line
        // back with it, or the row would keep reading "Hoàn thành" over a step
        // that is open again.
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        line.Complete();
        line.IsCompleted.ShouldBeTrue();

        line.Reopen();

        line.Status.ShouldBe(TreatmentServiceStatus.InProgress);
        line.IsCompleted.ShouldBeFalse();
    }

    [Fact]
    public void Re_opening_a_line_that_was_never_finished_changes_nothing()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);

        line.Reopen();

        line.Status.ShouldBe(TreatmentServiceStatus.Created);
    }

    [Fact]
    public void A_cancelled_line_stays_closed_when_a_step_is_re_opened()
    {
        // Cancelling is a decision about the line; its công đoạn do not overturn it.
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        line.Cancel();

        Should.Throw<BusinessException>(() => line.Reopen())
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition);
    }

    [Fact]
    public void A_closed_slip_re_opens_once_one_of_its_lines_is_back_at_work()
    {
        var plan = OpenPlan();
        var first = AddLine(plan, 1_000_000m);
        var second = AddLine(plan, 500_000m);
        // TreatmentPlan.Open already lands InProgress — no approval step here.

        first.Complete();
        second.Complete();
        plan.CloseIfAllServicesDone();
        plan.Status.ShouldBe(TreatmentPlanStatus.Completed);

        second.Reopen();
        plan.ReopenIfAnyServiceActive();

        plan.Status.ShouldBe(TreatmentPlanStatus.InProgress);
    }

    [Fact]
    public void A_closed_slip_stays_closed_while_every_line_is_still_finished()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        line.Complete();
        plan.CloseIfAllServicesDone();

        plan.ReopenIfAnyServiceActive();

        plan.Status.ShouldBe(TreatmentPlanStatus.Completed);
    }

    /// <summary>R-1230 (owner 2026-11-13): "Khôi phục" takes a "Hủy dịch vụ" line back to work, so it charges again.</summary>
    [Fact]
    public void A_restored_line_is_charged_again()
    {
        var plan = OpenPlan();
        AddLine(plan, 1_000_000m);
        var dropped = AddLine(plan, 4_000_000m);
        dropped.Cancel();
        plan.ServicesTotal.ShouldBe(1_000_000m);

        plan.RestoreService(dropped.Id);

        dropped.Status.ShouldBe(TreatmentServiceStatus.Created);
        plan.ServicesTotal.ShouldBe(5_000_000m);
    }

    [Fact]
    public void Only_a_cancelled_line_can_be_restored()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);

        Should.Throw<BusinessException>(() => plan.RestoreService(line.Id))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.ServiceNotCancelled);
    }

    [Fact]
    public void A_cancelled_slip_restores_none_of_its_lines()
    {
        var plan = OpenPlan();
        var line = AddLine(plan, 1_000_000m);
        line.Cancel();
        plan.Cancel();

        Should.Throw<BusinessException>(() => plan.RestoreService(line.Id))
            .Code.ShouldBe(BlueDentalDomainErrorCodes.TreatmentManagement.ServiceRestorePlanCancelled);
    }

    [Fact]
    public void A_slip_closed_by_a_cancel_re_opens_when_the_line_is_restored()
    {
        var plan = OpenPlan();
        var done = AddLine(plan, 1_000_000m);
        var dropped = AddLine(plan, 500_000m);
        done.Complete();
        dropped.Cancel();
        plan.CloseIfAllServicesDone();
        plan.Status.ShouldBe(TreatmentPlanStatus.Completed);

        plan.RestoreService(dropped.Id);
        plan.ReopenIfAnyServiceActive();

        plan.Status.ShouldBe(TreatmentPlanStatus.InProgress);
    }

    [Fact]
    public void A_new_line_is_born_without_a_slot()
    {
        // Until the clinic drags something, the slip reads newest first — which
        // only works while every line is still unnumbered.
        var plan = OpenPlan();

        AddLine(plan, 1_000_000m).SortOrder.ShouldBe(0);
        AddLine(plan, 2_000_000m).SortOrder.ShouldBe(0);
    }

    [Fact]
    public void A_dragged_line_renumbers_the_ones_it_passes()
    {
        var plan = OpenPlan();
        var first = AddLine(plan, 1_000_000m);
        var second = AddLine(plan, 2_000_000m);
        var third = AddLine(plan, 3_000_000m);

        plan.ReorderService(first.Id, 3);

        second.SortOrder.ShouldBe(1);
        third.SortOrder.ShouldBe(2);
        first.SortOrder.ShouldBe(3);
    }

    [Fact]
    public void A_drop_past_the_end_lands_on_the_last_slot()
    {
        var plan = OpenPlan();
        var first = AddLine(plan, 1_000_000m);
        AddLine(plan, 2_000_000m);

        plan.ReorderService(first.Id, 99);

        first.SortOrder.ShouldBe(2);
    }

    [Fact]
    public void Converting_a_line_closes_it_and_writes_the_one_that_replaces_it()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);
        var newServiceId = Guid.NewGuid();

        var line = plan.ConvertService(old.Id, Guid.NewGuid(), newServiceId, 400_000m, 1, 400_000m);

        old.Status.ShouldBe(TreatmentServiceStatus.Replaced);
        old.ReplacedId.ShouldBe(line.Id);
        line.ReplacedId.ShouldBe(old.Id);
        line.ServiceId.ShouldBe(newServiceId);
        line.Status.ShouldBe(TreatmentServiceStatus.Created);
        line.EffectiveAmount.ShouldBe(400_000m);
    }

    [Fact]
    public void A_converted_line_is_no_longer_worth_anything_to_the_slip()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);

        plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 400_000m);

        plan.TotalAmount.ShouldBe(400_000m);
    }

    [Fact]
    public void Charging_less_than_the_list_price_shows_up_as_a_discount()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);

        var line = plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 1_000_000m, 2, 1_500_000m);

        line.Price.ShouldBe(1_000_000m);
        line.Quantity.ShouldBe(2);
        line.DiscountAmount.ShouldBe(500_000m);
        line.EffectiveAmount.ShouldBe(1_500_000m);
    }

    [Fact]
    public void A_conversion_cannot_charge_more_than_the_new_service_costs()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);

        Should.Throw<BusinessException>(
            () => plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 900_000m));
    }

    [Fact]
    public void A_finished_line_cannot_be_converted()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);
        old.Complete();

        Should.Throw<BusinessException>(
            () => plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 400_000m, 1, 400_000m));
    }

    [Fact]
    public void Money_already_collected_follows_the_service_it_was_paid_for()
    {
        var plan = OpenPlan();
        var old = AddLine(plan, 3_500_000m);
        var newLineId = Guid.NewGuid();
        var receipt = PatientPayment.Record(
            Guid.NewGuid(),
            _patientId,
            _branchId,
            PatientPaymentKind.Payment,
            PaymentMethodKind.Cash,
            1_000_000m,
            "PT26-0001",
            _dentistId,
            DateTimeOffset.UtcNow,
            plan.Id,
            lines: [(old.Id, 1_000_000m)],
            lineIdFactory: Guid.NewGuid);

        var moved = receipt.Redirect(old.Id, newLineId, 400_000m, Guid.NewGuid);

        moved.ShouldBe(400_000m);
        receipt.AmountFor(newLineId).ShouldBe(400_000m);
        // The rest stays where it was, for the dialog's "Xử lý chênh lệch" to settle.
        receipt.AmountFor(old.Id).ShouldBe(600_000m);
        receipt.Amount.ShouldBe(1_000_000m);
    }

}

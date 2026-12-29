using System;
using System.Linq;
using BlueDental.TreatmentManagement;
using BlueDental.TreatmentManagement.Values;
using Volo.Abp;
using Xunit;

namespace BlueDental.Domain.Tests.TreatmentManagement;

public class PatientAdviseTests
{
    private readonly Guid _patientId = Guid.NewGuid();
    private readonly Guid _branchId = Guid.NewGuid();
    private readonly Guid _patientDiagnosisId = Guid.NewGuid();
    private readonly Guid _diagnosisId = Guid.NewGuid();
    private readonly Guid _serviceId = Guid.NewGuid();
    private readonly Guid _staffId = Guid.NewGuid();

    private PatientAdvise CreateAdvise(
        decimal price = 1_000_000m,
        int quantity = 1,
        DiscountType discountType = DiscountType.None,
        decimal discountValue = 0m)
    {
        return PatientAdvise.Offer(
            Guid.NewGuid(),
            _patientId,
            _branchId,
            _patientDiagnosisId,
            _diagnosisId,
            _serviceId,
            _staffId,
            "TV26-0001",
            originalPrice: 1_200_000m,
            price: price,
            quantity: quantity,
            teeth: new[] { new ToothSelection(36, selected: true) },
            discountType: discountType,
            discountValue: discountValue);
    }

    [Fact]
    public void Should_Offer_Advise_As_Created()
    {
        var advise = CreateAdvise();

        Assert.Equal(PatientAdviseStatus.Created, advise.Status);
        Assert.Null(advise.TreatmentPlanId);
        Assert.Equal(1_000_000m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Reject_Non_Positive_Quantity()
    {
        Assert.Throws<BusinessException>(() => CreateAdvise(quantity: 0));
    }

    [Fact]
    public void Should_Compute_Gross_Amount_From_Price_And_Quantity()
    {
        var advise = CreateAdvise(price: 500_000m, quantity: 3);

        Assert.Equal(1_500_000m, advise.GrossAmount);
        Assert.Equal(1_500_000m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Apply_Percentage_Discount()
    {
        var advise = CreateAdvise(price: 1_000_000m, quantity: 2,
            discountType: DiscountType.Percentage, discountValue: 10m);

        Assert.Equal(200_000m, advise.DiscountAmount);
        Assert.Equal(1_800_000m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Apply_Money_Discount()
    {
        var advise = CreateAdvise(discountType: DiscountType.Money, discountValue: 300_000m);

        Assert.Equal(300_000m, advise.DiscountAmount);
        Assert.Equal(700_000m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Reject_Percentage_Discount_Above_100()
    {
        Assert.Throws<BusinessException>(() =>
            CreateAdvise(discountType: DiscountType.Percentage, discountValue: 120m));
    }

    [Fact]
    public void Should_Reject_Money_Discount_Above_Line_Total()
    {
        Assert.Throws<BusinessException>(() =>
            CreateAdvise(price: 100_000m, discountType: DiscountType.Money, discountValue: 200_000m));
    }

    [Fact]
    public void Should_Never_Discount_Below_Zero()
    {
        var advise = CreateAdvise(price: 1_000_000m,
            discountType: DiscountType.Money, discountValue: 900_000m);

        advise.ApplyVoucher(500_000m);

        Assert.Equal(1_000_000m, advise.DiscountAmount);
        Assert.Equal(0m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Convert_Into_Treatment_Plan_Once()
    {
        var advise = CreateAdvise();
        var planId = Guid.NewGuid();

        advise.Accept();
        advise.ConvertTo(planId);

        Assert.Equal(PatientAdviseStatus.Converted, advise.Status);
        Assert.Equal(planId, advise.TreatmentPlanId);
        Assert.Throws<BusinessException>(() => advise.ConvertTo(Guid.NewGuid()));
    }

    [Fact]
    public void Should_Not_Convert_A_Rejected_Advise()
    {
        var advise = CreateAdvise();
        advise.Reject();

        Assert.Throws<BusinessException>(() => advise.ConvertTo(Guid.NewGuid()));
    }

    [Fact]
    public void Should_Not_Edit_A_Converted_Advise()
    {
        var advise = CreateAdvise();
        advise.ConvertTo(Guid.NewGuid());

        Assert.Throws<BusinessException>(() => advise.ChangePricing(1m, 1));
        Assert.Throws<BusinessException>(() => advise.ApplyDiscount(DiscountType.Money, 1m));
        Assert.Throws<BusinessException>(() => advise.MoveToGroup(Guid.NewGuid()));
    }

    [Fact]
    public void Should_Not_Cancel_A_Converted_Advise()
    {
        var advise = CreateAdvise();
        advise.ConvertTo(Guid.NewGuid());

        Assert.Throws<BusinessException>(() => advise.Cancel());
    }

    [Fact]
    public void Should_Go_Back_To_Accepted_When_Its_Plan_Is_Deleted()
    {
        var advise = CreateAdvise();
        advise.Accept();
        advise.ConvertTo(Guid.NewGuid());

        advise.ReleaseFromPlan();

        Assert.Equal(PatientAdviseStatus.Accepted, advise.Status);
        Assert.Null(advise.TreatmentPlanId);
        // Free for the next slip.
        var nextPlanId = Guid.NewGuid();
        advise.ConvertTo(nextPlanId);
        Assert.Equal(nextPlanId, advise.TreatmentPlanId);
    }

    [Fact]
    public void Should_Only_Release_A_Converted_Advise()
    {
        var advise = CreateAdvise();
        advise.Accept();

        Assert.Throws<BusinessException>(() => advise.ReleaseFromPlan());
    }

    [Fact]
    public void Should_Not_Attach_The_Same_Image_Twice()
    {
        var advise = CreateAdvise();
        var imageId = Guid.NewGuid();

        advise.AttachImage(imageId);
        advise.AttachImage(imageId);

        Assert.Single(advise.ImageIds);

        advise.DetachImage(imageId);
        Assert.Empty(advise.ImageIds);
    }

    // R-1399: "Chuyển đổi dịch vụ" on the slip carries the consulting line along.
    private (PatientAdvise Advise, TreatmentPlan Plan, TreatmentService Old) PullIntoSlip()
    {
        var advise = CreateAdvise(discountType: DiscountType.Money, discountValue: 100_000m);
        var plan = TreatmentPlan.Open(Guid.NewGuid(), _patientId, _staffId, _branchId, "DT01", "Kế hoạch");
        advise.Accept();
        advise.ConvertTo(plan.Id);
        var old = plan.AddService(Guid.NewGuid(), _serviceId, advise.Id, advise.Price, advise.Quantity,
            advise.DiscountType, advise.DiscountValue, advise.Teeth);
        return (advise, plan, old);
    }

    [Fact]
    public void Should_Take_The_Converted_Service_Price_And_Teeth()
    {
        var (advise, plan, old) = PullIntoSlip();
        var newServiceId = Guid.NewGuid();

        var line = plan.ConvertService(old.Id, Guid.NewGuid(), newServiceId, 3_000_000m, 2, 5_000_000m,
            new[] { new ToothSelection(11, selected: true), new ToothSelection(21, selected: true) });
        advise.FollowConversion(line);

        Assert.Equal(PatientAdviseStatus.Converted, advise.Status);
        Assert.Equal(plan.Id, advise.TreatmentPlanId);
        Assert.Equal(newServiceId, advise.ServiceId);
        Assert.Equal(3_000_000m, advise.Price);
        Assert.Equal(2, advise.Quantity);
        Assert.Equal(DiscountType.Money, advise.DiscountType);
        Assert.Equal(1_000_000m, advise.DiscountValue);
        Assert.Equal(line.EffectiveAmount, advise.EffectiveAmount);
        Assert.Equal(new[] { 11, 21 }, advise.Teeth.Select(t => t.ToothCode));
        // What the consulting line was for stays: the diagnosis, the staff, the code.
        Assert.Equal(_diagnosisId, advise.DiagnosisId);
        Assert.Equal(_patientDiagnosisId, advise.PatientDiagnosisId);
        Assert.Equal(_staffId, advise.StaffId);
        Assert.Equal("TV26-0001", advise.Code);
    }

    [Fact]
    public void Should_Follow_A_Chain_Of_Conversions_To_The_Last_One()
    {
        var (advise, plan, old) = PullIntoSlip();

        var second = plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 2_000_000m, 1, 2_000_000m);
        advise.FollowConversion(second);
        var third = plan.ConvertService(second.Id, Guid.NewGuid(), Guid.NewGuid(), 700_000m, 1, 600_000m);
        advise.FollowConversion(third);

        Assert.Equal(advise.Id, third.SourceAdviseId);
        Assert.Equal(third.ServiceId, advise.ServiceId);
        Assert.Equal(600_000m, advise.EffectiveAmount);
    }

    [Fact]
    public void Should_Only_Follow_A_Line_Of_Its_Own_Slip()
    {
        var (advise, plan, old) = PullIntoSlip();
        var line = plan.ConvertService(old.Id, Guid.NewGuid(), Guid.NewGuid(), 500_000m, 1, 500_000m);

        // A line opened from another consulting line.
        var stranger = plan.AddService(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 1m, 1, DiscountType.None, 0m);
        Assert.Throws<BusinessException>(() => advise.FollowConversion(stranger));

        // The same line, but the advise is no longer on that slip.
        advise.ReleaseFromPlan();
        Assert.Throws<BusinessException>(() => advise.FollowConversion(line));
        Assert.Equal(1_000_000m, advise.Price);
    }
}

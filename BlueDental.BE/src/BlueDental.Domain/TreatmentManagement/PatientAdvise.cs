using System;
using System.Collections.Generic;
using System.Linq;
using BlueDental.TreatmentManagement.Values;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;
using BlueDental.Values;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// A priced consulting line offered to a patient for one service on one set of
/// teeth (Tư vấn).
///
/// Reference: <c>GET /api/v1/patient-advises</c>. Advises are the priced bridge
/// between a <see cref="PatientDiagnosis"/> and a <see cref="TreatmentPlan"/>.
/// </summary>
public class PatientAdvise : FullAuditedAggregateRoot<Guid>
{
    private readonly List<ToothSelection> _teeth = new();
    private readonly List<Guid> _imageIds = new();

    public Guid PatientId { get; private set; }
    public Guid ClinicBranchId { get; private set; }

    /// <summary>Service being offered (Danh mục dịch vụ).</summary>
    public Guid ServiceId { get; private set; }

    /// <summary>
    /// Diagnosis catalog entry this advise answers, when it names one.
    ///
    /// Null since 2026-09-22: "BE:Perm:CreateServiceSlip" raises a slip straight off a
    /// service, and the reference does not file a chẩn đoán for it. A line
    /// raised from a diagnosis row still carries both.
    /// </summary>
    public Guid? DiagnosisId { get; private set; }

    /// <summary>The patient-specific diagnosis this advise was raised from.</summary>
    public Guid? PatientDiagnosisId { get; private set; }

    /// <summary>Set once the advise has been pulled into a treatment plan.</summary>
    public Guid? TreatmentPlanId { get; private set; }

    /// <summary>Optional grouping bucket (Nhóm tư vấn).</summary>
    public Guid? AdviseGroupId { get; private set; }

    public Guid StaffId { get; private set; }
    public Guid? SecondStaffId { get; private set; }

    public string Code { get; private set; } = string.Empty;
    public string? Note { get; private set; }

    /// <summary>Catalog list price at the time of consulting.</summary>
    public decimal OriginalPrice { get; private set; }

    /// <summary>Agreed unit price (may differ from <see cref="OriginalPrice"/>).</summary>
    public decimal Price { get; private set; }

    public int Quantity { get; private set; }

    public DiscountType DiscountType { get; private set; }
    public decimal DiscountValue { get; private set; }

    /// <summary>Discount contributed by an applied voucher, when any.</summary>
    public decimal? VoucherDiscountAmount { get; private set; }

    public PatientAdviseStatus Status { get; private set; }

    /// <summary>Display order inside the consulting tab (reference: <c>sortOrder</c>).</summary>
    public int SortOrder { get; private set; }

    public IReadOnlyCollection<ToothSelection> Teeth => _teeth.AsReadOnly();
    public IReadOnlyCollection<Guid> ImageIds => _imageIds.AsReadOnly();

    /// <summary>
    /// The service's name, ĐVT and code when the line was consulted (R-1385). A
    /// slip opened from this line takes them over, however Danh mục names the
    /// service by then. Null only when the service was missing from the catalog
    /// altogether at the backfill: readers then fall back to the catalog.
    /// </summary>
    public string? ServiceName { get; private set; }
    public string? ServiceUnit { get; private set; }
    public string? ServiceCode { get; private set; }

    /// <summary>The snapshot, when the line carries one.</summary>
    public ServiceSnapshot? SoldAs =>
        string.IsNullOrWhiteSpace(ServiceName) ? null : new ServiceSnapshot(ServiceName, ServiceUnit, ServiceCode);

    /// <summary>Line total before discount.</summary>
    public decimal GrossAmount => AdvisePricing.Gross(Price, Quantity);

    /// <summary>Discount resolved into an absolute amount.</summary>
    public decimal DiscountAmount =>
        AdvisePricing.Discount(GrossAmount, DiscountType, DiscountValue, VoucherDiscountAmount);

    /// <summary>Amount the patient is expected to pay for this line.</summary>
    public decimal EffectiveAmount => GrossAmount - DiscountAmount;

    protected PatientAdvise() { }

    public static PatientAdvise Offer(
        Guid id,
        Guid patientId,
        Guid clinicBranchId,
        Guid? patientDiagnosisId,
        Guid? diagnosisId,
        Guid serviceId,
        Guid staffId,
        string code,
        decimal originalPrice,
        decimal price,
        int quantity,
        IEnumerable<ToothSelection> teeth,
        DiscountType discountType = DiscountType.None,
        decimal discountValue = 0m,
        int sortOrder = 0,
        string? note = null,
        Guid? secondStaffId = null,
        Guid? adviseGroupId = null)
    {
        Check.NotNullOrWhiteSpace(code, nameof(code));

        if (quantity <= 0)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseQuantity,
                "Advise quantity must be greater than zero.");
        }

        if (price < 0m || originalPrice < 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.NegativePaymentAmount,
                "Advise prices must not be negative.");
        }

        var toothList = teeth?.ToList() ?? new List<ToothSelection>();
        if (toothList.Count == 0)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.EmptyToothSelection,
                "An advise must cover at least one tooth.");
        }

        var advise = new PatientAdvise
        {
            Id = id,
            PatientId = patientId,
            ClinicBranchId = clinicBranchId,
            PatientDiagnosisId = patientDiagnosisId,
            DiagnosisId = diagnosisId,
            ServiceId = serviceId,
            StaffId = staffId,
            SecondStaffId = secondStaffId,
            AdviseGroupId = adviseGroupId,
            Code = code,
            OriginalPrice = originalPrice,
            Price = price,
            Quantity = quantity,
            SortOrder = sortOrder,
            Note = note,
            Status = PatientAdviseStatus.Created
        };

        advise.ApplyDiscount(discountType, discountValue);
        advise._teeth.AddRange(toothList);
        return advise;
    }

    /// <summary>Writes the snapshot once, as the line is consulted.</summary>
    public PatientAdvise StampService(ServiceSnapshot snapshot)
    {
        if (ServiceName is not null)
        {
            throw new InvalidOperationException("A consulting line keeps the service it was offered as.");
        }

        ServiceName = snapshot.Name;
        ServiceUnit = snapshot.Unit;
        ServiceCode = snapshot.Code;
        return this;
    }

    public PatientAdvise ApplyDiscount(DiscountType discountType, decimal discountValue)
    {
        GuardEditable();
        AdvisePricing.EnsureDiscountValid(GrossAmount, discountType, discountValue);

        DiscountType = discountType;
        DiscountValue = discountValue;
        return this;
    }

    public PatientAdvise ApplyVoucher(decimal voucherDiscountAmount)
    {
        GuardEditable();

        if (voucherDiscountAmount < 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidDiscount,
                "Voucher discount must not be negative.");
        }

        VoucherDiscountAmount = voucherDiscountAmount;
        return this;
    }

    public PatientAdvise ChangePricing(decimal price, int quantity)
    {
        GuardEditable();

        AdvisePricing.EnsurePricingValid(price, quantity);

        Price = price;
        Quantity = quantity;
        return this;
    }

    public PatientAdvise MoveToGroup(Guid? adviseGroupId)
    {
        GuardEditable();
        AdviseGroupId = adviseGroupId;
        return this;
    }

    public PatientAdvise Reorder(int sortOrder)
    {
        SortOrder = sortOrder;
        return this;
    }

    public PatientAdvise AttachImage(Guid imageId)
    {
        if (!_imageIds.Contains(imageId))
        {
            _imageIds.Add(imageId);
        }

        return this;
    }

    public PatientAdvise DetachImage(Guid imageId)
    {
        _imageIds.Remove(imageId);
        return this;
    }

    public PatientAdvise Accept()
    {
        if (Status != PatientAdviseStatus.Created)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                $"Only a newly created advise can be accepted (current: {Status}).");
        }

        Status = PatientAdviseStatus.Accepted;
        return this;
    }

    public PatientAdvise Reject()
    {
        if (Status is PatientAdviseStatus.Converted or PatientAdviseStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                $"An advise in status {Status} can no longer be rejected.");
        }

        Status = PatientAdviseStatus.Rejected;
        return this;
    }

    /// <summary>Pulls this advise into a treatment plan; the line becomes immutable.</summary>
    public PatientAdvise ConvertTo(Guid treatmentPlanId)
    {
        if (Status is PatientAdviseStatus.Rejected or PatientAdviseStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                $"An advise in status {Status} cannot be converted into a treatment plan.");
        }

        if (Status == PatientAdviseStatus.Converted)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                "This advise has already been converted.");
        }

        TreatmentPlanId = treatmentPlanId;
        Status = PatientAdviseStatus.Converted;
        return this;
    }

    /// <summary>
    /// The slip this advise was pulled into has been deleted: the line goes back
    /// to accepted, free to be opened into a new slip.
    /// </summary>
    public PatientAdvise ReleaseFromPlan()
    {
        if (Status != PatientAdviseStatus.Converted)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                $"Only a converted advise can be released from its plan (current: {Status}).");
        }

        TreatmentPlanId = null;
        Status = PatientAdviseStatus.Accepted;
        return this;
    }

    /// <summary>
    /// "Chuyển đổi dịch vụ" on the slip line this advise was pulled into (BA
    /// 2026-12-29, R-1399): the consulting line now reads as the line that took
    /// its place — service, name, giá gốc, đơn giá, số lượng, discount and teeth —
    /// so Phiếu tư vấn stops showing the price that was corrected on the slip.
    /// It stays converted: it is still that slip's line. What it was raised from
    /// (chẩn đoán, staff, code, note, group) is kept. The line's money discount
    /// already holds what the patient is charged, so a voucher share the advise
    /// carried is dropped — the slip line never took it over.
    /// </summary>
    public PatientAdvise FollowConversion(TreatmentService line)
    {
        if (Status != PatientAdviseStatus.Converted
            || TreatmentPlanId != line.TreatmentPlanId
            || line.SourceAdviseId != Id)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                "Only the slip line a converted advise was pulled into can be followed.");
        }

        ServiceId = line.ServiceId;
        ServiceName = line.ServiceName;
        ServiceUnit = line.ServiceUnit;
        ServiceCode = line.ServiceCode;
        OriginalPrice = line.OriginalPrice;
        Price = line.Price;
        Quantity = line.Quantity;
        DiscountType = line.DiscountType;
        DiscountValue = line.DiscountValue;
        VoucherDiscountAmount = null;

        // Fresh copies: an owned value belongs to one owner only.
        _teeth.Clear();
        _teeth.AddRange(line.Teeth.Select(t =>
            new ToothSelection(t.ToothCode, t.Selected, t.Top, t.Right, t.Bottom, t.Left, t.Center)));
        return this;
    }

    public PatientAdvise Cancel()
    {
        if (Status == PatientAdviseStatus.Converted)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                "A converted advise cannot be cancelled; cancel the treatment service instead.");
        }

        Status = PatientAdviseStatus.Cancelled;
        return this;
    }

    /// <summary>
    /// "Xoá dịch vụ tư vấn" removes the line for good (the reference calls
    /// <c>DELETE patient-advises/{id}</c>). One already pulled into a treatment
    /// plan is that plan's line now, so it stays.
    /// </summary>
    public void EnsureDeletable()
    {
        if (Status == PatientAdviseStatus.Converted)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                "A converted advise cannot be deleted; it belongs to a treatment plan.");
        }
    }

    private void GuardEditable()
    {
        if (Status is PatientAdviseStatus.Converted or PatientAdviseStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                $"An advise in status {Status} can no longer be edited.");
        }
    }
}

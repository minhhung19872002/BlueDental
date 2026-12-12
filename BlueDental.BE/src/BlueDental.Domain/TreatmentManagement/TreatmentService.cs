using System;
using System.Collections.Generic;
using System.Linq;
using BlueDental.TreatmentManagement.Values;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;
using BlueDental.Values;
using BlueDental.Catalogs;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// One service line inside a treatment plan (Dịch vụ điều trị).
///
/// Observed on the reference as `treatmentServices[]`, carrying its own money and
/// its own status:
/// <c>{ id, code, price, quantity, status, effectiveAmount, payment{...}, service{...} }</c>.
///
/// A line is created by pulling an accepted consulting line (`PatientAdvise`) into
/// a plan, which is why it keeps a pointer back to the advise it came from.
/// Công đoạn (<see cref="TreatmentStage"/>) hang off this line, not off the plan.
/// </summary>
public class TreatmentService : FullAuditedEntity<Guid>
{
    private readonly List<ToothSelection> _teeth = new();

    public Guid TreatmentPlanId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid ClinicBranchId { get; private set; }

    /// <summary>Catalog service being delivered.</summary>
    public Guid ServiceId { get; private set; }

    /// <summary>The consulting line this was pulled from.</summary>
    public Guid? SourceAdviseId { get; private set; }

    /// <summary>Line code shown in the UI, unique inside its plan.</summary>
    public string Code { get; private set; } = string.Empty;

    /// <summary>
    /// "Giá gốc" — the price the line was opened at, kept beside the unit price
    /// actually charged (the reference's <c>originalPrice</c>, staging
    /// 2026-09-28). The plan table's Đơn giá prints it; lowering
    /// <see cref="Price"/> below it is the line's own discount there, and the
    /// unit price may never rise above it.
    /// </summary>
    public decimal OriginalPrice { get; private set; }

    public decimal Price { get; private set; }
    public int Quantity { get; private set; }
    public DiscountType DiscountType { get; private set; }
    public decimal DiscountValue { get; private set; }

    /// <summary>
    /// The service's "% thuế" when the line was put on the slip — a snapshot, so
    /// changing the catalog later never re-prices a slip already agreed. Null on
    /// lines written before VAT was carried onto slips: those charge none.
    /// </summary>
    public ServiceTaxRate? TaxRate { get; private set; }

    /// <summary>The VAT percentage the line charges; KCT and KKKNT charge nothing.</summary>
    public decimal TaxPercent => (TaxRate ?? ServiceTaxRate.NotTaxable).Percent();

    public TreatmentServiceStatus Status { get; private set; }

    /// <summary>
    /// 1-based position of the line on its slip, which the reference lets the
    /// clinic set by dragging the row. Lines written before the slip was ever
    /// reordered carry 0 and fall back to their code, so the order a clinic
    /// already knows does not shuffle the first time it loads.
    /// </summary>
    public int SortOrder { get; private set; }

    /// <summary>
    /// The per-line details the reference's inline "new row" writes: Chẩn đoán,
    /// Bác sĩ điều trị, Ghi chú, two diagnosing doctors, two consultants. A line
    /// pulled from a consulting line leaves these null and reads them from the
    /// advise / the slip instead.
    /// </summary>
    public Guid? DiagnosisId { get; private set; }
    public Guid? DentistId { get; private set; }
    public string? Note { get; private set; }
    public Guid? DiagnoserStaffId { get; private set; }
    public Guid? SecondDiagnoserStaffId { get; private set; }
    public Guid? ConsultantStaffId { get; private set; }
    public Guid? SecondConsultantStaffId { get; private set; }

    /// <summary>
    /// The other half of a "Chuyển đổi dịch vụ": on the closed line it points at
    /// the line that took its place, and on the new line back at what it
    /// replaced. The reference carries the same single field (`replacedId`) on
    /// both rows, measured 2026-09-22.
    /// </summary>
    public Guid? ReplacedId { get; private set; }

    /// <summary>Teeth this line treats, inherited from the consulting line.</summary>
    public IReadOnlyCollection<ToothSelection> Teeth => _teeth.AsReadOnly();

    public decimal GrossAmount => Price * Quantity;

    public decimal DiscountAmount
    {
        get
        {
            var discount = DiscountType switch
            {
                DiscountType.Money => DiscountValue,
                DiscountType.Percentage => Vnd.Round(GrossAmount * DiscountValue / 100m),
                _ => 0m
            };

            return discount > GrossAmount ? GrossAmount : discount;
        }
    }

    public decimal EffectiveAmount => GrossAmount - DiscountAmount;

    /// <summary>The line at its <see cref="OriginalPrice"/>, before anything is taken off.</summary>
    public decimal ListAmount => OriginalPrice * Quantity;

    /// <summary>
    /// "Giảm dịch vụ" — the reference's <c>serviceDiscount</c>: what lowering the
    /// unit price below the giá gốc took off, plus any discount the consulting
    /// line carried over. <see cref="ListAmount"/> less this is
    /// <see cref="EffectiveAmount"/>.
    /// </summary>
    public decimal ServiceDiscountAmount =>
        Math.Max(OriginalPrice - Price, 0m) * Quantity + DiscountAmount;

    /// <summary>A cancelled line is worth nothing, however it was priced.</summary>
    public decimal CountedAmount =>
        Status == TreatmentServiceStatus.Cancelled ? 0m : EffectiveAmount;

    /// <summary>
    /// "Voucher dịch vụ" — this line's part of the service-scoped vouchers
    /// redeemed when the slip opened (R-949), fixed at that moment. The slip
    /// caps it at <see cref="CountedAmount"/> when it reads it, so a price
    /// lowered later never charges the line below zero.
    /// </summary>
    public decimal ServiceVoucherAmount { get; private set; }

    internal void AddServiceVoucher(decimal amount)
    {
        if (amount < 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidDiscount,
                "Voucher discount must not be negative.");
        }

        ServiceVoucherAmount += amount;
    }

    /// <summary>Only a finished line counts as value delivered to the patient.</summary>
    public bool IsCompleted => Status == TreatmentServiceStatus.Done;

    /// <summary>Takes the service's "% thuế" from Danh mục as the line is put on the slip.</summary>
    public TreatmentService StampTaxRate(ServiceTaxRate rate)
    {
        TaxRate = rate;
        return this;
    }

    /// <summary>
    /// The service's name, ĐVT and code as the line was sold (R-1385). Null only on
    /// a line whose service was missing from the catalog altogether when the
    /// snapshot columns were backfilled: readers then fall back to the catalog.
    /// </summary>
    public string? ServiceName { get; private set; }
    public string? ServiceUnit { get; private set; }
    public string? ServiceCode { get; private set; }

    /// <summary>
    /// Writes the snapshot once, as the line is put on the slip — from the
    /// consulting line it was opened from, the line it was converted from, or
    /// Danh mục. Nothing edits it afterwards.
    /// </summary>
    public TreatmentService StampService(ServiceSnapshot snapshot)
    {
        if (ServiceName is not null)
        {
            throw new InvalidOperationException("A slip line keeps the service it was sold as.");
        }

        ServiceName = snapshot.Name;
        ServiceUnit = snapshot.Unit;
        ServiceCode = snapshot.Code;
        return this;
    }

    /// <summary>The snapshot, when the line carries one.</summary>
    public ServiceSnapshot? SoldAs =>
        string.IsNullOrWhiteSpace(ServiceName) ? null : new ServiceSnapshot(ServiceName, ServiceUnit, ServiceCode);

    /// <summary>
    /// The name to show: the snapshot, else the catalog's current name for a line
    /// that has none (see <see cref="ServiceName"/>).
    /// </summary>
    public string? ServiceNameOr(IReadOnlyDictionary<Guid, string> catalogNames) =>
        ServiceName ?? catalogNames.GetValueOrDefault(ServiceId);

    protected TreatmentService() { }

    public static TreatmentService FromAdvise(
        Guid id,
        Guid treatmentPlanId,
        Guid patientId,
        Guid clinicBranchId,
        Guid serviceId,
        Guid? sourceAdviseId,
        string code,
        decimal price,
        int quantity,
        DiscountType discountType,
        decimal discountValue,
        IEnumerable<ToothSelection>? teeth = null,
        decimal? originalPrice = null)
    {
        Check.NotNullOrWhiteSpace(code, nameof(code));

        if (price < 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.NegativePaymentAmount,
                "A service line cannot be priced below zero.");
        }

        if (quantity < 1)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseQuantity,
                "A service line needs at least one unit.");
        }

        // No giá gốc known (or none set in the catalog): the line opens at its
        // own price, as the reference falls back to `price` when
        // `originalPrice` is 0.
        var ceiling = originalPrice is > 0m ? originalPrice.Value : price;
        EnsureWithinOriginal(price, ceiling);

        var line = new TreatmentService
        {
            Id = id,
            TreatmentPlanId = treatmentPlanId,
            PatientId = patientId,
            ClinicBranchId = clinicBranchId,
            ServiceId = serviceId,
            SourceAdviseId = sourceAdviseId,
            Code = code,
            OriginalPrice = ceiling,
            Price = price,
            Quantity = quantity,
            DiscountType = discountType,
            DiscountValue = discountValue,
            Status = TreatmentServiceStatus.Created
        };

        line._teeth.AddRange(teeth?.ToList() ?? new List<ToothSelection>());
        return line;
    }

    private static void EnsureWithinOriginal(decimal price, decimal originalPrice)
    {
        if (price > originalPrice)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.UnitPriceAboveOriginal,
                "A service line's unit price cannot rise above its original price.");
        }
    }

    /// <summary>The inline row's own columns; null clears a field.</summary>
    public TreatmentService SetDetails(
        Guid? diagnosisId,
        Guid? dentistId,
        string? note,
        Guid? diagnoserStaffId,
        Guid? secondDiagnoserStaffId,
        Guid? consultantStaffId,
        Guid? secondConsultantStaffId)
    {
        DiagnosisId = diagnosisId;
        DentistId = dentistId;
        Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        DiagnoserStaffId = diagnoserStaffId;
        SecondDiagnoserStaffId = secondDiagnoserStaffId;
        ConsultantStaffId = consultantStaffId;
        SecondConsultantStaffId = secondConsultantStaffId;
        return this;
    }

    /// <summary>
    /// "Chỉnh sửa" — the plan table's pencil, which turns a saved line back into
    /// the inline row. Measured on staging 2026-09-24 (the plan detail's own
    /// column builder, in its published chunk):
    /// <list type="bullet">
    ///   <item>the pencil is offered only while the line is not done, cancelled
    ///         or converted **and** nothing has been paid on it;</item>
    ///   <item>a line in treatment keeps its diagnosis and its price — the cells
    ///         read "Không thể đổi chẩn đoán/giá khi đang điều trị";</item>
    ///   <item>teeth that already have a công đoạn stay picked — "Răng … đang
    ///         điều trị — không thể bỏ chọn".</item>
    /// </list>
    /// The "Chỉnh sửa" modal (owner 2026-10-15) also rewrites the line's own
    /// discount; a line in treatment keeps it, as it keeps its price.
    /// </summary>
    /// <param name="paidOnLine">Đã thu on this line, net of refunds.</param>
    /// <param name="stagedTeeth">Tooth codes the line's công đoạn hold.</param>
    /// <param name="discount">The new discount; null leaves the line's as it is.</param>
    public TreatmentService Revise(
        decimal price,
        int quantity,
        IEnumerable<ToothSelection> teeth,
        Guid? diagnosisId,
        decimal paidOnLine,
        IReadOnlySet<int> stagedTeeth,
        (DiscountType Type, decimal Value)? discount = null)
    {
        var (discountType, discountValue) = discount ?? (DiscountType, DiscountValue);

        if (Status is TreatmentServiceStatus.Done or TreatmentServiceStatus.Cancelled
                or TreatmentServiceStatus.Replaced
            || paidOnLine > 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceLineNotEditable,
                "This service line can no longer be edited.");
        }

        if (Status == TreatmentServiceStatus.InProgress
            && (price != Price
                || diagnosisId != DiagnosisId
                || discountType != DiscountType
                || discountValue != DiscountValue))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceLineLockedInTreatment,
                "A line in treatment keeps its diagnosis, its price and its discount.");
        }

        if (price < 0m)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.NegativePaymentAmount,
                "A service line cannot be priced below zero.");
        }

        if (quantity < 1)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseQuantity,
                "A service line needs at least one unit.");
        }

        EnsureWithinOriginal(price, OriginalPrice);
        if (discount is not null)
        {
            AdvisePricing.EnsureDiscountValid(AdvisePricing.Gross(price, quantity), discountType, discountValue);
        }

        var toothList = teeth.ToList();
        var kept = toothList.Select(t => t.ToothCode).ToHashSet();
        if (stagedTeeth.Any(code => !kept.Contains(code)))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.StagedToothLocked,
                "A tooth that has a công đoạn stays on the line.");
        }

        Price = price;
        Quantity = quantity;
        DiscountType = discountType;
        DiscountValue = discountValue;
        DiagnosisId = diagnosisId;
        _teeth.Clear();
        _teeth.AddRange(toothList);
        return this;
    }

    /// <summary>
    /// The status the inline row was saved with. The reference lets a new line
    /// start in any of its seven states; a closed one is closed from the start.
    /// </summary>
    public TreatmentService SetInitialStatus(TreatmentServiceStatus status)
    {
        if (!Enum.IsDefined(status))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition,
                $"Unknown service line status {status}.");
        }

        Status = status;
        return this;
    }

    /// <summary>
    /// Puts the line at a position on its slip. Called by the aggregate, which
    /// owns the sequence — a line alone cannot know what the others hold.
    /// </summary>
    public TreatmentService Reorder(int sortOrder)
    {
        SortOrder = sortOrder;
        return this;
    }

    /// <summary>Points this line at its counterpart in a conversion.</summary>
    public TreatmentService LinkReplacement(Guid otherLineId)
    {
        ReplacedId = otherLineId;
        return this;
    }

    /// <summary>
    /// Closes the line because another one took its place. The reference calls
    /// the state `replaced` and prints it as "BE:Status:Converted"; the money already
    /// collected moves to the new line rather than staying here.
    /// </summary>
    public TreatmentService MarkReplaced()
    {
        GuardOpen();
        Status = TreatmentServiceStatus.Replaced;
        return this;
    }

    /// <summary>Work has started on this line — the first công đoạn moved it.</summary>
    public TreatmentService Start()
    {
        GuardOpen();

        if (Status == TreatmentServiceStatus.Created)
        {
            Status = TreatmentServiceStatus.InProgress;
        }

        return this;
    }

    public TreatmentService Complete()
    {
        GuardOpen();
        Status = TreatmentServiceStatus.Done;
        return this;
    }

    /// <summary>
    /// Puts a finished line back to work — the counterpart of <see cref="Complete"/>,
    /// for when one of its công đoạn is re-opened.
    ///
    /// Cancelled and replaced lines stay closed: those are decisions about the
    /// line itself, not statements about how far the work got.
    /// </summary>
    public TreatmentService Reopen()
    {
        if (Status is TreatmentServiceStatus.Cancelled or TreatmentServiceStatus.Replaced)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition,
                $"A service line in status {Status} is closed.");
        }

        if (Status == TreatmentServiceStatus.Done)
        {
            Status = TreatmentServiceStatus.InProgress;
        }

        return this;
    }

    public TreatmentService Cancel()
    {
        if (Status == TreatmentServiceStatus.Done)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition,
                "A finished service line cannot be cancelled.");
        }

        Status = TreatmentServiceStatus.Cancelled;
        return this;
    }

    /// <summary>
    /// "Khôi phục dịch vụ" — undoes <see cref="Cancel"/> (owner 2026-11-13,
    /// R-1230). The line comes back as "Đã tạo"; its công đoạn, if any, move it
    /// on from there (<see cref="ServiceLineProgress"/>). Every amount on the
    /// slip is derived from the status, so the line charges again and the
    /// receipts and refunds that name it count against it again. A converted
    /// line does not come back: another line already took its place.
    /// </summary>
    public TreatmentService Restore()
    {
        if (Status != TreatmentServiceStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceNotCancelled,
                $"A service line in status {Status} is not cancelled.");
        }

        Status = TreatmentServiceStatus.Created;
        return this;
    }

    private void GuardOpen()
    {
        if (Status is TreatmentServiceStatus.Done or TreatmentServiceStatus.Cancelled
            or TreatmentServiceStatus.Replaced)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition,
                $"A service line in status {Status} is closed.");
        }
    }
}

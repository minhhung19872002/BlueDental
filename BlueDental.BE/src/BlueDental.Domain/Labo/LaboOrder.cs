using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using BlueDental.TreatmentManagement.Values;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;

namespace BlueDental.Labo;

/// <summary>
/// A Labo order and its P2910_03 workflow (BA state machine, 2026-10-30):
/// <code>
/// Nháp ──Tạo phiếu Labo──▶ Đã gửi Labo ──nhận hàng──▶ Chờ kiểm tra ──mọi răng Đạt──▶ Hoàn thành ──kích hoạt──▶ Bảo hành
///                              ▲                         │
///                              └──── Trả hàng ◀──────────┘ (Trả toàn bộ / Trả hàng bị lỗi)
/// </code>
/// Nháp, Đã gửi Labo and Chờ kiểm tra may be cancelled; a cancelled order stays
/// listed. "Hết hạn bảo hành" is never stored — see <see cref="IsWarrantyExpiredOn"/>.
/// </summary>
public class LaboOrder : FullAuditedAggregateRoot<Guid>
{
    /// <summary>
    /// Ảnh đính kèm chung, and the pictures of one tooth's row: at most this
    /// many, none required (P3110).
    /// </summary>
    public const int MaxOrderImages = 5;

    /// <summary>Thời hạn bảo hành "Khác" is capped so the end date stays a real date.</summary>
    public const int MaxWarrantyMonths = 600;

    /// <summary>
    /// Yêu cầu is rich text since P1211 (R-1212): the stored HTML, tags
    /// included, fits in this many characters.
    /// </summary>
    public const int NotesMaxLength = 5000;

    public string OrderCode { get; private set; } = default!;
    public Guid PatientId { get; private set; }
    public Guid BranchId { get; private set; }
    public Guid? DentistId { get; private set; }

    /// <summary>The supplier's name as it was when the order was written; blank on a draft without one.</summary>
    public string LabProviderName { get; private set; } = string.Empty;
    public LaboStatus Status { get; private set; }

    /// <summary>
    /// The teeth as text, ", "-joined — kept in step with <see cref="Teeth"/> for
    /// the readers that predate the tooth rows (Mẫu Labo list, print, export).
    /// </summary>
    public string? ToothNumbers { get; private set; }
    public string? WorkDescription { get; private set; }
    public string? Notes { get; private set; }

    /// <summary>
    /// The current due stamp: Ngày nhận dự kiến + Giờ nhận, then each
    /// Hẹn Labo giao lại once goods are sent back.
    /// </summary>
    public DateTimeOffset? DueAt { get; private set; }
    public DateTimeOffset? SentAt { get; private set; }

    /// <summary>Ngày nhận thực tế of the latest round.</summary>
    public DateTimeOffset? ReceivedAt { get; private set; }
    public decimal EstimatedCost { get; private set; }

    /// <summary>Written by the pre-P2910_03 Từ chối action; read back only.</summary>
    public string? RejectionReason { get; private set; }

    /// <summary>Đơn hàng mới, or the kind of an order raised before P2910_03.</summary>
    public LaboOrderKind Kind { get; private set; }

    public Guid? SupplierId { get; private set; }
    public Guid? MaterialId { get; private set; }
    public Guid? BiteId { get; private set; }
    public Guid? FinishLineId { get; private set; }
    public Guid? RhythmId { get; private set; }

    /// <summary>Where the file the clinic sent back was stored, on old orders.</summary>
    public string? AttachmentUrl { get; private set; }

    /// <summary>
    /// Màu răng of the first tooth. Since P3110 each tooth carries its own
    /// spec; this and the Bite/FinishLine/Rhythm columns mirror the first row
    /// for the readers that predate it (Mẫu Labo list, print, export).
    /// </summary>
    public string? ToothShade { get; private set; }

    /// <summary>Thông số răng / Màu răng Chung or Riêng (R-1150; was the SharedSpec tick).</summary>
    public LaboSpecMode SpecMode { get; private set; } = LaboSpecMode.PerTooth;

    /// <summary>Số lượng. Always at least one unit of work.</summary>
    public int Quantity { get; private set; } = 1;

    /// <summary>The service line the order is for, and the công đoạn it was raised on (if any).</summary>
    public Guid? TreatmentServiceId { get; private set; }
    public Guid? TreatmentStageId { get; private set; }

    /// <summary>
    /// The order a pre-P2910_03 Làm tiếp công đoạn / Bảo hành order was raised
    /// from. No new order has one; the old ones still read back with it.
    /// </summary>
    public Guid? ParentOrderId { get; private set; }

    /// <summary>The form that wrote the order (F-91). Every order before it is Classic.</summary>
    public LaboOrderLayout Layout { get; private set; } = LaboOrderLayout.Classic;

    /// <summary>
    /// Mã số of the Phiếu yêu cầu (F-91), typed by hand and kept as typed:
    /// "ab1" and "AB1" are two numbers. Shown in place of <see cref="OrderCode"/>
    /// wherever it is set.
    /// </summary>
    public string? LabSlipNo { get; private set; }

    /// <summary>Ca mới / Sửa - làm lại (F-91); recorded only.</summary>
    public LaboCaseType CaseType { get; private set; } = LaboCaseType.New;

    /// <summary>
    /// Thông tin bổ sung (F-93): the Mẫu phiếu picked on the Phiếu yêu cầu,
    /// copied with its answers. Null when none was picked, and always on Classic.
    /// </summary>
    public LaboExtraForm? ExtraForm { get; private set; }

    /// <summary>
    /// Màu răng of the Phiếu yêu cầu, held by the order itself since R-1355:
    /// Răng is optional, so a slip with no tooth still keeps what was entered.
    /// Every tooth gets a copy too, for the check and the warranty.
    /// </summary>
    public LaboShadeZones? ShadeZones { get; private set; }

    /// <summary>Đường hoàn tất of the Phiếu yêu cầu, on the order (R-1355); see <see cref="ShadeZones"/>.</summary>
    public List<Guid> FinishLineIds { get; private set; } = [];

    private readonly List<LaboToothRestoration> _restorations = [];

    /// <summary>Vật liệu of the Phiếu yêu cầu, on the order (R-1355), in the order they were ticked.</summary>
    public IReadOnlyList<LaboToothRestoration> Restorations => _restorations.AsReadOnly();

    private readonly List<LaboOrderTooth> _teeth = [];
    public IReadOnlyCollection<LaboOrderTooth> Teeth => _teeth.AsReadOnly();

    private readonly List<LaboOrderRound> _rounds = [];
    public IReadOnlyCollection<LaboOrderRound> Rounds => _rounds.AsReadOnly();

    /// <summary>
    /// The tooth number a whole-slip card answers to — on the activation, its
    /// Ảnh thẻ and every reader of <see cref="WarrantyCards"/> (R-1358).
    /// </summary>
    public const int WholeSlipCard = 0;

    // Bảo hành of a Phiếu Labo with no tooth (BA 2026-12-01, R-1358): one
    // card for the whole slip, the same fields a tooth's card holds.
    public string? SlipWarrantyCardCode { get; private set; }
    public string? SlipManufacturerSerial { get; private set; }
    public DateOnly? SlipWarrantyStartDate { get; private set; }
    public int? SlipWarrantyMonths { get; private set; }
    public DateOnly? SlipWarrantyEndDate { get; private set; }
    public string? SlipWarrantyConditions { get; private set; }
    public DateTimeOffset? SlipWarrantyActivatedAt { get; private set; }
    public Guid? SlipWarrantyActivatedById { get; private set; }

    public bool IsSlipWarrantyActivated => SlipWarrantyActivatedAt.HasValue;

    /// <summary>
    /// When a slip with no tooth was found Đạt — its latest Xác nhận đạt, the
    /// earliest its card may start. Null on a slip with teeth (each tooth has
    /// its own) and before it passed.
    /// </summary>
    public DateTimeOffset? SlipPassedAt =>
        _teeth.Count == 0 && IsQualityPassed
            ? _rounds.Where(r => r.Outcome == LaboRoundOutcome.Passed).Max(r => r.CheckedAt)
            : null;

    /// <summary>Every activated card of the order: each tooth's, or the whole slip's.</summary>
    public IEnumerable<LaboWarrantyCardView> WarrantyCards
    {
        get
        {
            var teeth = _teeth
                .Where(t => t.IsWarrantyActivated)
                .OrderBy(t => t.ToothNumber)
                .Select(t => new LaboWarrantyCardView(
                    t.ToothNumber, t.WarrantyCardCode ?? string.Empty, t.ManufacturerSerial,
                    t.WarrantyStartDate ?? default, t.WarrantyMonths ?? 0, t.WarrantyEndDate ?? default,
                    t.WarrantyConditions, t.WarrantyActivatedAt!.Value));
            return IsSlipWarrantyActivated
                ? teeth.Append(new LaboWarrantyCardView(
                    WholeSlipCard, SlipWarrantyCardCode ?? string.Empty, SlipManufacturerSerial,
                    SlipWarrantyStartDate ?? default, SlipWarrantyMonths ?? 0, SlipWarrantyEndDate ?? default,
                    SlipWarrantyConditions, SlipWarrantyActivatedAt!.Value))
                : teeth;
        }
    }

    protected LaboOrder() { }

    /// <summary>Lưu nháp: a new order starts as a draft, however little is filled in.</summary>
    public LaboOrder(Guid id, string orderCode, Guid patientId, Guid branchId, LaboOrderDetails details)
        : base(id)
    {
        Check.NotNullOrWhiteSpace(orderCode, nameof(orderCode));
        OrderCode = orderCode;
        PatientId = patientId;
        BranchId = branchId;
        Kind = LaboOrderKind.New;
        Status = LaboStatus.Draft;
        Apply(details);
    }

    public LaboOrderRound? LatestRound => _rounds.MaxBy(r => r.RoundNo);

    /// <summary>Số lần trả hàng.</summary>
    public int ReturnCount => _rounds.Count(r => r.IsReturn);

    /// <summary>
    /// "Đã trả: n lần" of one tooth (P3110 REQ-D5): the returns in which that
    /// tooth was Lỗi. A tooth that was Đạt rides along on Trả toàn bộ uncounted.
    /// </summary>
    public int ToothReturnCount(int toothNumber) =>
        _rounds.Count(r => r.IsReturn && r.ToothResults.Any(
            t => t.ToothNumber == toothNumber && t.Result == LaboToothCheckResult.Failed));

    /// <summary>Đạt QC: Hoàn thành or Bảo hành, expired or not.</summary>
    public bool IsQualityPassed => Status is LaboStatus.Completed or LaboStatus.Warranty;

    /// <summary>
    /// The lab still owes the clinic this order: its service line can be
    /// neither cancelled nor converted, and the later công đoạn stay locked.
    /// </summary>
    public bool IsUnfinished => Status != LaboStatus.Cancelled && !IsQualityPassed;

    /// <summary>
    /// The clinic day the order's last tooth passed QC (P3110): công đoạn
    /// worked before it stay locked. Null until QC passed — and on an order
    /// passed without its teeth loaded.
    /// </summary>
    public DateOnly? QualityPassedOn =>
        IsQualityPassed && _teeth.Any(t => t.PassedAt.HasValue)
            ? ClinicCalendar.DateOf(_teeth.Where(t => t.PassedAt.HasValue).Max(t => t.PassedAt!.Value))
            : SlipPassedAt is { } slipPassedAt ? ClinicCalendar.DateOf(slipPassedAt) : null;

    /// <summary>
    /// Kích hoạt bảo hành is still on offer: QC passed, and a passed tooth has
    /// no card yet — or, on a slip with no tooth, the slip has none (R-1358).
    /// </summary>
    public bool HasTeethAwaitingWarranty =>
        IsQualityPassed
        && (_teeth.Count == 0
            ? !IsSlipWarrantyActivated
            : _teeth.Any(t => t.CheckResult == LaboToothCheckResult.Passed && !t.IsWarrantyActivated));

    /// <summary>Hết hạn bảo hành: in warranty, and every activated card — the teeth's or the slip's — has run out.</summary>
    public bool IsWarrantyExpiredOn(DateOnly today) =>
        Status == LaboStatus.Warranty && WarrantyCards.All(c => c.IsExpiredOn(today));

    /// <summary>
    /// <see cref="IsWarrantyExpiredOn"/> as a query, so the Hết hạn / Đang bảo
    /// hành counters and filters read the rule the same way the rows do.
    /// </summary>
    public static Expression<Func<LaboOrder, bool>> WarrantyExpiredOn(DateOnly today) =>
        o => o.Status == LaboStatus.Warranty
             && o.Teeth.All(t => t.WarrantyActivatedAt == null || t.WarrantyEndDate < today)
             && (o.SlipWarrantyActivatedAt == null || o.SlipWarrantyEndDate < today);

    /// <summary>The negation of <see cref="WarrantyExpiredOn"/> among Bảo hành orders: a card still runs today.</summary>
    public static Expression<Func<LaboOrder, bool>> WarrantyValidOn(DateOnly today) =>
        o => o.Teeth.Any(t => t.WarrantyActivatedAt != null && t.WarrantyEndDate >= today)
             || (o.SlipWarrantyActivatedAt != null && o.SlipWarrantyEndDate >= today);

    /// <summary>Lưu nháp again: only a draft is still editable.</summary>
    public LaboOrder UpdateDraft(LaboOrderDetails details)
    {
        EnsureStatus(LaboStatus.Draft);
        Apply(details);
        return this;
    }

    /// <summary>
    /// Gửi Labo: every required field of Đặt hàng is filled, and every tooth
    /// has its Màu răng and Đường hoàn tất. Pictures are optional (P3110).
    /// The tab locks.
    /// </summary>
    public LaboOrder Submit()
    {
        EnsureStatus(LaboStatus.Draft);
        if (Layout == LaboOrderLayout.RequestSlip)
        {
            EnsureRequestSlipComplete();
            Status = LaboStatus.Sent;
            return this;
        }

        if (!TreatmentServiceId.HasValue || !DentistId.HasValue || !SupplierId.HasValue
            || !MaterialId.HasValue || !SentAt.HasValue || !DueAt.HasValue
            || _teeth.Count == 0 || string.IsNullOrWhiteSpace(LabProviderName))
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.OrderIncomplete);
        }

        var noSurface = _teeth.FirstOrDefault(t => t.Surfaces.Count == 0);
        if (noSurface is not null)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothSurfaceMissing)
                .WithData("tooth", noSurface.ToothNumber);

        var noShade = _teeth.FirstOrDefault(t => !t.HasShade);
        if (noShade is not null)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothSpecIncomplete)
                .WithData("tooth", noShade.ToothNumber);

        Status = LaboStatus.Sent;
        return this;
    }

    /// <summary>
    /// Tạo phiếu Labo on the Phiếu yêu cầu (F-91), in the form's own order:
    /// Mã số, Nhà cung cấp (P1311), Bác sĩ chỉ định, both days, then Yêu cầu.
    /// Răng, Dịch vụ / Vật liệu and Màu răng are optional since R-1355 (BA);
    /// Yêu cầu is asked for instead, unless the order's Mẫu phiếu hides it (F-94).
    /// </summary>
    private void EnsureRequestSlipComplete()
    {
        if (LabSlipNo is null)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.LabSlipNoRequired);
        if (!SupplierId.HasValue)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.SupplierRequired);
        if (!DentistId.HasValue || !SentAt.HasValue || !DueAt.HasValue)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.OrderIncomplete);
        if (ExtraForm?.Hides(LaboFormBlockKind.Notes) != true && !LaboRichText.HasText(Notes))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.NotesRequired);

        // F-93: Thông tin bổ sung comes last, as it sits under the fixed form.
        if (ExtraForm?.FirstMissing() is { } missing)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ExtraFieldRequired)
                .WithData("field", missing.Label);
    }

    /// <summary>A set of the order's pictures — the shared ones, or one tooth's: never more than five.</summary>
    public static void EnsureImageCount(int imageCount)
    {
        if (imageCount > MaxOrderImages)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ImageCountInvalid);
    }

    /// <summary>Hủy phiếu: the order stays listed as Đã hủy.</summary>
    public LaboOrder Cancel()
    {
        if (Status is not (LaboStatus.Draft or LaboStatus.Sent or LaboStatus.AwaitingCheck))
            throw InvalidTransition("cancel");
        Status = LaboStatus.Cancelled;
        return this;
    }

    /// <summary>The bin on the list removes a draft only.</summary>
    public void EnsureDeletable()
    {
        if (Status != LaboStatus.Draft)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.DeleteOnlyDraft);
    }

    /// <summary>
    /// The service line was cancelled or converted ("Hủy phiếu Labo" on the
    /// Chuyển đổi dialog): whatever the lab still owes is called off.
    /// </summary>
    public LaboOrder CancelForServiceChange()
    {
        if (IsUnfinished)
            Status = LaboStatus.Cancelled;
        return this;
    }

    /// <summary>
    /// A. Nhận hàng · lần N. From Đã gửi Labo or Trả hàng it opens the next
    /// round and moves to Chờ kiểm tra; every tooth not already Đạt waits for
    /// its check. Saved again before the check, it corrects the open round.
    /// </summary>
    public LaboOrder Receive(Guid roundId, DateTimeOffset receivedAt, int receivedQuantity, Guid? receiverId)
    {
        var open = Status == LaboStatus.AwaitingCheck ? OpenRound() : null;
        if (open is null && Status is not (LaboStatus.Sent or LaboStatus.Returned))
            throw InvalidTransition("receive");
        if (receivedQuantity < 1 || receivedQuantity > Quantity)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ReceivedQuantityInvalid);
        if (SentAt.HasValue && ClinicCalendar.DateOf(receivedAt) < ClinicCalendar.DateOf(SentAt.Value))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ReceivedBeforeSent);

        ReceivedAt = receivedAt;
        if (open is not null)
        {
            open.Amend(receivedAt, receivedQuantity, receiverId);
            return this;
        }

        foreach (var tooth in _teeth.Where(t => t.CheckResult != LaboToothCheckResult.Passed))
            tooth.Reopen();
        _rounds.Add(LaboOrderRound.Open(
            roundId, Id, _rounds.Count + 1, receivedAt, receivedQuantity, receiverId));
        Status = LaboStatus.AwaitingCheck;
        return this;
    }

    /// <summary>Xác nhận Labo đạt: every tooth of the round is Đạt, the order is Hoàn thành.</summary>
    public LaboOrder ConfirmPassed(IReadOnlyCollection<LaboRoundToothResult> results, DateTimeOffset checkedAt)
    {
        var (round, checks) = ValidateCheck(results);
        if (checks.Any(c => c.Result != LaboToothCheckResult.Passed))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.NotAllPassed);

        foreach (var check in checks)
            ToothOf(check.ToothNumber).Pass(checkedAt);
        round.Pass(checks, checkedAt);
        Status = LaboStatus.Completed;
        return this;
    }

    /// <summary>
    /// Trả toàn bộ / Trả hàng bị lỗi. With "bị lỗi" the Đạt teeth stay Đạt
    /// (and show on the Bảo hành tab); with "toàn bộ" every tooth goes back and
    /// is checked again. Hẹn Labo giao lại becomes the due stamp. Each Lỗi
    /// tooth carries its own Mô tả gửi Labo and at least one Hình ảnh lỗi
    /// (P3110 REQ-D6); the round's description is the caller's, or those joined.
    /// </summary>
    public LaboOrder ReturnToLab(
        IReadOnlyCollection<LaboRoundToothResult> results, LaboReturnRequest request, DateTimeOffset checkedAt)
    {
        var (round, checks) = ValidateCheck(results);
        if (_teeth.Count == 0)
            return ReturnWithoutTeeth(round, request, checkedAt);
        if (checks.All(c => c.Result != LaboToothCheckResult.Failed))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ReturnNeedsDefect);
        var undescribed = checks.FirstOrDefault(c => c.Result == LaboToothCheckResult.Failed && c.Note is null);
        if (undescribed is not null)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.DefectDescriptionRequired)
                .WithData("tooth", undescribed.ToothNumber);
        ValidateFaults(checks);
        if (request.ReturnedAt is not { } returnedAt || request.RedeliveryDueAt is not { } redeliveryDueAt)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ReturnDetailsRequired);
        if (redeliveryDueAt <= returnedAt)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.RedeliveryBeforeReturn);
        var unpictured = checks.FirstOrDefault(c =>
            c.Result == LaboToothCheckResult.Failed && !request.PicturedTeeth.Contains(c.ToothNumber));
        if (unpictured is not null)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.CheckImagesRequired)
                .WithData("tooth", unpictured.ToothNumber);

        foreach (var check in checks)
        {
            var tooth = ToothOf(check.ToothNumber);
            if (check.Result == LaboToothCheckResult.Failed)
                tooth.Fail(check.Note);
            else
                tooth.Pass(checkedAt);
        }

        if (request.ReturnAll)
        {
            foreach (var tooth in _teeth.Where(t => t.CheckResult == LaboToothCheckResult.Passed))
                tooth.Reopen();
        }

        var description = Blank(request.Description) ?? string.Join("; ", checks
            .Where(c => c.Result == LaboToothCheckResult.Failed)
            .Select(c => $"R{c.ToothNumber}: {c.Note}"));
        round.Return(checks, checkedAt, request.ReturnAll, description, returnedAt, redeliveryDueAt);
        DueAt = redeliveryDueAt;
        Status = LaboStatus.Returned;
        return this;
    }

    /// <summary>
    /// Trả hàng of a slip with no tooth (BA 2026-12-01, R-1357): there is no
    /// tooth to find Lỗi, so the whole delivery goes back as it is and the
    /// round is its log. No Mô tả gửi Labo or Hình ảnh lỗi is asked for; Ngày
    /// trả hàng (the check's moment when left out) and Hẹn Labo giao lại are
    /// optional — without the latter the order holds no due stamp until the
    /// Labo delivers again.
    /// </summary>
    private LaboOrder ReturnWithoutTeeth(LaboOrderRound round, LaboReturnRequest request, DateTimeOffset checkedAt)
    {
        if (!request.ReturnAll)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ReturnNeedsDefect);
        var returnedAt = request.ReturnedAt ?? checkedAt;
        if (request.RedeliveryDueAt is { } redeliveryDueAt && redeliveryDueAt <= returnedAt)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.RedeliveryBeforeReturn);

        round.Return([], checkedAt, returnAll: true, Blank(request.Description), returnedAt, request.RedeliveryDueAt);
        DueAt = request.RedeliveryDueAt;
        Status = LaboStatus.Returned;
        return this;
    }

    /// <summary>
    /// Kích hoạt bảo hành (n răng): each Đạt tooth not activated yet gets its
    /// card. Only once the whole order is Hoàn thành; the first card moves it
    /// to Bảo hành.
    /// </summary>
    /// <param name="codes">Each card's number from <c>WarrantyCardCode.IssueAsync</c> on the order's service line, in card order.</param>
    public LaboOrder ActivateWarranty(
        IReadOnlyList<LaboWarrantyActivation> cards, IReadOnlyList<string> codes, DateTimeOffset activatedAt, Guid? activatedById)
    {
        if (Status is not (LaboStatus.Completed or LaboStatus.Warranty))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.WarrantyNotAvailable);
        if (cards.Count == 0 || cards.Select(c => c.ToothNumber).Distinct().Count() != cards.Count)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
        if (codes.Count != cards.Count)
            throw new ArgumentException("One code per card.", nameof(codes));
        if (_teeth.Count == 0)
            return ActivateSlipWarranty(cards[0], codes[0], activatedAt, activatedById, cards.Count);

        var teeth = cards.Select(card => (card, tooth: ToothOf(card.ToothNumber))).ToList();
        foreach (var (card, tooth) in teeth)
        {
            if (tooth.CheckResult != LaboToothCheckResult.Passed || tooth.IsWarrantyActivated)
                throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
            if (card.Months is < 1 or > MaxWarrantyMonths)
                throw new BusinessException(BlueDentalDomainErrorCodes.Labo.WarrantyMonthsInvalid);
            if (tooth.PassedAt is { } passedAt && card.StartDate < ClinicCalendar.DateOf(passedAt))
                throw new BusinessException(BlueDentalDomainErrorCodes.Labo.WarrantyStartBeforePass);
        }

        foreach (var ((card, tooth), code) in teeth.Zip(codes))
        {
            var trimmed = card with
            {
                ManufacturerSerial = Blank(card.ManufacturerSerial),
                Conditions = Blank(card.Conditions)
            };
            tooth.ActivateWarranty(code, trimmed, activatedAt, activatedById);
        }

        Status = LaboStatus.Warranty;
        return this;
    }

    /// <summary>
    /// Bảo hành of a slip with no tooth (BA 2026-12-01, R-1358): one card,
    /// named <see cref="WholeSlipCard"/>, covers the whole slip — once, from
    /// the day it was found Đạt, for 1..<see cref="MaxWarrantyMonths"/> months.
    /// </summary>
    private LaboOrder ActivateSlipWarranty(
        LaboWarrantyActivation card, string code, DateTimeOffset activatedAt, Guid? activatedById, int cardCount)
    {
        if (cardCount != 1 || card.ToothNumber != WholeSlipCard || IsSlipWarrantyActivated)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothNotWarrantable);
        if (card.Months is < 1 or > MaxWarrantyMonths)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.WarrantyMonthsInvalid);
        if (SlipPassedAt is { } passedAt && card.StartDate < ClinicCalendar.DateOf(passedAt))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.WarrantyStartBeforePass);

        SlipWarrantyCardCode = code;
        SlipManufacturerSerial = Blank(card.ManufacturerSerial);
        SlipWarrantyStartDate = card.StartDate;
        SlipWarrantyMonths = card.Months;
        SlipWarrantyEndDate = card.StartDate.AddMonths(card.Months);
        SlipWarrantyConditions = Blank(card.Conditions);
        SlipWarrantyActivatedAt = activatedAt;
        SlipWarrantyActivatedById = activatedById;
        Status = LaboStatus.Warranty;
        return this;
    }

    private void Apply(LaboOrderDetails details)
    {
        Check.NotNull(details, nameof(details));
        DentistId = details.DentistId;
        LabProviderName = details.LabProviderName?.Trim() ?? string.Empty;
        SupplierId = details.SupplierId;
        MaterialId = details.MaterialId;
        Quantity = details.Quantity < 1 ? 1 : details.Quantity;
        WorkDescription = Blank(details.WorkDescription);
        Notes = Blank(details.Notes);
        if (Notes?.Length > NotesMaxLength)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.NotesTooLong).WithData("max", NotesMaxLength);
        EstimatedCost = details.EstimatedCost;
        TreatmentServiceId = details.TreatmentServiceId;
        TreatmentStageId = details.TreatmentStageId;
        SentAt = details.SentAt;
        SetDueAt(details.DueAt);
        SetTeeth(details.Teeth);
        Layout = Enum.IsDefined(details.Layout) ? details.Layout : LaboOrderLayout.Classic;
        ExtraForm = Layout == LaboOrderLayout.RequestSlip ? details.ExtraForm : null;
        if (Layout == LaboOrderLayout.RequestSlip)
            SetRequestSlip(details);
        else
            SetToothSpecs(details);
    }

    /// <summary>
    /// The Phiếu yêu cầu (F-91): the supplier as Apply set it (P1311); Khớp cắn and Kiểu nhịp once for the
    /// order (R-1216). Màu răng, Đường hoàn tất and Vật liệu are kept on the
    /// order (R-1355, so a slip with no tooth keeps them) and copied onto
    /// every tooth for the check and the warranty. The classic Màu, Đường hoàn
    /// tất and Vật liệu columns mirror them (the first finish line, the first
    /// restoration) for the readers that predate the form. A Nháp that was
    /// written on the classic form and is saved again here becomes a Phiếu yêu cầu.
    /// </summary>
    private void SetRequestSlip(LaboOrderDetails details)
    {
        LabSlipNo = details.LabSlipNo is { } slipNo && !string.IsNullOrWhiteSpace(slipNo) ? slipNo.Trim() : null;
        CaseType = Enum.IsDefined(details.CaseType) ? details.CaseType : LaboCaseType.New;
        BiteId = details.BiteId;
        RhythmId = details.RhythmId;
        SpecMode = LaboSpecMode.SharedAll;
        foreach (var tooth in _teeth)
            tooth.SetRequestSpec(details.ShadeZones, details.FinishLineIds, details.Restorations, details.RhythmId, details.BiteId);

        ShadeZones = details.ShadeZones is { IsEmpty: false } zones ? zones.Copy() : null;
        FinishLineIds = details.FinishLineIds.Distinct().ToList();
        _restorations.Clear();
        _restorations.AddRange(details.Restorations
            .DistinctBy(r => (r.MaterialId, r.OnImplant))
            .Select(r => new LaboToothRestoration(r.MaterialId, r.OnImplant)));

        ToothShade = ShadeZones?.Summary;
        FinishLineId = FinishLineIds.Count == 0 ? null : FinishLineIds[0];
        MaterialId = _restorations.Count == 0 ? null : _restorations[0].MaterialId;
    }

    /// <summary>
    /// Thông số từng răng. A caller that sends no rows (pre-P3110) gives every
    /// tooth the order-level values (G8) and leaves its surfaces as they were.
    /// Otherwise the mode decides what is shared (R-1150): Chung thông số
    /// copies the first row's Đường hoàn tất and Kiểu nhịp to every tooth,
    /// chung màu its Màu răng too. Khớp cắn is the order's and goes to every
    /// tooth. The order-level Màu / Đường hoàn tất / Kiểu nhịp then mirror the
    /// first tooth.
    /// </summary>
    private void SetToothSpecs(LaboOrderDetails details)
    {
        SpecMode = Enum.IsDefined(details.SpecMode) ? details.SpecMode : LaboSpecMode.PerTooth;
        BiteId = details.BiteId;
        var specs = details.ToothSpecs?.GroupBy(s => s.ToothNumber).ToDictionary(g => g.Key, g => g.Last());
        if (specs is null)
        {
            foreach (var tooth in _teeth)
                tooth.SetSpec(details.ToothShade, details.FinishLineId, details.RhythmId, BiteId);
        }
        else
        {
            SetModeSpecs(details.Teeth, specs);
        }

        var first = details.Teeth.Count == 0 ? null : ToothOf(details.Teeth[0]);
        if (first is null)
        {
            // A draft without teeth keeps whatever order-level values it was given.
            ToothShade = specs is null ? Blank(details.ToothShade) : null;
            FinishLineId = specs is null ? details.FinishLineId : null;
            RhythmId = specs is null ? details.RhythmId : null;
            return;
        }

        ToothShade = first.Shade;
        FinishLineId = first.FinishLineId;
        RhythmId = first.RhythmId;
    }

    private void SetModeSpecs(IReadOnlyList<int> picked, Dictionary<int, LaboToothSpec> specs)
    {
        var lead = picked.Select(n => specs.GetValueOrDefault(n)).FirstOrDefault(s => s is not null);
        var sharedSpec = SpecMode != LaboSpecMode.PerTooth;
        var sharedShade = SpecMode == LaboSpecMode.SharedAll;
        foreach (var tooth in _teeth)
        {
            var own = specs.GetValueOrDefault(tooth.ToothNumber);
            var spec = sharedSpec ? lead : own;
            tooth.SetSpec(sharedShade ? lead?.Shade : own?.Shade, spec?.FinishLineId, spec?.RhythmId, BiteId);
            tooth.SetSurfaces(own?.Surfaces ?? [], !sharedShade && (own?.ShadeBySurface ?? false), !sharedSpec);
        }
    }

    /// <summary>
    /// "Ngày giờ nhận dự kiến phải sau ngày giờ gửi": both carry their hour again
    /// (BA 2026-11-16, reversing P3110 REQ-C2), so a due stamp at or before the sent one is refused.
    /// </summary>
    private void SetDueAt(DateTimeOffset? dueAt)
    {
        if (dueAt.HasValue && SentAt.HasValue && dueAt.Value <= SentAt.Value)
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.DueBeforeSent);
        DueAt = dueAt;
    }

    private void SetTeeth(IReadOnlyList<int> picked)
    {
        var teeth = picked.Distinct().ToList();
        var invalid = teeth.FirstOrDefault(t => !ToothSelection.IsValidToothCode(t));
        if (invalid != 0)
            throw new BusinessException(BlueDentalDomainErrorCodes.TreatmentManagement.InvalidToothCode,
                $"Tooth code {invalid} is not a valid FDI number.");

        _teeth.RemoveAll(t => !teeth.Contains(t.ToothNumber));
        foreach (var number in teeth.Where(n => _teeth.All(t => t.ToothNumber != n)))
            _teeth.Add(LaboOrderTooth.Create(Guid.NewGuid(), Id, number));
        ToothNumbers = teeth.Count == 0 ? null : string.Join(", ", teeth);
    }

    /// <summary>The round received and not checked yet, if there is one.</summary>
    private LaboOrderRound? OpenRound() =>
        LatestRound is { Outcome: LaboRoundOutcome.Pending } round ? round : null;

    /// <summary>
    /// B. Kiểm tra từng răng: one result for each tooth waiting for its check,
    /// none for any other.
    /// </summary>
    private (LaboOrderRound Round, List<LaboRoundToothResult> Checks) ValidateCheck(
        IReadOnlyCollection<LaboRoundToothResult> results)
    {
        var round = Status == LaboStatus.AwaitingCheck ? OpenRound() : null;
        if (round is null)
            throw InvalidTransition("check");

        var due = _teeth.Where(t => t.CheckResult == LaboToothCheckResult.None)
            .Select(t => t.ToothNumber).ToHashSet();
        var checks = results.GroupBy(r => r.ToothNumber).Select(g => g.Last()).ToList();
        if (checks.Any(c => !due.Contains(c.ToothNumber)))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothNotOnOrder);
        if (checks.Count != due.Count || checks.Any(c => c.Result == LaboToothCheckResult.None))
            throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothResultsIncomplete);
        return (round, checks);
    }

    /// <summary>
    /// Mặt bị lỗi (R-1151): a Lỗi tooth ordered on Mặt răng names at least one
    /// of them as faulty, and only those. A tooth ordered before Labo v2 has
    /// no surfaces, so it has nothing to pick and none may be named.
    /// </summary>
    private void ValidateFaults(IEnumerable<LaboRoundToothResult> checks)
    {
        foreach (var check in checks.Where(c => c.Result == LaboToothCheckResult.Failed))
        {
            var ordered = ToothOf(check.ToothNumber).Surfaces.Select(s => s.Code).ToHashSet();
            var stray = check.Faults.FirstOrDefault(f => !ordered.Contains(f));
            if (stray is not null)
                throw new BusinessException(BlueDentalDomainErrorCodes.Labo.FaultSurfaceInvalid)
                    .WithData("tooth", check.ToothNumber).WithData("surface", stray);
            if (ordered.Count > 0 && check.Faults.Count == 0)
                throw new BusinessException(BlueDentalDomainErrorCodes.Labo.FaultSurfaceMissing)
                    .WithData("tooth", check.ToothNumber);
        }
    }

    private LaboOrderTooth ToothOf(int toothNumber) =>
        _teeth.FirstOrDefault(t => t.ToothNumber == toothNumber)
        ?? throw new BusinessException(BlueDentalDomainErrorCodes.Labo.ToothNotOnOrder);

    private void EnsureStatus(LaboStatus expected)
    {
        if (Status != expected)
            throw InvalidTransition(expected == LaboStatus.Draft ? "edit" : expected.ToString());
    }

    private BusinessException InvalidTransition(string action) =>
        new(BlueDentalDomainErrorCodes.Labo.InvalidTransition, $"Cannot {action} a labo order in status {Status}.");

    private static string? Blank(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

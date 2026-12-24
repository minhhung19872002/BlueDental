using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Threading.Tasks;
using BlueDental.Billing;
using BlueDental.CustomerCare;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace BlueDental.TreatmentManagement;

/// <summary>The reference's 13-field money rollup, repeated on patient / slip / line.</summary>
public class PaymentSummaryDto
{
    public decimal TotalPrice { get; set; }
    public decimal TotalPaid { get; set; }
    public decimal TotalDue { get; set; }
    public decimal Receivable { get; set; }
    public decimal PaidUncompleted { get; set; }
    public decimal CompletedValue { get; set; }
    public decimal TotalRefund { get; set; }
    public decimal Debt { get; set; }
    public decimal Discount { get; set; }
    public decimal OutstandingDebt { get; set; }
    public decimal OutstandingDebtConsumed { get; set; }
    public decimal Prepaid { get; set; }
    public decimal? CarryOverAmount { get; set; }

    /// <summary>
    /// "Ưu đãi khi thanh toán" (P2910): TN giảm and payment-time vouchers of
    /// paid receipts, with the VAT they took down — already off <see cref="Debt"/>.
    /// </summary>
    public decimal Relief { get; set; }

    /// <summary>Khuyến mãi (P0111_02, R-1104): <see cref="Relief"/> before VAT.</summary>
    public decimal Promotion { get; set; }
}

/// <summary>One step of a service — the reference's <c>service.stages[]</c> entry.</summary>
public class ServiceStepDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;

    /// <summary>The reference's "BE:Field:Value" — what the step pays. Not used yet.</summary>
    public decimal Value { get; set; }
}

/// <summary>One labo order hanging off a service line, as the slip lists it.</summary>
public class TreatmentServiceLaboOrderDto : EntityDto<Guid>
{
    public string OrderCode { get; set; } = string.Empty;
    public BlueDental.Labo.LaboStatus Status { get; set; }
    public BlueDental.Labo.LaboOrderKind Kind { get; set; }
    /// <summary>Still with the labo: blocks cancelling / converting the line.</summary>
    public bool IsUnfinished { get; set; }
    /// <summary>"Dự kiến giao" under the Phiếu Labo chip until the order comes back.</summary>
    public DateTimeOffset? DueAt { get; set; }
    /// <summary>"Đã nhận" under the chip once the latest delivery came back (P3110).</summary>
    public DateTimeOffset? ReceivedAt { get; set; }
    /// <summary>A Bảo hành order whose every card has run out reads "Hết hạn bảo hành".</summary>
    public bool IsWarrantyExpired { get; set; }
}

public class TreatmentServiceDto : EntityDto<Guid>
{
    public Guid TreatmentPlanId { get; set; }
    public Guid ServiceId { get; set; }
    public Guid? SourceAdviseId { get; set; }
    public string Code { get; set; } = string.Empty;

    /// <summary>
    /// "Giá gốc". The plan table's Đơn giá prints the higher of it and
    /// <see cref="Price"/> — a price raised above it is no discount (R-1396).
    /// </summary>
    public decimal OriginalPrice { get; set; }

    /// <summary>
    /// The service's price in Danh mục as it stands now, before the catalog's own
    /// discount — the "Giá gốc" Tạo phiếu thanh toán prints (owner 2026-10-27).
    /// Null when the catalog row is gone or carries no price.
    /// </summary>
    public decimal? CatalogPrice { get; set; }

    /// <summary>
    /// The service's "Đơn vị" as the line was sold (e.g. "Răng"), printed after Số lượng in
    /// Chuyển đổi dịch vụ (R-1226). Null when the service had none.
    /// </summary>
    public string? Unit { get; set; }

    /// <summary>
    /// The service's group in Danh mục — a "Theo dịch vụ" voucher may name it
    /// instead of the service (R-949), so the payment dialog can preview one (P2910).
    /// </summary>
    public Guid? ServiceGroupId { get; set; }

    public decimal Price { get; set; }
    public int Quantity { get; set; }
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public decimal GrossAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal EffectiveAmount { get; set; }

    /// <summary>"Giảm dịch vụ": (giá gốc − đơn giá) × số lượng plus any carried-over line discount.</summary>
    public decimal ServiceDiscountAmount { get; set; }

    /// <summary>"Voucher dịch vụ": the line's part of the service-scoped vouchers (R-949).</summary>
    public decimal ServiceVoucherAmount { get; set; }

    /// <summary>"Giảm KHDT": the line's share of the slip's own %/money discount.</summary>
    public decimal PlanDiscountShare { get; set; }

    /// <summary>"Voucher KHDT": the line's share of the slip's vouchers.</summary>
    public decimal PlanVoucherShare { get; set; }

    /// <summary>
    /// What the line is charged once the slip discount and voucher are taken
    /// off it (its share, in whole đồng) — the most a receipt may collect on
    /// it. 0 on cancelled/replaced/transferred lines.
    /// </summary>
    public decimal ChargedAmount { get; set; }

    /// <summary>The service's "% thuế" stamped on the line; null on lines older than VAT on slips.</summary>
    public BlueDental.Catalogs.ServiceTaxRate? TaxRate { get; set; }

    public decimal TaxPercent { get; set; }

    /// <summary>VAT on <see cref="ChargedAmount"/>.</summary>
    public decimal TaxAmount { get; set; }

    /// <summary><see cref="ChargedAmount"/> + <see cref="TaxAmount"/> — what a receipt may collect on the line.</summary>
    public decimal PayableAmount { get; set; }
    public TreatmentServiceStatus Status { get; set; }

    /// <summary>1-based position on the slip; 0 on lines never reordered.</summary>
    public int SortOrder { get; set; }

    /// <summary>The other half of a conversion — see TreatmentService.ReplacedId.</summary>
    public Guid? ReplacedId { get; set; }

    public List<ToothSelectionDto> Teeth { get; set; } = new();
    /// <summary>
    /// The service as the line was sold (R-1385): its name, ĐVT (<see cref="Unit"/>)
    /// and code, kept when Danh mục renames or deletes it later.
    /// </summary>
    public string? ServiceName { get; set; }
    public string? ServiceCode { get; set; }

    /// <summary>Công đoạn của dòng dịch vụ này.</summary>
    public int StageCount { get; set; }
    public int CompletedStageCount { get; set; }

    /// <summary>
    /// How long this service is under warranty, in days, copied from its catalog
    /// entry. Zero means the reference's "BE:Warranty:None": a finished công đoạn
    /// offers no Bảo hành at all.
    /// </summary>
    public int WarrantyDays { get; set; }

    /// <summary>
    /// "BE:Treatment:StageList" — the steps this service declares in Danh mục, in
    /// their own order. The công đoạn form lists them as checkboxes; the row
    /// itself has no state, each công đoạn keeps its own ticks.
    /// </summary>
    public List<ServiceStepDto> ServiceSteps { get; set; } = new();

    /// <summary>
    /// Nội dung điều trị — the notes written on this line's stages, in order.
    /// The reference's treatment table is stage-driven and prints the stage's
    /// own <c>note</c> in that column, not the service name.
    /// </summary>
    public List<string> StageNotes { get; set; } = new();

    /// <summary>
    /// Tooth codes the line's công đoạn already hold. "Chỉnh sửa" keeps them
    /// picked — the reference prints "Răng … đang điều trị — không thể bỏ chọn".
    /// </summary>
    public List<int> StagedTeeth { get; set; } = new();

    /// <summary>
    /// Đã thu trên chính dòng này — payments tagged with this service line, less
    /// refunds. A payment recorded against the slip as a whole is not counted
    /// here; the slip's own rollup carries those.
    /// </summary>
    public decimal PaidAmount { get; set; }

    /// <summary>
    /// Hoàn tiền trên dòng này — the refunds that named it. "Khôi phục dịch vụ"
    /// warns with it: the line charges again, so that money is owed again (R-1230).
    /// </summary>
    public decimal RefundedAmount { get; set; }

    /// <summary>Còn nợ của dòng — what the payment dialog offers to collect.</summary>
    public decimal OutstandingAmount { get; set; }

    /// <summary>
    /// "Ưu đãi các đợt trước" (P2910): the TN giảm and payment-time voucher
    /// the line's paid receipts let it off, before VAT.
    /// </summary>
    public decimal ReliefAmount { get; set; }

    /// <summary>
    /// Còn nợ chưa thuế (P2910): what the line still owes before VAT — the cap
    /// on Giảm giá thu ngân and the base a payment-time voucher's % is taken on.
    /// </summary>
    public decimal PreTaxOutstandingAmount { get; set; }

    /// <summary>
    /// Chăm sóc sau điều trị. Null when no care record covers any of this line's
    /// stages, which the table prints as "BE:CareStatus:NotContacted".
    /// </summary>
    public CareStatus? AfterCareStatus { get; set; }

    /// <summary>
    /// The labo orders sent for this line — the reference's
    /// <c>include=labOrders[id,statusClinic,status]</c>. The Chuyển đổi dialog
    /// blocks while any of them is unfinished.
    /// </summary>
    public List<TreatmentServiceLaboOrderDto> LabOrders { get; set; } = new();

    /// <summary>
    /// The inline row's own columns (Thêm dịch vụ mới). Null on a line pulled
    /// from a consulting line — the client falls back to the advise / the slip.
    /// </summary>
    public Guid? DiagnosisId { get; set; }
    public string? DiagnosisName { get; set; }
    public Guid? DentistId { get; set; }
    public string? DentistName { get; set; }
    public string? Note { get; set; }
    public Guid? DiagnoserStaffId { get; set; }
    public string? DiagnoserName { get; set; }
    public Guid? SecondDiagnoserStaffId { get; set; }
    public string? SecondDiagnoserName { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public string? ConsultantName { get; set; }
    public Guid? SecondConsultantStaffId { get; set; }
    public string? SecondConsultantName { get; set; }

    /// <summary>
    /// The viewer sees the slip only through lines assigned to them (BA bug 40)
    /// and this line's money is not theirs to see — another's line, or any line
    /// without "Chi phí › Xem": every amount reads 0 and the screen masks it.
    /// </summary>
    public bool MoneyHidden { get; set; }

    /// <summary>
    /// On a slip seen through lines (<see cref="TreatmentPlanSlipDto.SeenThroughLines"/>),
    /// this line is one of them — the viewer may act on it. Always <c>false</c>
    /// on a slip seen whole.
    /// </summary>
    public bool AssignedToViewer { get; set; }
}

/// <summary>
/// One line written straight onto a slip from the Chi tiết tab's picker — the
/// reference's inline "new row" with Lưu / Hủy.
/// </summary>
public class AddTreatmentServiceDto
{
    public Guid ServiceId { get; set; }
    public decimal Price { get; set; }
    public int Quantity { get; set; } = 1;
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();

    /// <summary>The status pill on the new row; defaults to Created.</summary>
    public TreatmentServiceStatus? Status { get; set; }

    public Guid? DiagnosisId { get; set; }
    public Guid? DentistId { get; set; }
    public string? Note { get; set; }
    public Guid? DiagnoserStaffId { get; set; }
    public Guid? SecondDiagnoserStaffId { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public Guid? SecondConsultantStaffId { get; set; }
}

/// <summary>
/// "Chỉnh sửa" on a saved line — the same columns the inline new row writes,
/// minus the service itself and its status.
/// </summary>
public class UpdateTreatmentServiceDto
{
    public decimal Price { get; set; }
    public int Quantity { get; set; } = 1;
    public List<ToothSelectionDto> Teeth { get; set; } = new();
    public Guid? DiagnosisId { get; set; }
    public Guid? DentistId { get; set; }
    public string? Note { get; set; }
    public Guid? DiagnoserStaffId { get; set; }
    public Guid? SecondDiagnoserStaffId { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public Guid? SecondConsultantStaffId { get; set; }

    /// <summary>
    /// The line's own discount, from the "Chỉnh sửa" modal. Left out (both null)
    /// the line keeps the discount it has.
    /// </summary>
    public DiscountType? DiscountType { get; set; }
    public decimal? DiscountValue { get; set; }
}

/// <summary>What the reference's "Loại chuyển đổi" offers.</summary>
public enum ServiceConversionType
{
    /// <summary>Thay thế — the line is redone as a different service.</summary>
    Replace = 1,

    /// <summary>Dịch vụ cũ — the same service again, at the price it was sold for.</summary>
    OldService = 2
}

/// <summary>What happens to money already collected beyond the new price.</summary>
public enum ConversionDifferenceHandling
{
    /// <summary>Hoàn tiền — the difference is refunded on the old service.</summary>
    Refund = 1,

    /// <summary>Dư nợ — the difference stays with the patient as credit.</summary>
    Debt = 2
}

/// <summary>
/// "Chuyển đổi dịch vụ": what the dialog saves. The old line is named by the
/// route, so only the new one is described here.
/// </summary>
public class ConvertTreatmentServiceDto
{
    public ServiceConversionType ConversionType { get; set; } = ServiceConversionType.Replace;

    /// <summary>The service to convert to; required for Thay thế, ignored otherwise.</summary>
    public Guid? ServiceId { get; set; }

    /// <summary>
    /// "BE:Common:Payment" — what the patient is charged for the new service. Null
    /// means the new service's full price.
    /// </summary>
    public decimal? PaymentAmount { get; set; }

    /// <summary>Only read when money already collected exceeds the new price.</summary>
    public ConversionDifferenceHandling? DifferenceHandling { get; set; }

    /// <summary>Ghi chú — required by the reference's dialog.</summary>
    public string Note { get; set; } = string.Empty;

    public List<ToothSelectionDto> Teeth { get; set; } = new();

    public Guid? DiagnoserStaffId { get; set; }
    public Guid? SecondDiagnoserStaffId { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public Guid? SecondConsultantStaffId { get; set; }
}

/// <summary>Where a dragged service line was dropped on its slip.</summary>
public class ReorderTreatmentServiceDto
{
    public Guid ServiceLineId { get; set; }

    /// <summary>1-based position within the slip's service lines.</summary>
    public int SortOrder { get; set; }
}

public class TreatmentPlanSlipDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid BranchId { get; set; }
    public Guid DentistId { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public TreatmentPlanStatus Status { get; set; }
    public int ProgressPercent { get; set; }
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public decimal? VoucherDiscountAmount { get; set; }

    /// <summary>Line prices before any discount (R-586).</summary>
    public decimal ServicesGrossTotal { get; set; }
    /// <summary>Line prices after their own discounts, before the slip discount.</summary>
    public decimal ServicesTotal { get; set; }
    /// <summary>The lines' own discounts, summed.</summary>
    public decimal ServicesDiscountAmount { get; set; }
    /// <summary>Slip-level discount plus voucher.</summary>
    public decimal PlanDiscountAmount { get; set; }
    /// <summary>Σ "Voucher dịch vụ" of the counted lines (R-949).</summary>
    public decimal ServiceVoucherAmount { get; set; }
    /// <summary>ServicesDiscountAmount + ServiceVoucherAmount + PlanDiscountAmount = ServicesGrossTotal − TotalAmount.</summary>
    public decimal TotalDiscountAmount { get; set; }
    public decimal TotalAmount { get; set; }

    /// <summary>Σ VAT of the counted lines.</summary>
    public decimal TaxAmount { get; set; }

    /// <summary><see cref="TotalAmount"/> + <see cref="TaxAmount"/>: what the patient pays for the slip.</summary>
    public decimal PayableAmount { get; set; }

    public PaymentSummaryDto Payment { get; set; } = new();
    public List<TreatmentServiceDto> Services { get; set; } = new();

    /// <summary>The reference's <c>appliedCoupons[]</c> — vouchers redeemed when the slip opened.</summary>
    public List<AppliedVoucherDto> AppliedVouchers { get; set; } = new();

    public string? DentistName { get; set; }
    /// <summary>Chức danh of the doctor above — printed sheets name a doctor by it, else by the name.</summary>
    public string? DentistJobTitle { get; set; }
    public string? ConsultantName { get; set; }

    /// <summary>
    /// The viewer sees this slip only because some of its lines are assigned to
    /// them (Bác sĩ điều trị / tư vấn) — it was received outside their scope
    /// (BA bug 40). Every amount on the slip is those lines' alone, the other
    /// lines carry <see cref="TreatmentServiceDto.MoneyHidden"/> and the
    /// assigned ones <see cref="TreatmentServiceDto.AssignedToViewer"/>.
    /// </summary>
    public bool SeenThroughLines { get; set; }

    /// <summary>
    /// Seen through lines without "Chi phí › Xem" (BA bug 40, "Dc assign mà ko
    /// có quyền xem thì masking lại hết"): no line's money shows, every amount
    /// on the slip reads 0 and the screen masks it.
    /// </summary>
    public bool MoneyHidden { get; set; }
}

/// <summary>One voucher redeemed on a slip, as it stood at the moment of redemption.</summary>
public class AppliedVoucherDto
{
    public Guid VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public decimal? MaxDiscountAmount { get; set; }

    /// <summary>"service" (only the lines it targets) or "treatment" (the whole slip).</summary>
    public string ScopeTarget { get; set; } = "treatment";

    /// <summary>What this voucher took off the slip.</summary>
    public decimal DiscountAmount { get; set; }
}

/// <summary>Opens a slip from consulting lines the patient has accepted.</summary>
public class OpenTreatmentPlanDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid DentistId { get; set; }
    public Guid? ConsultantStaffId { get; set; }
    public string? Title { get; set; }
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }

    /// <summary>
    /// The plan-level vouchers ticked on Chẩn đoán &amp; Tư vấn. The server
    /// redeems each one as the slip opens — burning a use and working out the
    /// discount itself (BA item 24) — so the client never sends an amount.
    /// </summary>
    public List<Guid> VoucherIds { get; set; } = new();

    /// <summary>Accepted advises to pull in. Empty means every accepted advise.</summary>
    public List<Guid> AdviseIds { get; set; } = new();
}

public class GetTreatmentPlanSlipListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
    public TreatmentPlanStatus? Status { get; set; }

    /// <summary>
    /// The patient record's "Kế hoạch điều trị" tab: only the slips the caller
    /// may see (BA P2010) — without "Chi phí › Xem" the ones they received;
    /// with it, those whose dentist — the slip's, or one a line names — lies in
    /// their part of the Sơ đồ tổ chức (R-961), a head's own slips first. Payment
    /// and labo leave it off; Hồ sơ narrows its money cards on the account instead.
    /// </summary>
    public bool? TreatingScope { get; set; }
}

public class ApplyPlanDiscountDto
{
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
}

/// <summary>One service line's share of a receipt.</summary>
public class PatientPaymentLineDto
{
    public Guid TreatmentServiceId { get; set; }
    public decimal Amount { get; set; }

    /// <summary>"Tên trên phiếu" (P2910), read only — set through <see cref="PaymentLineTermsDto"/>.</summary>
    public string? ReceiptName { get; set; }

    /// <summary>TN giảm on this line, before VAT. Read only.</summary>
    public decimal CashierDiscount { get; set; }

    public string? CashierDiscountReason { get; set; }

    /// <summary>This line's part of the receipt's voucher, before VAT. Read only.</summary>
    public decimal VoucherShare { get; set; }

    /// <summary>The VAT inside <see cref="Amount"/>. Read only.</summary>
    public decimal TaxAmount { get; set; }
}

/// <summary>
/// What the cashier set on one chosen service of a đợt (P2910): the name the
/// PHIẾU THU prints and Giảm giá thu ngân in đồng — the dialog turns % into
/// đồng before sending. The voucher's share is the server's to work out.
/// </summary>
public class PaymentLineTermsDto
{
    public Guid TreatmentServiceId { get; set; }

    [StringLength(200)]
    public string? ReceiptName { get; set; }

    [Range(0, double.MaxValue)]
    public decimal CashierDiscount { get; set; }

    [StringLength(500)]
    public string? CashierDiscountReason { get; set; }
}

public class PatientPaymentDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid? TreatmentPlanId { get; set; }

    /// <summary>Chia Tiền Tự Động / Thủ Công.</summary>
    public PaymentSplitMode SplitMode { get; set; }

    /// <summary>What each service on this receipt was paid.</summary>
    public List<PatientPaymentLineDto> Lines { get; set; } = new();
    public PatientPaymentKind Kind { get; set; }
    public PaymentMethodKind Method { get; set; }
    public decimal Amount { get; set; }
    public string Code { get; set; } = string.Empty;
    public DateTimeOffset PaidAt { get; set; }
    public Guid StaffId { get; set; }
    public string? Note { get; set; }
    public string? StaffName { get; set; }

    /// <summary>The first slip's code; see <see cref="TreatmentPlans"/> for every slip.</summary>
    public string? TreatmentPlanCode { get; set; }

    /// <summary>Every slip this receipt pays (F-101), in the order its lines name them.</summary>
    public List<PatientPaymentPlanDto> TreatmentPlans { get; set; } = new();

    /// <summary>Tài khoản nhận tiền, on Ngân hàng and Ví momo payments.</summary>
    public Guid? PaymentAccountId { get; set; }

    /// <summary>
    /// Set on a cancelled receipt ("Phiếu bị hủy"), listed only when asked for
    /// with <see cref="GetPatientPaymentListInput.IncludeCancelled"/>.
    /// </summary>
    public string? CancelReason { get; set; }

    public PaymentCancelReason? CancelReasonCode { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public string? CancelledByName { get; set; }

    /// <summary>When it became "Đã xuất phiếu thu".</summary>
    public DateTimeOffset? IssuedAt { get; set; }

    /// <summary>
    /// Chưa thanh toán / Đã xuất phiếu thu / Đã thanh toán / Phiếu bị hủy. A
    /// receipt not yet paid is listed only when asked for with
    /// <see cref="GetPatientPaymentListInput.IncludePending"/>; until it is
    /// confirmed <see cref="PaidAt"/> is just when it was written.
    /// </summary>
    public PatientPaymentStatus Status { get; set; }

    /// <summary>"Xuất hóa đơn đỏ" was ticked when the receipt was written; nothing is issued yet.</summary>
    public bool RedInvoiceRequested { get; set; }

    /// <summary>The voucher picked at payment time (P2910), its code as written and what it took off.</summary>
    public Guid? VoucherId { get; set; }
    public string? VoucherCode { get; set; }
    public decimal VoucherAmount { get; set; }

    /// <summary>Giảm giá thu ngân over every line.</summary>
    public decimal CashierDiscountTotal { get; set; }
}

/// <summary>A slip a receipt pays: its id and code (F-101).</summary>
public class PatientPaymentPlanDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
}

/// <summary>
/// The receipt page ("Tài chính / Phiếu thu", P2610): where the receipt is in
/// its journey, and the PHIẾU THU it shows — as frozen when it was written.
/// </summary>
public class PaymentReceiptDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid? TreatmentPlanId { get; set; }
    public PatientPaymentStatus Status { get; set; }

    /// <summary>"Tạo phiếu thu" — when it was written.</summary>
    public DateTimeOffset CreationTime { get; set; }

    /// <summary>"Xuất phiếu thu".</summary>
    public DateTimeOffset? IssuedAt { get; set; }
    public string? IssuedByName { get; set; }

    /// <summary>Who ✓ confirmed the money, once "Đã thanh toán".</summary>
    public string? ConfirmedByName { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }
    public string? CancelledByName { get; set; }
    public string? CancelReason { get; set; }
    public PaymentCancelReason? CancelReasonCode { get; set; }

    /// <summary>Ký điện tử / Token điện tử / Ký tay trực tiếp, once exported.</summary>
    public ReceiptSignMode? SignMode { get; set; }

    /// <summary>"In phiếu thu" → Xác nhận in: the customer signs the printed draft (P2910_02).</summary>
    public DateTimeOffset? PaperSignedAt { get; set; }
    public string? PaperSignedByName { get; set; }

    /// <summary>Ký điện tử: whose saved signature is on the PDF, and when it was saved.</summary>
    public string? AccountantSignerName { get; set; }
    public DateTimeOffset? AccountantSignatureSavedAt { get; set; }

    /// <summary>The exported PDF is stored: "In phiếu thu" prints that file.</summary>
    public bool HasFile { get; set; }

    public PaymentReceiptContentDto Content { get; set; } = new();

    /// <summary>
    /// Giảm giá thu ngân with the cashier's reason, line by line (P2910) — for
    /// the accountant, not printed on the PHIẾU THU.
    /// </summary>
    public List<PaymentReceiptDiscountDto> CashierDiscounts { get; set; } = new();
}

public class PaymentReceiptDiscountDto
{
    /// <summary>The line as the receipt names it.</summary>
    public string Name { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string? Reason { get; set; }
}

/// <summary>What the PHIẾU THU says. See the domain's PaymentReceiptSnapshot.</summary>
public class PaymentReceiptContentDto
{
    public string PatientCode { get; set; } = string.Empty;
    public string PayerName { get; set; } = string.Empty;
    public string PlanCode { get; set; } = string.Empty;
    public DateOnly PaidOn { get; set; }
    public PaymentMethodKind Method { get; set; }
    public decimal Amount { get; set; }
    public string AmountInWords { get; set; } = string.Empty;
    public decimal SlipTotal { get; set; }
    public decimal PaidBefore { get; set; }

    /// <summary>Ưu đãi các đợt trước — TN giảm and vouchers of the slip's earlier paid receipts.</summary>
    public decimal ReliefBefore { get; set; }

    /// <summary>What this receipt lets off without money.</summary>
    public decimal Relief { get; set; }

    public string? VoucherCode { get; set; }
    public decimal Remaining { get; set; }
    public string RemainingInWords { get; set; } = string.Empty;
    public string CreatorName { get; set; } = string.Empty;
    public List<PaymentReceiptContentLineDto> Lines { get; set; } = new();
}

public class PaymentReceiptContentLineDto
{
    public string Name { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public decimal CashierDiscount { get; set; }
    public decimal VoucherShare { get; set; }

    /// <summary>"Trong đó VAT".</summary>
    public decimal TaxAmount { get; set; }
}

/// <summary>
/// "Hủy phiếu" — a receipt is cancelled with a description (bug list item 28);
/// an exported or paid one also with one of the four fixed reasons (P2610).
/// </summary>
public class CancelPatientPaymentDto
{
    public PaymentCancelReason? ReasonCode { get; set; }

    [Required]
    [StringLength(500)]
    public string Reason { get; set; } = string.Empty;
}

/// <summary>
/// "Xuất phiếu thu" (P2610): the accountant picks Ký số or Không ký số; the
/// BA sets no default, so the field is required.
/// </summary>
public class ExportPatientPaymentDto
{
    [Required]
    [EnumDataType(typeof(ReceiptSignMode))]
    public ReceiptSignMode? SignMode { get; set; }
}

/// <summary>
/// "Chỉnh sửa" and "Xác nhận thanh toán" on a receipt still "Chưa thanh toán"
/// (BA 2026-10-08): the same big dialog as "Tạo phiếu thanh toán", so the same
/// fields — services, split, amount, channel, account and note. Each line is
/// re-checked against what the slip still owes in collected money.
/// </summary>
public class UpdatePatientPaymentDto
{
    /// <summary>
    /// The slips the receipt pays (F-101); empty keeps the ones it pays now.
    /// See <see cref="RecordPatientPaymentDto.TreatmentPlanIds"/>.
    /// </summary>
    public List<Guid> TreatmentPlanIds { get; set; } = new();

    /// <summary>Services for Chia Tiền Tự Động; see <see cref="RecordPatientPaymentDto.TreatmentServiceIds"/>.</summary>
    public List<Guid> TreatmentServiceIds { get; set; } = new();

    public PaymentSplitMode SplitMode { get; set; } = PaymentSplitMode.Auto;

    /// <summary>Required when <see cref="SplitMode"/> is Manual.</summary>
    public List<PatientPaymentLineDto> Items { get; set; } = new();

    public PaymentMethodKind Method { get; set; }
    public decimal Amount { get; set; }

    [StringLength(1000)]
    public string? Note { get; set; }

    /// <summary>Required when Method is Banking or EWallet; ignored otherwise.</summary>
    public Guid? PaymentAccountId { get; set; }

    /// <summary>"Xuất hóa đơn đỏ" — only stored; the e-invoice is issued from another screen.</summary>
    public bool RedInvoiceRequested { get; set; }

    /// <summary>See <see cref="RecordPatientPaymentDto.LineTerms"/>.</summary>
    public List<PaymentLineTermsDto> LineTerms { get; set; } = new();

    /// <summary>See <see cref="RecordPatientPaymentDto.VoucherId"/>. Null takes the voucher off and gives its use back.</summary>
    public Guid? VoucherId { get; set; }
}

public class RecordPatientPaymentDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid? TreatmentPlanId { get; set; }

    /// <summary>
    /// F-101: the slips one payment covers, all the patient's and of this
    /// branch; the first is the one the receipt opens on. Empty means
    /// <see cref="TreatmentPlanId"/> alone. A refund pays back one slip only.
    /// </summary>
    public List<Guid> TreatmentPlanIds { get; set; } = new();

    /// <summary>
    /// Every service this one receipt covers. Required for a payment or refund
    /// against a slip — the reference refuses to save with none
    /// ("BE:Validation:SelectAtLeast1Service") — and left empty for money held.
    /// </summary>
    public List<Guid> TreatmentServiceIds { get; set; } = new();

    /// <summary>
    /// Chia Tiền Tự Động spreads <see cref="Amount"/> over those services,
    /// oldest first and never past what a line still owes; Chia Tiền Thủ Công
    /// takes <see cref="Items"/> instead.
    /// </summary>
    public PaymentSplitMode SplitMode { get; set; } = PaymentSplitMode.Auto;

    /// <summary>Required when <see cref="SplitMode"/> is Manual.</summary>
    public List<PatientPaymentLineDto> Items { get; set; } = new();
    public PatientPaymentKind Kind { get; set; }
    public PaymentMethodKind Method { get; set; }
    public decimal Amount { get; set; }
    public Guid StaffId { get; set; }
    public DateTimeOffset? PaidAt { get; set; }
    public string? Note { get; set; }

    /// <summary>Required when Method is Banking or EWallet; ignored otherwise.</summary>
    public Guid? PaymentAccountId { get; set; }

    /// <summary>"Xuất hóa đơn đỏ" — only stored; the e-invoice is issued from another screen.</summary>
    public bool RedInvoiceRequested { get; set; }

    /// <summary>
    /// P2910: Tên trên phiếu and TN giảm per chosen service — payments only. A
    /// service with neither may be left out; one let off wholly by TN giảm or
    /// the voucher may collect 0đ.
    /// </summary>
    public List<PaymentLineTermsDto> LineTerms { get; set; } = new();

    /// <summary>
    /// The voucher picked at payment time (P2910), payments only. Its use is
    /// held from now and given back if the receipt is cancelled.
    /// </summary>
    public Guid? VoucherId { get; set; }
}

public class GetPatientPaymentListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
    public Guid? TreatmentPlanId { get; set; }
    public PatientPaymentKind? Kind { get; set; }
    public DateTimeOffset? FromDate { get; set; }
    public DateTimeOffset? ToDate { get; set; }

    /// <summary>
    /// Lists cancelled receipts too, as the Thanh toán tab does. Never used by
    /// anything that adds money up.
    /// </summary>
    public bool IncludeCancelled { get; set; }

    /// <summary>
    /// Lists "Chưa thanh toán" receipts too, as the Thanh toán tab does. Like
    /// <see cref="IncludeCancelled"/>, never used by anything that adds money up:
    /// a pending receipt has not been collected and still counts as debt.
    /// </summary>
    public bool IncludePending { get; set; }
}

/// <summary>Everything the patient's money tab needs in one call.</summary>
public class PatientAccountDto
{
    public Guid PatientId { get; set; }
    public PaymentSummaryDto Payment { get; set; } = new();

    /// <summary>Đang giữ hộ khách.</summary>
    public decimal HeldForPatient { get; set; }

    public List<TreatmentPlanSlipDto> Plans { get; set; } = new();
    public List<PatientPaymentDto> Payments { get; set; } = new();
}

/// <summary>
/// Phiếu điều trị — reference: <c>/patient-treatments</c>.
/// </summary>
public interface IPatientTreatmentAppService : IApplicationService
{
    Task<PagedResultDto<TreatmentPlanSlipDto>> GetListAsync(GetTreatmentPlanSlipListInput input);
    Task<TreatmentPlanSlipDto> GetAsync(Guid id);

    /// <summary>
    /// The slip's own page: refuses (Treatment:0052) a slip the caller's
    /// "Kế hoạch điều trị" tab hides from them (R-961).
    /// </summary>
    Task<TreatmentPlanSlipDto> GetInTreatingScopeAsync(Guid id);
    Task<TreatmentPlanSlipDto> OpenAsync(OpenTreatmentPlanDto input);
    Task<TreatmentPlanSlipDto> ApplyDiscountAsync(Guid id, ApplyPlanDiscountDto input);
    Task<TreatmentPlanSlipDto> AddServiceAsync(Guid id, AddTreatmentServiceDto input);

    /// <summary>"Chỉnh sửa" — rewrites a saved line in place.</summary>
    Task<TreatmentPlanSlipDto> UpdateServiceAsync(
        Guid id, Guid serviceLineId, UpdateTreatmentServiceDto input);
    Task<TreatmentPlanSlipDto> CompleteServiceAsync(Guid id, Guid serviceLineId);
    Task<TreatmentPlanSlipDto> CancelServiceAsync(Guid id, Guid serviceLineId);

    /// <summary>"Khôi phục dịch vụ" — brings a cancelled line back (R-1230).</summary>
    Task<TreatmentPlanSlipDto> RestoreServiceAsync(Guid id, Guid serviceLineId);

    /// <summary>"Xóa" — takes a line still "Đã tạo" off the slip (R-953).</summary>
    Task<TreatmentPlanSlipDto> DeleteServiceAsync(Guid id, Guid serviceLineId);
    Task<TreatmentPlanSlipDto> ReorderServiceAsync(Guid id, ReorderTreatmentServiceDto input);

    Task<TreatmentPlanSlipDto> ConvertServiceAsync(
        Guid id, Guid serviceLineId, ConvertTreatmentServiceDto input);

    /// <summary>
    /// "Hủy phiếu Labo" on the Chuyển đổi dialog: closes every unfinished labo
    /// order of the line so it can be cancelled or converted.
    /// </summary>
    Task<TreatmentPlanSlipDto> CancelServiceLaboOrdersAsync(Guid id, Guid serviceLineId);

    /// <summary>
    /// "Xoá phiếu điều trị": soft-deletes the slip with its receipts, công đoạn,
    /// labo, re-exams, prescriptions, images, care tasks and e-invoices, so none
    /// of it is shown or counted again.
    /// </summary>
    Task DeleteAsync(Guid id);

    /// <summary>In phiếu điều trị.</summary>
    Task<byte[]> ExportPdfAsync(Guid id);
}

/// <summary>
/// Thanh toán của bệnh nhân — thu tiền, hoàn tiền, giữ hộ.
/// </summary>
/// <summary>
/// The six movements the reference's "BE:Perm:BalanceHistory" knows, with its own
/// wording. Read off its published bundle 2026-09-22:
/// <c>{topup, use, withdraw, replace, refund, cancel}</c>.
/// </summary>
public enum DebtMovementType
{
    /// <summary>Nạp dư nợ — money put on the patient's account.</summary>
    Topup = 1,

    /// <summary>Sử dụng dư nợ — a slip settled out of that account.</summary>
    Use = 2,

    /// <summary>
    /// Rút dư nợ. No BlueDental operation pays the held balance back out in
    /// cash, so nothing writes this yet — see docs/clone/unknowns.md.
    /// </summary>
    Withdraw = 3,

    /// <summary>Thay thế dịch vụ — what a conversion left on the closed line.</summary>
    Replace = 4,

    /// <summary>Hoàn trả dư nợ — money refunded to the patient.</summary>
    Refund = 5,

    /// <summary>Huỷ dịch vụ - Cộng dư nợ — a cancelled line gives its money back.</summary>
    Cancel = 6
}

/// <summary>One line of "BE:Perm:BalanceHistory".</summary>
public class DebtHistoryEntryDto
{
    public Guid Id { get; set; }
    public DateTimeOffset Date { get; set; }
    public DebtMovementType Type { get; set; }

    /// <summary>
    /// The size of the movement; which way it goes is read off the type, the
    /// way the reference's own table does it. <see cref="DebtMovementType.Replace"/>
    /// is the one type that can go either way, and only it is ever negative.
    /// </summary>
    public decimal Amount { get; set; }

    public string? Note { get; set; }
    public string? StaffName { get; set; }
}

public class GetDebtHistoryInput : PagedAndSortedResultRequestDto
{
    public Guid PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
}

public interface IPatientPaymentAppService : IApplicationService
{
    Task<PagedResultDto<PatientPaymentDto>> GetListAsync(GetPatientPaymentListInput input);
    Task<PatientAccountDto> GetAccountAsync(Guid patientId, Guid? clinicBranchId = null);
    Task<PatientPaymentDto> RecordAsync(RecordPatientPaymentDto input);
    Task<PatientPaymentDto> UpdateAsync(Guid id, UpdatePatientPaymentDto input);
    Task<PatientPaymentDto> ExportAsync(Guid id, ExportPatientPaymentDto input);
    Task<PatientPaymentDto> ConfirmAsync(Guid id);
    Task<PaymentReceiptDto> GetReceiptAsync(Guid id);
    Task<byte[]> GetReceiptFileAsync(Guid id);
    Task<PagedResultDto<DebtHistoryEntryDto>> GetDebtHistoryAsync(GetDebtHistoryInput input);
    Task CancelAsync(Guid id, CancelPatientPaymentDto input);
}

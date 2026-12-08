using System;
using System.ComponentModel.DataAnnotations;
using Volo.Abp.Application.Dtos;
using BlueDental.PatientManagement;

namespace BlueDental.EInvoicing;

/// <summary>One row of "Yêu cầu xuất HĐ" — the patient's Hóa đơn tab, or Tài chính › Hóa đơn đỏ.</summary>
public class InvoiceRequestDto : EntityDto<Guid>
{
    public Guid ClinicBranchId { get; set; }
    public Guid PatientId { get; set; }

    /// <summary>Null when staff typed Dịch vụ and Số tiền instead of picking a receipt (R-1379).</summary>
    public Guid? PatientPaymentId { get; set; }
    public Guid? TreatmentPlanId { get; set; }

    public string Code { get; set; } = string.Empty;
    public InvoiceRequestSource Source { get; set; }

    /// <summary>Who keyed it in: the staff member's name, or null when the customer sent it by QR.</summary>
    public string? RequesterName { get; set; }

    /// <summary>Mã khách hàng and the patient's name, for the all-customer list (Hóa đơn đỏ).</summary>
    public string PatientCode { get; set; } = string.Empty;
    public string PatientName { get; set; } = string.Empty;

    /// <summary>Mã phiếu thu; empty when it has no receipt.</summary>
    public string PaymentCode { get; set; } = string.Empty;

    public string FullName { get; set; } = string.Empty;
    public int? BirthYear { get; set; }
    [PatientPhone]
    public string Phone { get; set; } = string.Empty;
    public string? NationalId { get; set; }
    public string? PersonalAddress { get; set; }
    public string? CompanyName { get; set; }
    public string? TaxCode { get; set; }
    public string? CompanyAddress { get; set; }
    public string Email { get; set; } = string.Empty;
    public bool? WantsPaperInvoice { get; set; }
    public bool IsCompany { get; set; }

    public string ServiceName { get; set; } = string.Empty;
    public decimal Amount { get; set; }

    public DateTimeOffset RequestedAt { get; set; }
    public DateTimeOffset DueAt { get; set; }
    public InvoiceRequestStatus Status { get; set; }

    public Guid? AssigneeId { get; set; }
    public string? AssigneeName { get; set; }

    /// <summary>When Xử lý last sent it to EasyInvoice.</summary>
    public DateTimeOffset? ProcessedAt { get; set; }

    public DateTimeOffset? CompletedAt { get; set; }
    public string? InvoiceNo { get; set; }
    public string? Reason { get; set; }
}

/// <summary>Filters for the request list; a branch the caller cannot see is never returned.</summary>
public class GetInvoiceRequestListInput : PagedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }

    /// <summary>One status; ignored when <see cref="OpenOnly"/> is set.</summary>
    public InvoiceRequestStatus? Status { get; set; }

    /// <summary>"Cần xử lý": Mới and Đã hủy (by EasyInvoice) together — what waits on staff.</summary>
    public bool OpenOnly { get; set; }
}

/// <summary>Counts behind the chips and the warning banner.</summary>
public class InvoiceRequestStatsDto
{
    public int Total { get; set; }
    public int Open { get; set; }
    public int Pending { get; set; }
    public int Processing { get; set; }
    public int Issued { get; set; }
    public int Cancelled { get; set; }
    public int Withdrawn { get; set; }

    /// <summary>Mới requests past their Hạn xử lý.</summary>
    public int Overdue { get; set; }
}

public class GetInvoiceRequestStatsInput
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
}

/// <summary>A receipt the create dialog may pick: a paid payment (Đã thanh toán), not a refund, not yet requested.</summary>
public class InvoiceRequestPaymentOptionDto
{
    public Guid PatientPaymentId { get; set; }
    public Guid? TreatmentPlanId { get; set; }
    public string PaymentCode { get; set; } = string.Empty;
    public DateTimeOffset PaidAt { get; set; }
    public decimal Amount { get; set; }
    public string ServiceName { get; set; } = string.Empty;
}

/// <summary>The address behind a receipt's QR.</summary>
public class InvoiceRequestLinkDto
{
    public string Url { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? SubmittedAt { get; set; }
}

/// <summary>
/// The create dialog prefilled from the patient and, when one is picked, the
/// receipt; without a receipt the receipt fields stay empty (R-1379).
/// </summary>
public class InvoiceRequestDraftDto
{
    public Guid? PatientPaymentId { get; set; }
    public string PaymentCode { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public decimal Amount { get; set; }

    public string FullName { get; set; } = string.Empty;
    public int? BirthYear { get; set; }
    [PatientPhone]
    public string? Phone { get; set; }
    public string? NationalId { get; set; }
    public string? PersonalAddress { get; set; }
    public string? Email { get; set; }
}

/// <summary>The THÔNG TIN XUẤT HÓA ĐƠN fields; the server checks them again.</summary>
public class InvoiceRequestFormDto
{
    /// <summary>Loại hóa đơn: Công ty (true) or Cá nhân; the other kind's lines are ignored.</summary>
    public bool IsCompany { get; set; }

    /// <summary>Asked on Cá nhân only; Công ty takes the patient's name.</summary>
    [StringLength(200)]
    public string? FullName { get; set; }

    public int? BirthYear { get; set; }

    [StringLength(30)]
    public string? Phone { get; set; }

    [StringLength(20)]
    public string? NationalId { get; set; }

    [StringLength(500)]
    public string? PersonalAddress { get; set; }

    [StringLength(200)]
    public string? CompanyName { get; set; }

    [StringLength(20)]
    public string? TaxCode { get; set; }

    [StringLength(500)]
    public string? CompanyAddress { get; set; }

    [StringLength(256)]
    public string? Email { get; set; }

    public bool? WantsPaperInvoice { get; set; }
}

/// <summary>
/// "+ Tạo yêu cầu" — staff keys the form in for a customer (Khách hàng), with
/// a paid receipt or, without one, the Dịch vụ and Số tiền they type (R-1379).
/// </summary>
public class CreateInvoiceRequestDto : InvoiceRequestFormDto
{
    /// <summary>Khách hàng; required without a receipt, and must be the receipt's patient with one.</summary>
    public Guid? PatientId { get; set; }

    public Guid? PatientPaymentId { get; set; }

    /// <summary>Dịch vụ without a receipt; ignored with one.</summary>
    [StringLength(InvoiceRequestFormLimits.MaxTypedServiceNameLength)]
    public string? ServiceName { get; set; }

    /// <summary>Số tiền without a receipt (whole đồng, above 0); ignored with one.</summary>
    public decimal? Amount { get; set; }
}

/// <summary>
/// Chỉnh sửa. A request without a receipt may get one (it then takes the
/// receipt's Dịch vụ and Số tiền) or have its typed ones corrected; one made
/// for a receipt keeps it.
/// </summary>
public class UpdateInvoiceRequestDto : InvoiceRequestFormDto
{
    public Guid? PatientPaymentId { get; set; }

    [StringLength(InvoiceRequestFormLimits.MaxTypedServiceNameLength)]
    public string? ServiceName { get; set; }

    public decimal? Amount { get; set; }
}

public static class InvoiceRequestFormLimits
{
    /// <summary>Same as the domain's: the typed Dịch vụ becomes the e-invoice line name.</summary>
    public const int MaxTypedServiceNameLength = 300;
}

/// <summary>Hủy yêu cầu.</summary>
public class InvoiceRequestReasonDto
{
    [Required]
    [StringLength(500)]
    public string Reason { get; set; } = string.Empty;
}

/// <summary>
/// The public form behind the QR. Only the plain name, birth year and the company
/// lines come back whole; the contact details are hints (masked) that the
/// customer may keep by leaving the field blank.
/// </summary>
public class PublicInvoiceRequestFormDto
{
    public string ClinicName { get; set; } = string.Empty;

    /// <summary>
    /// The receipt's branch Địa chỉ and Hotline 1 / 2, shown under every
    /// notice of the QR page so the customer can reach the clinic (R-1380).
    /// </summary>
    public string? ClinicAddress { get; set; }
    public string? ClinicPhone { get; set; }
    public string? ClinicPhone2 { get; set; }

    public string PaymentCode { get; set; } = string.Empty;
    public string ServiceName { get; set; } = string.Empty;
    public decimal Amount { get; set; }

    public string FullName { get; set; } = string.Empty;
    public int? BirthYear { get; set; }
    public string? PhoneHint { get; set; }
    public string? NationalIdHint { get; set; }
    public string? EmailHint { get; set; }
    public string? AddressHint { get; set; }

    /// <summary>
    /// This link's answer went in and its request was then dropped (Đã hủy
    /// yêu cầu): nothing more to fill.
    /// </summary>
    public bool Submitted { get; set; }

    /// <summary>
    /// The receipt's request was already processed — Xử lý pressed, so Chờ xử
    /// lý, Đã xuất HĐ or Đã hủy: the page only says so (R-1380).
    /// </summary>
    public bool Processed { get; set; }

    public bool Expired { get; set; }

    /// <summary>
    /// Mã yêu cầu of the receipt's Mới request, from this QR, staff or the
    /// iPad: the customer may send the form again over it (R-1380). Null when
    /// there is none yet. The fields below then come from that request.
    /// </summary>
    public string? RequestCode { get; set; }

    public bool IsCompany { get; set; }

    /// <summary>Company lines come back whole — they print on the invoice.</summary>
    public string? CompanyName { get; set; }
    public string? TaxCode { get; set; }
    public string? CompanyAddress { get; set; }
    public bool? WantsPaperInvoice { get; set; }
}

/// <summary>What the customer sends; a blank contact field keeps the hinted value on file.</summary>
public class SubmitPublicInvoiceRequestDto : InvoiceRequestFormDto;

/// <summary>The receipt the customer just asked an invoice for.</summary>
public class PublicInvoiceRequestResultDto
{
    public string Code { get; set; } = string.Empty;
    public DateTimeOffset DueAt { get; set; }

    /// <summary>The form went over the receipt's Mới request instead of making one (R-1380).</summary>
    public bool Updated { get; set; }
}


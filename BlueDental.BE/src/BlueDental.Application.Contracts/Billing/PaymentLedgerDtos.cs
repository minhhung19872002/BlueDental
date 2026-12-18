using System;
using System.Collections.Generic;
using Volo.Abp.Application.Dtos;

namespace BlueDental.Billing;

/// <summary>
/// One receipt on Tài chính → Thanh toán: a THANHTOAN-… slip written on a
/// treatment plan's Thanh toán tab, with the names the list needs already
/// resolved (BA note 2026-10-06).
/// </summary>
public class PaymentLedgerItemDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public DateTimeOffset PaidAt { get; set; }

    public Guid PatientId { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public string PatientCode { get; set; } = string.Empty;

    public Guid? TreatmentPlanId { get; set; }
    public string? TreatmentPlanCode { get; set; }
    public string? TreatmentPlanTitle { get; set; }

    /// <summary>
    /// Every slip the receipt pays, the first one first (F-101); the column
    /// "Kế hoạch điều trị" lists them one per line.
    /// </summary>
    public List<TreatmentManagement.PatientPaymentPlanDto> TreatmentPlans { get; set; } = [];

    /// <summary>The services this receipt paid, comma-joined from Danh mục dịch vụ.</summary>
    public string ServiceNames { get; set; } = string.Empty;

    public decimal Amount { get; set; }
    public PaymentMethodKind Method { get; set; }

    /// <summary>
    /// The account a Ngân hàng / Ví momo receipt went into, shown under the
    /// method (BA 2026-12-14, R-1387). Read from Danh mục as it is now, deleted
    /// accounts included; null on other methods and on receipts without one.
    /// </summary>
    public PaymentLedgerAccountDto? Account { get; set; }

    public string? StaffName { get; set; }
    public string? Note { get; set; }

    /// <summary>
    /// Whether "Xuất hoá đơn điện tử" is still offered: no published invoice of its
    /// own, and its slip not billed whole (EInvoicing:0012). The plan tab applies
    /// the same rule client-side from the slip's invoice list.
    /// </summary>
    public bool CanIssueEInvoice { get; set; }
}

/// <summary>Danh mục › Phương thức thanh toán: MoMo carries the holder, a bank its name and number too.</summary>
public class PaymentLedgerAccountDto
{
    public string HolderName { get; set; } = string.Empty;

    /// <summary>Bank accounts only.</summary>
    public string? BankName { get; set; }

    /// <summary>Bank accounts only.</summary>
    public string? AccountNumber { get; set; }
}

public class GetPaymentLedgerInput : PagedAndSortedResultRequestDto
{
    /// <summary>Matches the receipt code, the patient's name or the patient's code.</summary>
    public string? Filter { get; set; }

    /// <summary>First clinic-local day of the window, inclusive (Ngày / Tuần / Tháng).</summary>
    public DateOnly? FromDate { get; set; }

    /// <summary>Last clinic-local day of the window, inclusive.</summary>
    public DateOnly? ToDate { get; set; }

    /// <summary>Only receipts paid this way; the totals follow it (R-1071).</summary>
    public PaymentMethodKind? Method { get; set; }

    /// <summary>
    /// Only this patient's receipts: the patient record's "Phiếu thanh toán" tab
    /// (F-101). The branch scope still applies.
    /// </summary>
    public Guid? PatientId { get; set; }
}

/// <summary>
/// A page of receipts plus the sum of every receipt the filter matches, so the
/// screen's total is the window's and not just the page's.
/// </summary>
public class PaymentLedgerResultDto : PagedResultDto<PaymentLedgerItemDto>
{
    public decimal TotalAmount { get; set; }

    public PaymentLedgerResultDto() { }

    public PaymentLedgerResultDto(long totalCount, IReadOnlyList<PaymentLedgerItemDto> items, decimal totalAmount)
        : base(totalCount, items)
    {
        TotalAmount = totalAmount;
    }
}

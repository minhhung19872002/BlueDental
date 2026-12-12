using System;
using System.Collections.Generic;
using Volo.Abp.Application.Dtos;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// One tooth plus the surfaces involved. Mirrors the reference application's
/// <c>content[]</c> element on diagnoses and advises.
/// </summary>
public class ToothSelectionDto
{
    /// <summary>FDI tooth number (11-48 permanent, 51-85 deciduous).</summary>
    public int ToothCode { get; set; }

    public bool Selected { get; set; }
    public bool Top { get; set; }
    public bool Right { get; set; }
    public bool Bottom { get; set; }
    public bool Left { get; set; }
    public bool Center { get; set; }
}

public class PatientDiagnosisDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid DiagnosisId { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string? Note { get; set; }

    /// <summary>Advice body of the printed sheet, HTML. See PatientDiagnosis.</summary>
    public string? ContentDiagnosis { get; set; }
    public PatientDiagnosisStatus Status { get; set; }
    public bool HasTreatmentService { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();

    public string? DiagnosisName { get; set; }
    public string? StaffName { get; set; }
    public string? SecondStaffName { get; set; }
    /// <summary>Chức danh of the doctors above — printed sheets name a doctor by it, else by the name.</summary>
    public string? StaffJobTitle { get; set; }
    public string? SecondStaffJobTitle { get; set; }
}

public class CreatePatientDiagnosisDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid DiagnosisId { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public string? Note { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
}

public class UpdatePatientDiagnosisDto
{
    /// <summary>The condition found; the form lets it be corrected.</summary>
    public Guid DiagnosisId { get; set; }

    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public string? Note { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
}

/// <summary>
/// What "BE:Common:Update" on the "BE:Treatment:PrintDiagnosis" sheet saves — the advice body and the
/// note, nothing else. Kept apart from <see cref="UpdatePatientDiagnosisDto"/>
/// so wording a sheet never has to resend the doctors and the teeth.
/// </summary>
public class UpdateDiagnosisPrintContentDto
{
    public string? ContentDiagnosis { get; set; }
    public string? Note { get; set; }
}

public class GetPatientDiagnosisListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
    public Guid? StaffId { get; set; }
    public PatientDiagnosisStatus? Status { get; set; }

    /// <summary>Filter to diagnoses that have not produced a treatment service yet.</summary>
    public bool? HasTreatmentService { get; set; }
}

public class PatientAdviseDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid ServiceId { get; set; }

    /// <summary>The service's Danh mục group — a service voucher may target it (R-949).</summary>
    public Guid? ServiceGroupId { get; set; }

    /// <summary>Null on a line raised straight off a service — see PatientAdvise.</summary>
    public Guid? DiagnosisId { get; set; }
    public Guid? PatientDiagnosisId { get; set; }

    public Guid? TreatmentPlanId { get; set; }
    public Guid? AdviseGroupId { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string? Note { get; set; }
    public decimal OriginalPrice { get; set; }
    public decimal Price { get; set; }
    public int Quantity { get; set; }
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public decimal? VoucherDiscountAmount { get; set; }
    public PatientAdviseStatus Status { get; set; }
    public int SortOrder { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
    public List<Guid> ImageIds { get; set; } = new();

    public decimal GrossAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal EffectiveAmount { get; set; }

    /// <summary>
    /// "Ưu đãi khi thanh toán" (P2910): what paid receipts let off the slip
    /// lines this advice became — TN giảm and payment-time vouchers with the
    /// VAT that went with them. Zero until a receipt does; list reads only.
    /// </summary>
    public decimal PaymentReliefAmount { get; set; }

    /// <summary>The service as the line was consulted (R-1385): name, ĐVT, code.</summary>
    public string? ServiceName { get; set; }
    public string? ServiceUnit { get; set; }
    public string? ServiceCode { get; set; }
    public string? StaffName { get; set; }
    public string? SecondStaffName { get; set; }
    /// <summary>Chức danh of the doctors above — printed sheets name a doctor by it, else by the name.</summary>
    public string? StaffJobTitle { get; set; }
    public string? SecondStaffJobTitle { get; set; }
    public string? DiagnosisName { get; set; }

    /// <summary>
    /// The doctors on the chẩn đoán this line was raised from — the reference's
    /// "BE:Role:DiagnosingDentist1" and "BE:Treatment:Diagnosis2" columns. Both null on a line with
    /// no diagnosis, which is where those columns print "-".
    /// </summary>
    public string? DiagnosisStaffName { get; set; }
    public string? DiagnosisSecondStaffName { get; set; }

    /// <summary>The same two doctors by id, for the form's read-only pickers.</summary>
    public Guid? DiagnosisStaffId { get; set; }
    public Guid? DiagnosisSecondStaffId { get; set; }
}

public class CreatePatientAdviseDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    /// <summary>
    /// Both are optional: "BE:Perm:CreateServiceSlip" writes a service line without
    /// filing a chẩn đoán for it, which is what the reference does.
    /// </summary>
    public Guid? PatientDiagnosisId { get; set; }
    public Guid? DiagnosisId { get; set; }

    public Guid ServiceId { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public Guid? AdviseGroupId { get; set; }
    public decimal OriginalPrice { get; set; }
    public decimal Price { get; set; }
    public int Quantity { get; set; } = 1;
    public DiscountType DiscountType { get; set; } = DiscountType.None;
    public decimal DiscountValue { get; set; }
    public int SortOrder { get; set; }
    public string? Note { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
}

public class UpdatePatientAdviseDto
{
    public decimal Price { get; set; }
    public int Quantity { get; set; }
    public DiscountType DiscountType { get; set; }
    public decimal DiscountValue { get; set; }
    public Guid? AdviseGroupId { get; set; }
    public int SortOrder { get; set; }
    public string? Note { get; set; }
}

/// <summary>
/// Body of <c>PUT /patient-advises/reorder</c>: one row and the position it
/// should take on Phiếu tư vấn. The rest of the patient's rows shift around it,
/// so the client sends the move rather than the whole order.
/// </summary>
public class ReorderPatientAdviseDto
{
    public Guid Id { get; set; }

    /// <summary>1-based position within the patient's advise rows.</summary>
    public int SortOrder { get; set; }
}

public class GetPatientAdviseListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
    public Guid? PatientDiagnosisId { get; set; }
    public Guid? AdviseGroupId { get; set; }
    public Guid? TreatmentPlanId { get; set; }
    public PatientAdviseStatus? Status { get; set; }
}

/// <summary>Totals shown above the consulting table.</summary>
public class PatientAdviseSummaryDto
{
    public int TotalCount { get; set; }
    public int AcceptedCount { get; set; }
    public int ConvertedCount { get; set; }
    public decimal TotalGrossAmount { get; set; }
    public decimal TotalDiscountAmount { get; set; }
    public decimal TotalEffectiveAmount { get; set; }
}

public class AdviseGroupDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public int AdviseCount { get; set; }
    public decimal TotalEffectiveAmount { get; set; }
}

public class CreateAdviseGroupDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
}

public class UpdateAdviseGroupDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
}

public class GetAdviseGroupListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
}

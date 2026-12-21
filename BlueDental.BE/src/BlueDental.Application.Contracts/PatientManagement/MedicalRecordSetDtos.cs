using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using BlueDental.TreatmentManagement;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace BlueDental.PatientManagement;

/// <summary>A bộ hồ sơ bệnh án, with the treatment slips it was opened for.</summary>
public class MedicalRecordSetDto : CreationAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }

    /// <summary><c>HS{patient code}-{DDMMYYYY}-{nn}</c>.</summary>
    public string Code { get; set; } = string.Empty;

    public MedicalRecordSetStatus Status { get; set; }
    public DateTime? CancelledAt { get; set; }
    public Guid? CancelledById { get; set; }
    public string? CancellerName { get; set; }

    /// <summary>The forms its index shows ("Mục hiển thị"), in index order.</summary>
    public List<MedicalRecordForm> VisibleForms { get; set; } = new();

    /// <summary>"Ẩn hồ sơ đã hủy": the index leaves out the set's cancelled sheets (R-1331).</summary>
    public bool HideCancelledSheets { get; set; }

    /// <summary>
    /// Newest slip first. A live set lists the slips it holds; a cancelled one
    /// the slips it was opened for, though it no longer holds them.
    /// </summary>
    public List<MedicalRecordSetPlanDto> Plans { get; set; } = new();
}

/// <summary>
/// A treatment slip as the record sets see it: its numbers, what it treats, its
/// doctor, how far it has got, and which live sets hold it.
/// </summary>
public class MedicalRecordSetPlanDto
{
    public Guid TreatmentPlanId { get; set; }

    /// <summary>Mã phiếu điều trị — DT01.</summary>
    public string PlanCode { get; set; } = string.Empty;

    public DateTime CreationTime { get; set; }

    /// <summary>Mã phiếu chẩn đoán — CD26-0039 — the slip's lines were consulted from; null when none was.</summary>
    public string? DiagnosisSlipCode { get; set; }

    /// <summary>Tên chẩn đoán, from Danh mục.</summary>
    public string? DiagnosisName { get; set; }

    /// <summary>The services on the slip, comma separated.</summary>
    public string? TreatmentName { get; set; }

    public Guid DentistId { get; set; }
    public string? DentistName { get; set; }

    public TreatmentPlanStatus PlanStatus { get; set; }

    /// <summary>"Chưa điều trị" — the slip reads Đã tạo; only such a slip may leave a set.</summary>
    public bool NotStarted { get; set; }

    /// <summary>
    /// The live sets that hold the slip, oldest first — empty when none does. A
    /// slip may sit in several sets at once (R-1344).
    /// </summary>
    public List<MedicalRecordSetRefDto> RecordSets { get; set; } = new();
}

/// <summary>A bộ hồ sơ named by its id and its number.</summary>
public class MedicalRecordSetRefDto
{
    public Guid Id { get; set; }

    /// <summary><c>HS{patient code}-{DDMMYYYY}-{nn}</c>.</summary>
    public string Code { get; set; } = string.Empty;
}

public class CreateMedicalRecordSetDto
{
    public Guid PatientId { get; set; }
    public List<Guid> TreatmentPlanIds { get; set; } = new();

    /// <summary>Empty means every form.</summary>
    public List<MedicalRecordForm> VisibleForms { get; set; } = new();

    /// <summary>"Ẩn hồ sơ đã hủy" — the dialog ticks it on a new set; left out, false.</summary>
    public bool HideCancelledSheets { get; set; }
}

public class UpdateMedicalRecordSetDto
{
    /// <summary>The whole list the set should hold once saved.</summary>
    public List<Guid> TreatmentPlanIds { get; set; } = new();

    public List<MedicalRecordForm> VisibleForms { get; set; } = new();

    /// <summary>"Ẩn hồ sơ đã hủy"; null keeps what the set has.</summary>
    public bool? HideCancelledSheets { get; set; }
}

/// <summary>
/// What the sheets of one set print about its treatment slips (save/P1810.drawio):
/// the set's numbers, its dates, each slip's doctor, the services on the slips
/// and every công đoạn worked on them.
/// </summary>
public class MedicalRecordSheetFactsDto
{
    /// <summary>Mã lưu trữ — <c>NK-{MMyy}{patient code}{oldest slip}</c>; null while the set holds no slip.</summary>
    public string? StorageCode { get; set; }

    /// <summary>Số ngoại trú — <c>NT-{xxxxxxxx running number}{MMdd of the treatment start}</c>.</summary>
    public string? OutpatientNumber { get; set; }

    /// <summary>"BỆNH ÁN NĂM 20__" — the year the oldest slip was opened.</summary>
    public int? Year { get; set; }

    /// <summary>The oldest công đoạn of every slip.</summary>
    public DateOnly? TreatmentStartDate { get; set; }

    /// <summary>Null until every service on every slip is finished; warranty work is left out.</summary>
    public DateOnly? TreatmentEndDate { get; set; }

    /// <summary>
    /// Bệnh án ngoại trú, "12. Đến khám bệnh lúc …": when a doctor pressed
    /// "Mời lên" for the patient — the first call, at the set's branch, since the
    /// clinic day the set was opened. Null until a doctor calls them up.
    /// </summary>
    public DateTimeOffset? InvitedAt { get; set; }

    /// <summary>The slips the set holds, oldest first.</summary>
    public List<MedicalRecordSheetPlanDto> Plans { get; set; } = new();

    /// <summary>Their services, slip by slip and in each slip's own order.</summary>
    public List<MedicalRecordSheetServiceDto> Services { get; set; } = new();

    /// <summary>Every công đoạn on those services, oldest first.</summary>
    public List<MedicalRecordSheetVisitDto> Visits { get; set; } = new();
}

public class MedicalRecordSheetPlanDto
{
    public Guid TreatmentPlanId { get; set; }
    public string PlanCode { get; set; } = string.Empty;
    public DateTime CreationTime { get; set; }

    /// <summary>When the slip joined the set — the set's history of what was added.</summary>
    public DateTime AttachedAt { get; set; }

    /// <summary>
    /// Bác sĩ điều trị — the slip's doctor (Bác sĩ tiếp nhận), as the sheets print a
    /// doctor: their Danh xưng (in full), else their name. Every name in these facts reads so.
    /// </summary>
    public string? DentistName { get; set; }

    /// <summary>Their Chức vụ from the staff record (not the Chức danh, not the Danh xưng).</summary>
    public string? DentistPosition { get; set; }

    /// <summary>
    /// Their name without the degrees in front — the Danh xưng after its last ".",
    /// else their name: mẫu 6's "Tôi tên là" (BA 2026-12-21, R-1393).
    /// </summary>
    public string? DentistPlainName { get; set; }

    /// <summary>Their Chức danh from the staff record: mẫu 6's "Chức danh" (R-1393).</summary>
    public string? DentistProfessionalTitle { get; set; }

    /// <summary>The day the slip's last service was finished; null while it is still being treated.</summary>
    public DateOnly? EndDate { get; set; }

    /// <summary>The slip's lines at their giá gốc, before anything is taken off — "Chi phí ban đầu" on mẫu 10.</summary>
    public decimal GrossAmount { get; set; }

    /// <summary>Every discount on the slip (lines, vouchers, slip level) — "Giảm giá" on mẫu 10.</summary>
    public decimal DiscountAmount { get; set; }

    /// <summary><see cref="GrossAmount"/> less <see cref="DiscountAmount"/>, before VAT — "Chi phí sau giảm giá".</summary>
    public decimal TotalAmount { get; set; }
}

public class MedicalRecordSheetServiceDto
{
    /// <summary>The slip's line — what a mẫu 5 copy picks by (R-1326).</summary>
    public Guid Id { get; set; }

    public Guid TreatmentPlanId { get; set; }
    public string ServiceName { get; set; } = string.Empty;
    public List<int> ToothCodes { get; set; } = new();

    /// <summary>The diagnosis declared for the service, as Danh mục codes it (K12.2).</summary>
    public string? DiagnosisCode { get; set; }
    public string? DiagnosisName { get; set; }

    /// <summary>Thành tiền of the line.</summary>
    public decimal Amount { get; set; }

    /// <summary>The consulting line it came from: its day, and Nhân sự tư vấn 1.</summary>
    public DateTime? ConsultedAt { get; set; }
    public string? ConsultantName { get; set; }
}

/// <summary>
/// A service mẫu 5's "Dịch vụ của phiếu" may pick (R-1346): a line of any live
/// slip of the patient. Picking one whose slip the set does not hold puts the
/// slip into the set.
/// </summary>
public class MedicalRecordServiceChoiceDto
{
    /// <summary>The slip's line.</summary>
    public Guid Id { get; set; }

    public Guid TreatmentPlanId { get; set; }

    /// <summary>Mã phiếu điều trị — DT01.</summary>
    public string PlanCode { get; set; } = string.Empty;

    public string ServiceName { get; set; } = string.Empty;
    public List<int> ToothCodes { get; set; } = new();

    /// <summary>Thành tiền of the line.</summary>
    public decimal Amount { get; set; }

    /// <summary>Whether the set holds the slip already.</summary>
    public bool InSet { get; set; }
}

/// <summary>One công đoạn, as Phiếu theo dõi điều trị lists it.</summary>
public class MedicalRecordSheetVisitDto
{
    public DateOnly TreatmentDate { get; set; }

    /// <summary>When the công đoạn was written — the hh:mm printed beside its day.</summary>
    public DateTime RecordedAt { get; set; }

    public string ServiceName { get; set; } = string.Empty;
    public List<int> ToothCodes { get; set; } = new();
    public string? DiagnosisCode { get; set; }
    public string? DiagnosisName { get; set; }

    /// <summary>Nội dung điều trị — the công đoạn's note.</summary>
    public string? Content { get; set; }

    public string? DoctorName { get; set; }
}

public interface IMedicalRecordSetAppService : IApplicationService
{
    /// <summary>A patient's sets: live ones newest first, then the cancelled ones.</summary>
    Task<ListResultDto<MedicalRecordSetDto>> GetListAsync(Guid patientId);

    /// <summary>Every treatment slip of the patient, newest first, with the live sets holding it.</summary>
    Task<ListResultDto<MedicalRecordSetPlanDto>> GetPlansAsync(Guid patientId);

    Task<MedicalRecordSetDto> CreateAsync(CreateMedicalRecordSetDto input);

    Task<MedicalRecordSetDto> UpdateAsync(Guid id, UpdateMedicalRecordSetDto input);

    /// <summary>"Hủy bộ hồ sơ" — kept, read-only, its slips freed.</summary>
    Task<MedicalRecordSetDto> CancelAsync(Guid id);

    /// <summary>What the set's sheets print about its treatment slips.</summary>
    Task<MedicalRecordSheetFactsDto> GetSheetFactsAsync(Guid id);

    /// <summary>
    /// What mẫu 5 may pick: the lines of every live slip of the patient, the
    /// set's own slips first (R-1346).
    /// </summary>
    Task<ListResultDto<MedicalRecordServiceChoiceDto>> GetServiceChoicesAsync(Guid id);
}

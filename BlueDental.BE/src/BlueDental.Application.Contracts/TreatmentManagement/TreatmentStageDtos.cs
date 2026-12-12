using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace BlueDental.TreatmentManagement;

public class TreatmentStageDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid? TreatmentId { get; set; }
    public Guid TreatmentServiceId { get; set; }
    public Guid ServiceId { get; set; }
    public int SequenceNumber { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Note { get; set; }

    /// <summary>Ghi chú — a remark kept apart from the treatment content.</summary>
    public string? Remark { get; set; }

    public Guid StaffId { get; set; }
    /// <summary>Bác sĩ hỗ trợ — the reference's <c>assistantStaffId</c>.</summary>
    public Guid? SecondStaffId { get; set; }
    /// <summary>Phụ tá — the reference's <c>subStaffId</c>.</summary>
    public Guid? SubStaffId { get; set; }
    public DateOnly? ScheduledDate { get; set; }

    /// <summary>
    /// Ngày điều trị — the day the doctor picked on the form. What the history
    /// and the treatment tab print; <c>CreationTime</c> is tracking only.
    /// </summary>
    public DateOnly TreatmentDate { get; set; }

    public TreatmentStageStatus Status { get; set; }
    public bool IsImageRequired { get; set; }
    /// <summary>Bảo hành — the reference's <c>isGuarantee</c>.</summary>
    public bool IsGuarantee { get; set; }
    /// <summary>Whether a tái khám has been raised from this công đoạn.</summary>
    public bool HasReExamination { get; set; }

    /// <summary>
    /// A later công đoạn continued this one — the reference's <c>disabled</c>.
    /// The history greys it out and nothing on it can be worked any more.
    /// </summary>
    public bool IsSuperseded { get; set; }

    /// <summary>
    /// A "Tiếp tục" dated before the row it continued (BA 2026-11-02): kept in
    /// the history, frozen like <see cref="IsSuperseded"/>, and took no teeth.
    /// </summary>
    public bool IsBackfill { get; set; }

    /// <summary>Teeth already handed on to a later công đoạn; the rest are still open.</summary>
    public List<int> ContinuedToothCodes { get; set; } = new();

    /// <summary>The công đoạn this one continues; null at the head of a chain.</summary>
    public Guid? ContinuedFromId { get; set; }

    /// <summary>On a warranty: the ordinary công đoạn it descends from.</summary>
    public Guid? WarrantyRootStageId { get; set; }

    /// <summary>On a warranty: the card it is worked under (P3110 REQ-F3).</summary>
    public WarrantyCardKind? WarrantyKind { get; set; }

    /// <summary>On a Labo warranty: the order picked (REQ-F4).</summary>
    public Guid? WarrantyLaboOrderId { get; set; }

    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
    public List<string> ImageUrls { get; set; } = new();

    /// <summary>
    /// "BE:Treatment:StageList" — the service steps this công đoạn covers, in the
    /// service's own order, each with its tick.
    /// </summary>
    public List<StageServiceItemDto> ServiceItems { get; set; } = new();

    public string? StaffName { get; set; }
    public string? SecondStaffName { get; set; }
    /// <summary>Chức danh of the doctors above — printed sheets name a doctor by it, else by the name.</summary>
    public string? StaffJobTitle { get; set; }
    public string? SecondStaffJobTitle { get; set; }
    public string? SubStaffName { get; set; }
    public string? ServiceName { get; set; }

    /// <summary>"LABO-xxxx · trạng thái" on the công đoạn that raised a labo order.</summary>
    public TreatmentStageLaboDto? Labo { get; set; }

    /// <summary>
    /// "🔒 Khoá: LABO-xxx chưa kiểm tra" — a labo order of the line raised on or
    /// before this công đoạn had not passed QC by its treatment day, so Hoàn
    /// thành is refused (P2910_03, dated by P3110 note 27).
    /// </summary>
    public bool CompleteLockedByLabo { get; set; }

    /// <summary>The order behind <see cref="CompleteLockedByLabo"/> — named by the note, opened by "Xem phiếu Labo ›".</summary>
    public TreatmentStageLaboDto? CompleteLockedByLaboOrder { get; set; }

    /// <summary>"BN có n phiếu" beside Tạo Labo (P3110 m7): the line's orders, cancelled ones left out.</summary>
    public int LineLaboOrderCount { get; set; }

    /// <summary>
    /// Its line has a công đoạn of a newer "Ngày điều trị" (BA 2026-11-02): Hoàn
    /// thành and Tạo Labo are frozen, Tải ảnh / Nội dung / Ghi chú stay open.
    /// </summary>
    public bool IsDateLocked { get; set; }
}

public class TreatmentStageLaboDto
{
    public Guid OrderId { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public BlueDental.Labo.LaboStatus Status { get; set; }
    public bool IsWarrantyExpired { get; set; }

    /// <summary>The day its last tooth passed QC; null until then. Names why a passed order still locks (P3110 note 27).</summary>
    public DateOnly? QualityPassedOn { get; set; }
}

public class CreateTreatmentStageDto
{
    public Guid PatientId { get; set; }
    public Guid ClinicBranchId { get; set; }
    public Guid? TreatmentId { get; set; }
    public Guid TreatmentServiceId { get; set; }
    public Guid ServiceId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Note { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public Guid? SubStaffId { get; set; }
    public DateOnly? ScheduledDate { get; set; }

    /// <summary>Ngày điều trị; today when omitted, and never after today.</summary>
    public DateOnly? TreatmentDate { get; set; }

    /// <summary>
    /// Ghi chú lịch hẹn — the form's last column, saved as the công đoạn's Ghi
    /// chú (<see cref="TreatmentStageDto.Remark"/>). Optional, capped at 1000.
    /// </summary>
    [StringLength(1000)]
    public string? Remark { get; set; }

    /// <summary>Set by "Tạo bảo hành"; an ordinary công đoạn leaves it false.</summary>
    public bool IsGuarantee { get; set; }

    /// <summary>
    /// With <see cref="IsGuarantee"/>: the finished công đoạn the warranty
    /// continues from — null on a line finished without one (P3110 REQ-B8). The
    /// server checks it is live and finished, and bounds the teeth by its root's.
    /// </summary>
    public Guid? WarrantySourceStageId { get; set; }

    /// <summary>Required with <see cref="IsGuarantee"/>: "Nha khoa" or "Labo" (REQ-F3).</summary>
    public WarrantyCardKind? WarrantyKind { get; set; }

    /// <summary>Required with a Labo <see cref="WarrantyKind"/>: "Chọn phiếu Labo" (REQ-F4).</summary>
    public Guid? WarrantyLaboOrderId { get; set; }


    /// <summary>
    /// Omit to inherit the flag from the service catalog entry, which is where the
    /// reference keeps it (<c>serviceDetails.isImageRequired</c>).
    /// </summary>
    public bool? IsImageRequired { get; set; }

    public List<ToothSelectionDto> Teeth { get; set; } = new();

    /// <summary>
    /// Which of the service's own công đoạn steps this one covers — the boxes
    /// ticked under "BE:Treatment:StageList". They are stored unticked; the history
    /// row is where they get ticked off.
    /// </summary>
    public List<Guid> ServiceItemIds { get; set; } = new();
}

public class UpdateTreatmentStageDto
{
    public string Name { get; set; } = string.Empty;
    public string? Note { get; set; }
    public Guid StaffId { get; set; }
    public Guid? SecondStaffId { get; set; }
    public Guid? SubStaffId { get; set; }
    public DateOnly? ScheduledDate { get; set; }
    public List<ToothSelectionDto> Teeth { get; set; } = new();
}

/// <summary>
/// "Tiếp tục công đoạn" / "Tiếp tục bảo hành" — the next visit of a chain. The
/// teeth are the chain's own and are not sent: the reference locks them on the
/// form and refuses a continue whose teeth differ.
/// </summary>
public class ContinueTreatmentStageDto
{
    [Required]
    public Guid StaffId { get; set; }

    /// <summary>Bác sĩ hỗ trợ.</summary>
    public Guid? SecondStaffId { get; set; }

    /// <summary>Phụ tá.</summary>
    public Guid? SubStaffId { get; set; }

    /// <summary>Nội dung điều trị — required and capped at 1000, as on the form.</summary>
    [Required]
    [StringLength(1000)]
    public string Note { get; set; } = string.Empty;

    /// <summary>The steps ticked under "Danh sách công đoạn"; stored unticked.</summary>
    public List<Guid> ServiceItemIds { get; set; } = new();

    /// <summary>Ngày điều trị of this visit; today when omitted, and never after today.</summary>
    public DateOnly? TreatmentDate { get; set; }

    /// <summary>Ghi chú lịch hẹn — the new công đoạn's own Ghi chú; optional, capped at 1000.</summary>
    [StringLength(1000)]
    public string? Remark { get; set; }

    /// <summary>
    /// The teeth to carry on, among those the công đoạn still holds open.
    /// Empty carries all of them; the others stay open on the old công đoạn.
    /// </summary>
    public List<int> ToothCodes { get; set; } = new();

    /// <summary>
    /// Other open công đoạn of the same line whose teeth this visit also
    /// carries on — one new công đoạn for the visit, not one per chain.
    /// </summary>
    public List<ContinueStageSourceDto> AlsoFrom { get; set; } = new();
}

public class ContinueStageSourceDto
{
    public Guid StageId { get; set; }

    /// <summary>Empty carries every tooth still open on that công đoạn.</summary>
    public List<int> ToothCodes { get; set; } = new();
}

/// <summary>Ghi chú, edited in place on Lịch sử điều trị; blank clears it.</summary>
public class UpdateTreatmentStageRemarkDto
{
    [StringLength(1000)]
    public string? Remark { get; set; }
}

/// <summary>Nội dung điều trị, edited in place on Lịch sử điều trị; blank clears it.</summary>
public class UpdateTreatmentStageNoteDto
{
    [StringLength(2000)]
    public string? Note { get; set; }
}

/// <summary>
/// Bác sĩ (required), Phụ tá and Bác sĩ hỗ trợ, edited in place on Lịch sử điều
/// trị (R-1386); a null Phụ tá / Bác sĩ hỗ trợ clears it.
/// </summary>
public class UpdateTreatmentStageStaffDto
{
    [Required]
    public Guid StaffId { get; set; }

    public Guid? SecondStaffId { get; set; }

    public Guid? SubStaffId { get; set; }
}

/// <summary>
/// One logged change to a công đoạn (BA 2026-11-02: every edit is logged so an
/// admin can look back), read on "Lịch sử chỉnh sửa".
/// </summary>
public class TreatmentStageChangeLogDto : EntityDto<Guid>
{
    public Guid TreatmentStageId { get; set; }
    public TreatmentStageChangeAction Action { get; set; }

    /// <summary>The text as stored: a note, a picture, or the row as JSON.</summary>
    public string? Before { get; set; }
    public string? After { get; set; }

    public Guid? ActorUserId { get; set; }
    public string? ActorName { get; set; }
    public DateTime OccurredAt { get; set; }

    /// <summary>The công đoạn the change was made on, even once it is deleted.</summary>
    public string StageName { get; set; } = string.Empty;
    public DateOnly? StageTreatmentDate { get; set; }
    public bool StageDeleted { get; set; }

    /// <summary>What changed, field by field, with staff and steps by name.</summary>
    public List<TreatmentStageChangeFieldDto> Changes { get; set; } = [];
}

/// <summary>
/// One field of a logged change. <see cref="Field"/> is one of Name, Note,
/// Remark, Staff, SecondStaff, SubStaff, ScheduledDate, TreatmentDate, Teeth,
/// Steps, Image; dates read dd/MM/yyyy.
/// </summary>
public class TreatmentStageChangeFieldDto
{
    public string Field { get; set; } = string.Empty;
    public string? Before { get; set; }
    public string? After { get; set; }
}

public class AttachStageImageDto
{
    public string ImageUrl { get; set; } = string.Empty;
}

public class GetTreatmentStageListInput : PagedAndSortedResultRequestDto
{
    public Guid? PatientId { get; set; }
    public Guid? ClinicBranchId { get; set; }
    public Guid? TreatmentId { get; set; }
    public Guid? TreatmentServiceId { get; set; }
    public Guid? StaffId { get; set; }
    public TreatmentStageStatus? Status { get; set; }
}

/// <summary>
/// Progress of one service line, derived from its stages — the reference shows this
/// as "BE:Field:StatusProgress" on the treatment-plan table.
/// </summary>
public class TreatmentStageProgressDto
{
    public Guid TreatmentServiceId { get; set; }
    public int Total { get; set; }
    public int Completed { get; set; }
    public int InProgress { get; set; }
    public int Pending { get; set; }

    /// <summary>Completed stages as a percentage, 0 when the service has no stages yet.</summary>
    public int ProgressPercent { get; set; }
}

/// <summary>
/// "BE:CareType:ServiceLatestStage" card. Mirrors the reference's
/// <c>summary.recent[]</c> element.
/// </summary>
public class LatestTreatmentStageDto
{
    public Guid TreatmentServiceId { get; set; }
    public Guid? TreatmentId { get; set; }
    public Guid StageId { get; set; }
    public string? ServiceName { get; set; }
    public string? StageNote { get; set; }
    public DateTimeOffset StageDate { get; set; }
}

/// <summary>
/// Công đoạn điều trị. The reference guards it with the <c>treatmentStage</c>
/// subject, whose verbs map one-to-one onto the operations below.
/// </summary>
/// <summary>One row of "BE:Treatment:StageList", named from the service catalog.</summary>
public class StageServiceItemDto
{
    /// <summary>The service's own step — the reference's <c>stageServiceId</c>.</summary>
    public Guid CatalogServiceStageId { get; set; }

    /// <summary>Read from <c>CatalogServiceStage</c>, never copied onto the stage.</summary>
    public string Name { get; set; } = string.Empty;

    public bool IsCompleted { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public Guid? StaffId { get; set; }
}

public class UpdateStageServiceItemsDto
{
    /// <summary>
    /// The whole picture for this công đoạn: any step left out is treated as
    /// unticked, which is what lets one call both tick and untick.
    /// </summary>
    public List<StageServiceItemStateDto> Items { get; set; } = new();
}

public class StageServiceItemStateDto
{
    public Guid CatalogServiceStageId { get; set; }
    public bool IsCompleted { get; set; }
}

public interface ITreatmentStageAppService : IApplicationService
{
    Task<PagedResultDto<TreatmentStageDto>> GetListAsync(GetTreatmentStageListInput input);
    Task<TreatmentStageDto> GetAsync(Guid id);
    Task<TreatmentStageProgressDto> GetProgressAsync(Guid treatmentServiceId);
    Task<LatestTreatmentStageDto?> GetLatestAsync(Guid patientId);
    Task<TreatmentStageDto> CreateAsync(CreateTreatmentStageDto input);
    Task<TreatmentStageDto> UpdateAsync(Guid id, UpdateTreatmentStageDto input);
    /// <summary>
    /// Writes the next công đoạn of <paramref name="id"/>'s chain and retires
    /// <paramref name="id"/> — the reference's <c>POST patient-stages/{id}/continue</c>.
    /// Returns the new công đoạn.
    /// </summary>
    Task<TreatmentStageDto> ContinueAsync(Guid id, ContinueTreatmentStageDto input);
    Task<TreatmentStageDto> CompleteAsync(Guid id);

    /// <summary>Un-ticks Hoàn thành — the reference's <c>revert-status</c>.</summary>
    Task<TreatmentStageDto> RevertAsync(Guid id);
    Task<TreatmentStageDto> AttachImageAsync(Guid id, AttachStageImageDto input);

    /// <summary>
    /// Ticks or unticks the steps under "BE:Treatment:StageList" — the reference's
    /// <c>PUT /v1/patient-stages/{id}/stage-service-items</c>.
    /// </summary>
    Task<TreatmentStageDto> UpdateServiceItemsAsync(Guid id, UpdateStageServiceItemsDto input);

    /// <summary>
    /// Ghi chú on its own, so no other edit of the công đoạn can wipe it. Refused
    /// while Hoàn thành is ticked (R-1386, Treatment:0069).
    /// </summary>
    Task<TreatmentStageDto> UpdateRemarkAsync(Guid id, UpdateTreatmentStageRemarkDto input);

    /// <summary>
    /// Nội dung điều trị on its own, open on continued and back-dated rows
    /// (BA 2026-11-02) but refused while Hoàn thành is ticked (R-1386,
    /// Treatment:0069); the change is logged.
    /// </summary>
    Task<TreatmentStageDto> UpdateNoteAsync(Guid id, UpdateTreatmentStageNoteDto input);

    /// <summary>
    /// Bác sĩ, Phụ tá and Bác sĩ hỗ trợ on their own (owner 2026-12-12, R-1386):
    /// open on continued and back-dated rows, refused while Hoàn thành is ticked
    /// (Treatment:0069); the change is logged.
    /// </summary>
    Task<TreatmentStageDto> UpdateStaffAsync(Guid id, UpdateTreatmentStageStaffDto input);

    /// <summary>The công đoạn's change log, oldest first. Admin only, like Xóa.</summary>
    Task<List<TreatmentStageChangeLogDto>> GetChangeLogsAsync(Guid id);

    /// <summary>
    /// "Lịch sử chỉnh sửa" of a slip: every công đoạn on it, deleted ones too,
    /// newest change first. Admin only, like Xóa.
    /// </summary>
    Task<List<TreatmentStageChangeLogDto>> GetTreatmentChangeLogsAsync(Guid treatmentId);
    Task DeleteAsync(Guid id);
}

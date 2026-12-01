using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using Volo.Abp.Application.Dtos;
using BlueDental.PatientManagement;

namespace BlueDental.Appointments;

public class AppointmentDto : FullAuditedEntityDto<Guid>
{
    public Guid PatientId { get; set; }
    public string? PatientCode { get; set; }
    public string PatientName { get; set; } = default!;
    [PatientPhone]
    public string? PatientPhone { get; set; }
    public Guid DentistId { get; set; }
    public string DentistName { get; set; } = default!;

    /// <summary>The dentist's "Màu nhãn" "#RRGGBB"; null = the default colour (R-1155).</summary>
    public string? DentistLabelColor { get; set; }
    public Guid BranchId { get; set; }
    public Guid? ProcedureId { get; set; }
    public string? ProcedureName { get; set; }
    public DateTimeOffset SlotStart { get; set; }
    public DateTimeOffset SlotEnd { get; set; }
    public AppointmentStatus Status { get; set; }
    public AppointmentType Type { get; set; }
    public string? ChiefComplaint { get; set; }
    public string? Notes { get; set; }
    public string? Color { get; set; }
    /// <summary>"Gán sao" (R-1240): purple, green, orange or red; null = no star.</summary>
    [StringLength(16)]
    public string? Star { get; set; }
    public DateTimeOffset? CheckedInAt { get; set; }
    public DateTimeOffset? StartedAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public DateTimeOffset? CancelledAt { get; set; }
    public CancellationReason? CancellationReason { get; set; }
    public string? CancellationNote { get; set; }
    public AppointmentOutcome? Outcome { get; set; }

    /// <summary>The appointment booked through "Đã hẹn tiếp", and when it starts.</summary>
    public Guid? FollowUpAppointmentId { get; set; }
    public DateTimeOffset? FollowUpAt { get; set; }

    public int? PatientYearOfBirth { get; set; }

    /// <summary>The patient's Thẻ hồ sơ — the Tiếp nhận card prints them under the name.</summary>
    public List<Guid> PatientTagIds { get; set; } = [];

    /// <summary>
    /// The patient's Bác sĩ chỉ định (F-99) — Hẹn tái khám / Đổi lịch hẹn on a
    /// Tiếp nhận card opens with it instead of this visit's doctor.
    /// </summary>
    public Guid? PatientDesignatedDentistId { get; set; }

    public bool IsTemporary { get; set; }

    /// <summary>"Đặt cờ" on the reception card — the card, the booking and the panel row glow.</summary>
    public bool IsFlagged { get; set; }
    public DateTimeOffset? FlaggedAt { get; set; }

    public Guid? SourceTaxonomyId { get; set; }
    public Guid? SourceEntryId { get; set; }

    /// <summary>The "Lặp lại lịch hẹn" series this booking is a session of, if any.</summary>
    public Guid? SeriesId { get; set; }
}

public class CreateTempAppointmentDto
{
    public string PatientName { get; set; } = default!;
    public string? PatientPhone { get; set; }
    public Guid? DentistId { get; set; }
    public Guid BranchId { get; set; }
    public DateTimeOffset SlotStart { get; set; }
    public DateTimeOffset SlotEnd { get; set; }
    public Guid? SourceTaxonomyId { get; set; }
    public Guid? SourceEntryId { get; set; }
    public string? Color { get; set; }
    /// <summary>"Gán sao" (R-1240): purple, green, orange or red; null = no star.</summary>
    [StringLength(16)]
    public string? Star { get; set; }
    public string? Notes { get; set; }

    /// <summary>"Nội dung đặt lịch", as on Tạo lịch hẹn (owner 2026-10-27, R-1046).</summary>
    public string? ChiefComplaint { get; set; }

    /// <summary>
    /// Set once the user confirmed the "bác sĩ đã có lịch trùng khung giờ" warning:
    /// the dentist may be double-booked (BA 2026-10-16). Left false, an overlap
    /// is refused with Appointment:0002 listing the clashing times.
    /// </summary>
    public bool AllowDentistOverlap { get; set; }
}

public class CreateAppointmentDto
{
    public Guid PatientId { get; set; }
    public Guid DentistId { get; set; }
    public Guid BranchId { get; set; }
    public Guid? ProcedureId { get; set; }
    public DateTimeOffset SlotStart { get; set; }
    public DateTimeOffset SlotEnd { get; set; }
    public AppointmentType Type { get; set; }
    public string? ChiefComplaint { get; set; }
    public string? Color { get; set; }
    /// <summary>"Gán sao" (R-1240): purple, green, orange or red; null = no star.</summary>
    [StringLength(16)]
    public string? Star { get; set; }
    public string? Notes { get; set; }

    /// <summary>
    /// Set once the user confirmed the "bác sĩ đã có lịch trùng khung giờ" warning:
    /// the dentist may be double-booked (BA 2026-10-16). Left false, an overlap
    /// is refused with Appointment:0002 listing the clashing times.
    /// </summary>
    public bool AllowDentistOverlap { get; set; }
}

public class UpdateAppointmentDto
{
    public DateTimeOffset SlotStart { get; set; }
    public DateTimeOffset SlotEnd { get; set; }
    public Guid? DentistId { get; set; }
    public string? ChiefComplaint { get; set; }
    public string? Notes { get; set; }
    public string? Color { get; set; }
    /// <summary>"Gán sao" (R-1240): purple, green, orange or red; null = no star.</summary>
    [StringLength(16)]
    public string? Star { get; set; }

    /// <summary>
    /// The edit dialog's Trạng thái. Cancelled or NoShow moves the appointment
    /// there in the same save; Requested or Confirmed puts a cancelled or late
    /// one back on the book. A value in the appointment's current group changes
    /// nothing, the arrival statuses are refused. Left null, the status is not
    /// touched at all.
    /// </summary>
    public AppointmentStatus? Status { get; set; }

    /// <summary>Why, when <see cref="Status"/> is Cancelled; defaults to the patient asking.</summary>
    public CancellationReason? CancellationReason { get; set; }

    /// <summary>The written cancel reason; required when the save cancels.</summary>
    [StringLength(500)]
    public string? CancellationNote { get; set; }

    // Temp appointment fields
    public string? PatientName { get; set; }
    public string? PatientPhone { get; set; }
    public Guid? SourceTaxonomyId { get; set; }
    public Guid? SourceEntryId { get; set; }

    /// <summary>
    /// Set once the user confirmed the "bác sĩ đã có lịch trùng khung giờ" warning:
    /// the dentist may be double-booked (BA 2026-10-16). Left false, an overlap
    /// is refused with Appointment:0002 listing the clashing times.
    /// </summary>
    public bool AllowDentistOverlap { get; set; }
}

public class CancelAppointmentDto
{
    public CancellationReason Reason { get; set; }

    /// <summary>The written reason; a blank one is refused.</summary>
    [StringLength(500)]
    public string? Note { get; set; }
}

public class CompleteAppointmentDto
{
    public string? Notes { get; set; }
    public AppointmentOutcome? Outcome { get; set; }
}

public class StartAppointmentDto
{
    public AppointmentOutcome? Outcome { get; set; }
}

public class AssignDentistDto
{
    public Guid DentistId { get; set; }
}

/// <summary>The patient record created for a "Lịch tạm" walk-in.</summary>
public class AttachPatientDto
{
    public Guid PatientId { get; set; }
}

public class SetOutcomeDto
{
    public AppointmentOutcome Outcome { get; set; }
}

/// <summary>Ghi chú alone, edited in its cell on the patient's Lịch hẹn tab (R-1063).</summary>
public class UpdateAppointmentNotesDto
{
    [StringLength(2000)]
    public string? Notes { get; set; }
}

/// <summary>
/// "Đã hẹn tiếp" or "Hẹn tái khám": the next appointment, booked from the
/// reception card together with the outcome it stands for.
/// </summary>
public class BookFollowUpDto
{
    /// <summary>FollowUp or Revisit; any other outcome is refused.</summary>
    public AppointmentOutcome Outcome { get; set; } = AppointmentOutcome.FollowUp;

    public DateTimeOffset SlotStart { get; set; }
    public DateTimeOffset SlotEnd { get; set; }

    /// <summary>Left null, the follow-up goes to this visit's dentist.</summary>
    public Guid? DentistId { get; set; }

    [StringLength(500)]
    public string? ChiefComplaint { get; set; }

    /// <summary>
    /// Set once the user confirmed the "bác sĩ đã có lịch trùng khung giờ" warning:
    /// the dentist may be double-booked (BA 2026-10-16). Left false, an overlap
    /// is refused with Appointment:0002 listing the clashing times.
    /// </summary>
    public bool AllowDentistOverlap { get; set; }
}

/// <summary>
/// "Hẹn lại - Chưa chốt ngày": "Đã hẹn tiếp" / "Hẹn tái khám" saved without a
/// date, handed to customer care (owner, 2026-10-09).
/// </summary>
public class RebookUndatedDto
{
    /// <summary>FollowUp or Revisit; any other outcome is refused.</summary>
    public AppointmentOutcome Outcome { get; set; } = AppointmentOutcome.FollowUp;

    /// <summary>The doctor picked in the panel; left null, this visit's dentist.</summary>
    public Guid? DentistId { get; set; }

    /// <summary>Nội dung đặt lịch — the care task's Nội dung, which holds 300.</summary>
    [StringLength(300)]
    public string? Note { get; set; }
}

public class GetAppointmentListInput : PagedAndSortedResultRequestDto
{
    public string? Filter { get; set; }

    /// <summary>
    /// Ctrl+K "Lịch hẹn — tìm theo tên hoặc SĐT khách hàng": the customer
    /// only — patient name, code or phone, and the name and phone a Lịch tạm
    /// was booked under. Unlike <see cref="Filter"/> it leaves the dentist,
    /// Nội dung đặt lịch and notes out (R-1053).
    /// </summary>
    public string? PatientFilter { get; set; }

    public Guid? PatientId { get; set; }
    public Guid? DentistId { get; set; }

    /// <summary>
    /// The reception board's Bác sĩ filter: visits of any of these dentists,
    /// grouped by dentist in their "Mức độ ưu tiên" (staff form), then by start
    /// time. The order they are listed in here does not matter.
    /// </summary>
    public List<Guid>? DentistIds { get; set; }

    /// <summary>
    /// The reception board's Nhóm bác sĩ filter: visits of the members of this
    /// Team bác sĩ (Nhân sự → Sơ đồ tổ chức), read at the time of the request.
    /// </summary>
    public Guid? DoctorTeamId { get; set; }

    public Guid? BranchId { get; set; }
    public AppointmentStatus? Status { get; set; }
    public List<AppointmentStatus>? Statuses { get; set; }
    public bool? IsTemporary { get; set; }

    /// <summary>
    /// Trễ hẹn on the reception board: marked late, or still only booked
    /// (Đã hẹn / Đã xác nhận) once its start time has passed. False keeps the rest.
    /// </summary>
    public bool? IsLate { get; set; }

    /// <summary>
    /// Đã hẹn lại on the reception board (BA, R-1039): visits closed with
    /// "Hẹn tái khám" and not cancelled since — the cards whose bar reads
    /// "Đã hẹn lại". True keeps only those; false is ignored.
    /// </summary>
    public bool? IsRevisit { get; set; }

    /// <summary>
    /// "Đổi lịch hẹn" on the reception board (P2710_01, owner 2026-10-27): visits
    /// the patient has not begun, moved with "Đổi lịch hẹn" — dated or not — and
    /// not cancelled. True keeps only those; false is ignored.
    /// </summary>
    public bool? IsRescheduled { get; set; }

    public DateOnly? Date { get; set; }

    /// <summary>Inclusive range, for the week and month grids.</summary>
    public DateOnly? FromDate { get; set; }
    public DateOnly? ToDate { get; set; }
}

/// <summary>
/// A Team bác sĩ the reception board can filter by: its head is ticked "Bác sĩ".
/// </summary>
public class AppointmentDoctorTeamDto : EntityDto<Guid>
{
    public string Code { get; set; } = default!;
    public string Name { get; set; } = default!;
    public string HeadName { get; set; } = default!;
}

public class AppointmentStatsDto
{
    public int Requested { get; set; }
    public int Confirmed { get; set; }
    public int CheckedIn { get; set; }
    public int InProgress { get; set; }
    public int Completed { get; set; }
    public int Cancelled { get; set; }
    public int NoShow { get; set; }
    public int Temporary { get; set; }

    /// <summary>
    /// Of <see cref="Requested"/> and <see cref="Confirmed"/>, those whose start
    /// time has passed with no arrival — the board counts them Trễ hẹn, not Đã hẹn.
    /// </summary>
    public int Overdue { get; set; }

    /// <summary>Visits counted by <see cref="GetAppointmentListInput.IsRevisit"/>.</summary>
    public int Revisit { get; set; }

    /// <summary>Visits counted by <see cref="GetAppointmentListInput.IsRescheduled"/>.</summary>
    public int Rescheduled { get; set; }
}

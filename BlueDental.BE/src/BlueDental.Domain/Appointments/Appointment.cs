using System;
using BlueDental.Appointments.Values;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;

namespace BlueDental.Appointments;

/// <summary>
/// Aggregate root for the Appointments bounded context.
/// Manages the full lifecycle: Requested → Confirmed → CheckedIn → InProgress → Completed / Cancelled / NoShow.
/// </summary>
public class Appointment : FullAuditedAggregateRoot<Guid>
{
    public const int NotesMaxLength = 2000;

    public Guid PatientId { get; private set; }
    public Guid DentistId { get; private set; }
    public Guid BranchId { get; private set; }
    public Guid? ProcedureId { get; private set; }
    public AppointmentSlot Slot { get; private set; } = default!;
    public AppointmentStatus Status { get; private set; }
    public AppointmentType Type { get; private set; }
    public string? ChiefComplaint { get; private set; }
    public string? Notes { get; private set; }
    /// <summary>The old "Màu lịch hẹn"; the dialogs no longer set it (R-1240), so new bookings leave it null.</summary>
    public string? Color { get; private set; }

    /// <summary>
    /// "Gán sao": one of <see cref="AppointmentStar.All"/>, drawn before the
    /// patient's name on the calendar; null = no star (R-1240, BA 2026-11-16).
    /// </summary>
    public string? Star { get; private set; }
    public CancellationReason? CancellationReason { get; private set; }
    public string? CancellationNote { get; private set; }
    public DateTimeOffset? CheckedInAt { get; private set; }

    /// <summary>
    /// When the doctor pressed "Mời lên" for the waiting patient: whoever holds
    /// <c>reception.update</c> then sees them and seats them with "Tiếp nhận".
    /// </summary>
    public DateTimeOffset? InvitedAt { get; private set; }
    public Guid? InvitedById { get; private set; }
    public DateTimeOffset? StartedAt { get; private set; }
    public DateTimeOffset? CompletedAt { get; private set; }
    /// <summary>When it was cancelled — the last step of the reception progress bar.</summary>
    public DateTimeOffset? CancelledAt { get; private set; }
    public AppointmentOutcome? Outcome { get; private set; }

    /// <summary>The appointment booked through "Đổi lịch hẹn", if any.</summary>
    public Guid? FollowUpAppointmentId { get; private set; }

    public bool IsTemporary { get; private set; }
    public string? PatientName { get; private set; }
    public string? PatientPhone { get; private set; }
    public Guid? SourceTaxonomyId { get; private set; }
    public Guid? SourceEntryId { get; private set; }

    /// <summary>The "Lặp lại lịch hẹn" series this booking is a session of, if any.</summary>
    public Guid? SeriesId { get; private set; }

    /// <summary>
    /// Where the series first put this session. Comparing it with the slot
    /// today tells "Đổi giờ" (same day, new time) from "Đã đổi lịch" (another day).
    /// </summary>
    public DateTimeOffset? SeriesPlannedStart { get; private set; }

    /// <summary>
    /// Moved in from the clinic's old system (F-61). Its past is settled: no
    /// change-log entry is backfilled for it and customer care draws no task
    /// from it.
    /// </summary>
    public bool IsImported { get; private set; }

    /// <summary>
    /// "Đặt cờ" on the reception card: the visit is singled out for everyone
    /// at the branch — its card on Tiếp nhận, its booking on Lịch hẹn and its
    /// row on the floating "Đã đến" panel all run a moving rainbow border
    /// until someone presses "Gỡ cờ" (owner 2026-11-05). It is a marker only:
    /// no step, booking or outcome depends on it.
    /// </summary>
    public bool IsFlagged { get; private set; }
    public DateTimeOffset? FlaggedAt { get; private set; }
    public Guid? FlaggedById { get; private set; }

    protected Appointment() { }

    public Appointment(
        Guid id,
        Guid patientId,
        Guid dentistId,
        Guid branchId,
        AppointmentSlot slot,
        AppointmentType type,
        Guid? procedureId = null,
        string? chiefComplaint = null,
        string? color = null,
        string? notes = null,
        string? star = null)
        : base(id)
    {
        PatientId = patientId;
        DentistId = dentistId;
        BranchId = branchId;
        Slot = slot;
        Type = type;
        ProcedureId = procedureId;
        ChiefComplaint = chiefComplaint;
        Color = color;
        Star = AppointmentStar.Normalize(star);
        Notes = notes;
        Status = AppointmentStatus.Requested;
    }

    public static Appointment CreateTemporary(
        Guid id,
        string patientName,
        string? patientPhone,
        Guid branchId,
        AppointmentSlot slot,
        Guid? dentistId = null,
        Guid? sourceTaxonomyId = null,
        Guid? sourceEntryId = null,
        string? color = null,
        string? notes = null,
        string? chiefComplaint = null,
        string? star = null)
    {
        Check.NotNullOrWhiteSpace(patientName, nameof(patientName));

        return new Appointment
        {
            Id = id,
            PatientId = Guid.Empty,
            DentistId = dentistId ?? Guid.Empty,
            BranchId = branchId,
            Slot = slot,
            Type = AppointmentType.Consultation,
            Status = AppointmentStatus.Requested,
            IsTemporary = true,
            PatientName = patientName,
            PatientPhone = patientPhone,
            SourceTaxonomyId = sourceTaxonomyId,
            SourceEntryId = sourceEntryId,
            Color = color,
            Star = AppointmentStar.Normalize(star),
            Notes = notes,
            ChiefComplaint = chiefComplaint,
        };
    }

    /// <summary>
    /// A booking from the clinic's old system (F-61), in the state it ended
    /// there. Đã hẹn stays open (it lies ahead); an arrived visit is checked
    /// in, started and completed on its own slot; a cancelled one is cancelled
    /// at its start with <paramref name="cancellationNote"/>; Trễ hẹn is a
    /// no-show. The steps carry the old dates, not today's.
    /// </summary>
    public static Appointment Import(
        Guid id,
        Guid patientId,
        Guid dentistId,
        Guid branchId,
        AppointmentSlot slot,
        AppointmentStatus status,
        string? notes = null,
        string? cancellationNote = null)
    {
        var appointment = new Appointment(id, patientId, dentistId, branchId, slot, AppointmentType.Examination,
            notes: notes)
        {
            IsImported = true,
            Status = status,
        };

        switch (status)
        {
            case AppointmentStatus.Requested:
            case AppointmentStatus.NoShow:
                break;
            case AppointmentStatus.Completed:
                appointment.CheckedInAt = slot.Start;
                appointment.StartedAt = slot.Start;
                appointment.CompletedAt = slot.End;
                break;
            case AppointmentStatus.Cancelled:
                Check.NotNullOrWhiteSpace(cancellationNote, nameof(cancellationNote));
                appointment.CancellationReason = Appointments.CancellationReason.Other;
                appointment.CancellationNote = cancellationNote!.Trim();
                appointment.CancelledAt = slot.Start;
                break;
            default:
                throw new BusinessException(
                    BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                    $"An imported appointment cannot be {status}.");
        }

        return appointment;
    }

    public Appointment Confirm()
    {
        EnsureStatus(AppointmentStatus.Requested, nameof(Confirm));
        Status = AppointmentStatus.Confirmed;
        return this;
    }

    /// <summary>
    /// Cancels the booking. The written reason is mandatory (bug list #16):
    /// customer care calls the patient back from it on the "Lịch hẹn hủy" list.
    /// </summary>
    public Appointment Cancel(CancellationReason reason, string? note)
    {
        if (Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot cancel an appointment in status {Status}.");
        }

        if (string.IsNullOrWhiteSpace(note))
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.Appointments.CancellationReasonRequired);
        }

        Status = AppointmentStatus.Cancelled;
        CancellationReason = reason;
        CancellationNote = note.Trim();
        CancelledAt = DateTimeOffset.UtcNow;
        return this;
    }

    /// <summary>
    /// Records the arrival. A Trễ hẹn booking is still received: a patient who
    /// turns up after the booked time was late, not absent (bug list item 17).
    /// </summary>
    public Appointment CheckIn()
    {
        if (Status is not (AppointmentStatus.Requested or AppointmentStatus.Confirmed or AppointmentStatus.NoShow))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot perform 'CheckIn' on appointment with status '{Status}'. Expected 'Requested', 'Confirmed' or 'NoShow'.");
        }

        Status = AppointmentStatus.CheckedIn;
        CheckedInAt = DateTimeOffset.UtcNow;
        return this;
    }

    /// <summary>
    /// Takes back a "Đã đến" pressed by mistake on the reception card (owner
    /// 2026-10-28), only while the patient still waits: once in the chair — or
    /// closed with "Hẹn tái khám", which seats them — the arrival stands. The
    /// booking goes back to Đã hẹn, the status reception books with, and loses
    /// its arrival time, so the wait timer starts afresh on the next arrival;
    /// past its time the missed-appointment worker marks it Trễ hẹn again.
    /// </summary>
    public Appointment UndoCheckIn()
    {
        EnsureStatus(AppointmentStatus.CheckedIn, nameof(UndoCheckIn));
        Status = AppointmentStatus.Requested;
        CheckedInAt = null;
        ClearInvitation();
        return this;
    }

    /// <summary>
    /// "Mời lên": the doctor calls up a patient who has arrived and waits.
    /// Pressing it again changes nothing — the first call is the one reception
    /// answers.
    /// </summary>
    public Appointment Invite(Guid invitedById)
    {
        EnsureStatus(AppointmentStatus.CheckedIn, nameof(Invite));
        if (InvitedAt is not null) return this;

        InvitedAt = DateTimeOffset.UtcNow;
        InvitedById = invitedById;
        return this;
    }

    /// <summary>
    /// "Tiếp nhận": reception seats a patient the doctor called up — step 2,
    /// Đang khám. A "Lịch tạm" gets its patient record first (BA 2026-11-02).
    /// </summary>
    public Appointment Admit()
    {
        if (Status != AppointmentStatus.CheckedIn || InvitedAt is null)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot admit an appointment in status '{Status}' that the doctor has not called up.");
        }

        if (IsTemporary)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.TemporaryNeedsRecord,
                $"Appointment {Id} is temporary: create the patient record before admitting.");
        }

        return Start();
    }

    private void ClearInvitation()
    {
        InvitedAt = null;
        InvitedById = null;
    }

    /// <summary>
    /// A patient arrives on the day they are booked for: a booking on 21/10
    /// cannot be received on 07/10, and its wait timer must not start (bug list
    /// item 25). Only a booking not yet received is checked — every step that
    /// would receive it (check-in, and Start/Complete/Hẹn tái khám, which check
    /// in on the way) asks first. Kept out of <see cref="CheckIn"/> so seeding a
    /// past day's visits still works.
    /// </summary>
    public void EnsureCanArriveOn(DateOnly today)
    {
        // TEMP-BUG25-OFF (2026-10-07): BA asked to switch the same-day check-in
        // rule off while they test. Uncomment to restore it — grep the tag for
        // the two FE locks that go with it.
        // if ((Status is AppointmentStatus.Requested or AppointmentStatus.Confirmed or AppointmentStatus.NoShow)
        //     && ClinicCalendar.DateOf(Slot.Start) != today)
        // {
        //     throw new BusinessException(
        //         BlueDentalDomainErrorCodes.Appointments.CheckInNotToday,
        //         "Only a booking for today can be checked in.");
        // }
    }

    public Appointment Start()
    {
        // Auto check-in if not done yet (outcome shortcuts skip the step buttons).
        if (Status is AppointmentStatus.Requested or AppointmentStatus.Confirmed)
            CheckIn();

        EnsureStatus(AppointmentStatus.CheckedIn, nameof(Start));
        Status = AppointmentStatus.InProgress;
        StartedAt = DateTimeOffset.UtcNow;
        // In the chair the outcome reads "Chuyển bác sĩ", whoever started the
        // visit; "Đổi lịch hẹn" no longer applies (owner 2026-10-27, P2710.drawio).
        if (Outcome is null or AppointmentOutcome.FollowUp)
            Outcome = AppointmentOutcome.TransferDoctor;
        return this;
    }

    /// <summary>
    /// "Đang khám" pressed again on the reception card (owner 2026-11-03,
    /// R-1143): the patient goes back to waiting, and so does a visit already
    /// finished — Hoàn tất goes with it. The arrival time stays, so the wait
    /// timer runs on from it. The outcome the chair ticked is dropped. A visit
    /// closed with "Hẹn tái khám" has its next visit booked on it and stays.
    /// </summary>
    public Appointment UndoStart()
    {
        EnsureNotRevisited(nameof(UndoStart));
        if (Status is not (AppointmentStatus.InProgress or AppointmentStatus.Completed))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot perform 'UndoStart' on appointment with status '{Status}'. Expected 'InProgress' or 'Completed'.");
        }

        Status = AppointmentStatus.CheckedIn;
        StartedAt = null;
        CompletedAt = null;
        Outcome = null;
        return this;
    }

    /// <summary>
    /// "Hoàn tất" pressed again on the reception card (owner 2026-11-03,
    /// R-1143): the patient is back in the chair, and the outcome reads
    /// "Chuyển bác sĩ" again as it did before Hoàn tất. A visit closed with
    /// "Hẹn tái khám" has its next visit booked on it and stays.
    /// </summary>
    public Appointment UndoComplete()
    {
        EnsureNotRevisited(nameof(UndoComplete));
        EnsureStatus(AppointmentStatus.Completed, nameof(UndoComplete));
        Status = AppointmentStatus.InProgress;
        CompletedAt = null;
        Outcome = AppointmentOutcome.TransferDoctor;
        return this;
    }

    private void EnsureNotRevisited(string action)
    {
        if (Outcome is AppointmentOutcome.Revisit)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot perform '{action}' on appointment {Id}: it closed with a revisit booked.");
        }
    }

    public Appointment Complete(string? notes = null)
    {
        // Auto advance through earlier steps when an outcome shortcut fires.
        if (Status is AppointmentStatus.Requested or AppointmentStatus.Confirmed)
            CheckIn();
        if (Status is AppointmentStatus.CheckedIn)
            Start();

        EnsureStatus(AppointmentStatus.InProgress, nameof(Complete));
        Status = AppointmentStatus.Completed;
        CompletedAt = DateTimeOffset.UtcNow;
        // "Hoàn tất" reads "Kết thúc điều trị" unless the visit closed with a
        // "Hẹn tái khám" (owner 2026-10-27, P2710.drawio).
        if (Outcome is not AppointmentOutcome.Revisit)
            Outcome = AppointmentOutcome.EndTreatment;
        // Hoàn tất with no note of its own keeps the Ghi chú written at
        // booking (R-1038); clearing it is the editor's job.
        if (notes is not null)
            Notes = notes;
        return this;
    }

    /// <summary>
    /// Trễ hẹn by the clock: the booked start time has passed and the patient
    /// has not arrived — the booking is still only Đã hẹn / Đã xác nhận and
    /// carries no arrival time (R-1034).
    /// </summary>
    public bool IsMissedAt(DateTimeOffset now) =>
        Status is AppointmentStatus.Requested or AppointmentStatus.Confirmed
        && CheckedInAt is null
        && Slot.Start <= now;

    public Appointment MarkNoShow()
    {
        EnsureNotArrived();
        if (Status is not (AppointmentStatus.Confirmed or AppointmentStatus.Requested))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot mark no-show an appointment in status {Status}.");
        }

        Status = AppointmentStatus.NoShow;
        return this;
    }

    /// <summary>
    /// The slot an edit asks for. Only Khách đang chờ — arrived, not yet in the
    /// chair — may keep or take a time that has passed (R-1354); any other
    /// booking may not be saved in the past.
    /// </summary>
    public AppointmentSlot SlotForEdit(DateTimeOffset start, DateTimeOffset end) =>
        Status == AppointmentStatus.CheckedIn
            ? AppointmentSlot.ForWaitingPatient(start, end)
            : new AppointmentSlot(start, end);

    /// <summary>
    /// Moves the booking to another slot or dentist. The status is not
    /// touched: the edit dialog states the status it wants through
    /// <see cref="ChangeStatus"/>, so a late appointment moved to next week is
    /// still late until someone says otherwise. Only a visit that is in the
    /// chair or over cannot move; a cancelled or late one may be moved and
    /// put back on the book in the same save.
    /// </summary>
    public Appointment Reschedule(AppointmentSlot newSlot, Guid? newDentistId = null)
    {
        var moved = !Slot.ValueEquals(newSlot)
            || (newDentistId.HasValue && newDentistId.Value != DentistId);
        if (!moved) return this;

        if (Status is AppointmentStatus.InProgress or AppointmentStatus.Completed)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot reschedule an appointment in status {Status}.");
        }

        Slot = newSlot;
        if (newDentistId.HasValue && newDentistId.Value != DentistId && Status == AppointmentStatus.CheckedIn)
            ClearInvitation();
        if (newDentistId.HasValue) DentistId = newDentistId.Value;
        return this;
    }

    public Appointment AssignDentist(Guid dentistId)
    {
        if (Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot reassign dentist on an appointment in status {Status}.");
        }

        // A waiting patient handed to another doctor waits for that doctor's call.
        if (dentistId != DentistId && Status == AppointmentStatus.CheckedIn) ClearInvitation();
        DentistId = dentistId;
        return this;
    }

    /// <summary>
    /// The edit dialog's Trạng thái select, which always offers Đã hẹn, Đã huỷ
    /// and Trễ hẹn. Naming the group the appointment is already in changes
    /// nothing. Cancelling and marking late go through their own transitions;
    /// Đã hẹn puts a cancelled or late appointment back on the book. Arrival
    /// is recorded by reception, so the dialog can neither set an arrival
    /// status nor undo one. Cancelling needs <paramref name="cancellationNote"/>.
    /// A visit that arrived and was then cancelled cannot be marked late: it is
    /// refused before anything changes. Đã đến (or Đã hẹn) restores it to the
    /// arrival status it had (R-1034).
    /// </summary>
    public Appointment ChangeStatus(
        AppointmentStatus target,
        CancellationReason cancellationReason,
        string? cancellationNote = null)
    {
        if (GroupOf(target) == GroupOf(Status)) return this;
        if (target == AppointmentStatus.NoShow) EnsureNotArrived();

        return target switch
        {
            AppointmentStatus.Cancelled => Cancel(cancellationReason, cancellationNote),
            AppointmentStatus.NoShow => (Status == AppointmentStatus.Cancelled ? Restore() : this).MarkNoShow(),
            AppointmentStatus.Requested or AppointmentStatus.Confirmed => Restore(),
            // Đã đến on a visit cancelled after arriving: the dialog's way back.
            _ when GroupOf(target) == GroupOf(AppointmentStatus.CheckedIn) && CheckedInAt is not null => Restore(),
            _ => throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot move an appointment to {target} from the edit dialog."),
        };
    }

    /// <summary>
    /// Puts a cancelled or late appointment back where it stood and forgets
    /// why it was cancelled. One that never arrived goes back on the book as
    /// Confirmed; one cancelled after arriving returns to Đã đến, or to Đang
    /// khám if it had started, keeping its arrival time (R-1034) — otherwise
    /// the missed-appointment worker would mark it late once the slot passed.
    /// </summary>
    public Appointment Restore()
    {
        if (Status is not (AppointmentStatus.Cancelled or AppointmentStatus.NoShow))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot restore an appointment in status {Status}.");
        }

        Status = StartedAt is not null ? AppointmentStatus.InProgress
            : CheckedInAt is not null ? AppointmentStatus.CheckedIn
            : AppointmentStatus.Confirmed;
        CancellationReason = null;
        CancellationNote = null;
        CancelledAt = null;
        return this;
    }

    private void EnsureNotArrived()
    {
        if (CheckedInAt is not null)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.ArrivedCannotBeLate,
                "The patient already arrived; the appointment cannot be marked late.");
        }
    }

    /// <summary>
    /// The four groups the patient screen counts: booked, arrived, cancelled,
    /// late. Requested and Confirmed are both "BE:Status:Scheduled"; CheckedIn, InProgress
    /// and Completed are all "BE:Status:Arrived".
    /// </summary>
    private static int GroupOf(AppointmentStatus status) => status switch
    {
        AppointmentStatus.Requested or AppointmentStatus.Confirmed => 0,
        AppointmentStatus.CheckedIn or AppointmentStatus.InProgress or AppointmentStatus.Completed => 1,
        AppointmentStatus.Cancelled => 2,
        _ => 3,
    };

    public Appointment SetOutcome(AppointmentOutcome outcome)
    {
        if (Status is AppointmentStatus.Cancelled)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot set outcome on a cancelled appointment.");
        }

        EnsureRescheduleBeforeChair(outcome);
        Outcome = outcome;
        return this;
    }

    /// <summary>
    /// "Đổi lịch hẹn" (FollowUp) moves a visit whose work has not begun. Once the
    /// patient is in the chair or done, the visit closes with "Hẹn tái khám"
    /// instead (owner 2026-10-27, docs/P2710.drawio).
    /// </summary>
    private void EnsureRescheduleBeforeChair(AppointmentOutcome outcome)
    {
        if (outcome is AppointmentOutcome.FollowUp
            && Status is AppointmentStatus.InProgress or AppointmentStatus.Completed)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.RescheduleAfterStart,
                $"Appointment {Id} is already {Status}; it cannot be rescheduled.");
        }
    }

    /// <summary>
    /// "Đổi lịch hẹn": the visit ends with the next appointment already on the
    /// book. Books it for the same patient in the same branch — with this
    /// visit's dentist unless another is named — and links it here, so the
    /// outcome can never be set without a date behind it. Only one live
    /// follow-up per visit — moving it is done on the booked appointment
    /// itself — but one that was cancelled or deleted may be replaced.
    /// </summary>
    /// <param name="currentFollowUp">
    /// The appointment <see cref="FollowUpAppointmentId"/> points at, or null
    /// when there is none or it has been deleted.
    /// </param>
    /// <param name="outcome">
    /// "Đổi lịch hẹn" or "Hẹn tái khám" — both need a booked date behind them.
    /// </param>
    public Appointment BookFollowUp(
        Guid followUpId,
        AppointmentSlot slot,
        Appointment? currentFollowUp,
        Guid? dentistId = null,
        string? chiefComplaint = null,
        AppointmentOutcome outcome = AppointmentOutcome.FollowUp)
    {
        if (outcome is not (AppointmentOutcome.FollowUp or AppointmentOutcome.Revisit))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Outcome {outcome} is not booked with a next appointment.");
        }

        EnsureRescheduleBeforeChair(outcome);
        var hasLiveFollowUp = currentFollowUp is { Status: not AppointmentStatus.Cancelled };
        if (Status is AppointmentStatus.Cancelled || IsTemporary || hasLiveFollowUp)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot book a follow-up from appointment {Id} (status {Status}).");
        }

        var followUp = new Appointment(
            followUpId,
            PatientId,
            dentistId ?? DentistId,
            BranchId,
            slot,
            AppointmentType.FollowUp,
            chiefComplaint: chiefComplaint);

        AdvanceForOutcome(outcome);
        Outcome = outcome;
        FollowUpAppointmentId = followUpId;
        return followUp;
    }

    /// <summary>
    /// "Hẹn lại - Chưa chốt ngày" (owner, 2026-10-09): the patient will come
    /// back but no date is fixed yet. Saves "Đổi lịch hẹn" / "Hẹn tái khám"
    /// without a booking — the card keeps "Cần chọn ngày giờ hẹn", so the date
    /// can still be booked from it later — and customer care calls the patient
    /// to fix one.
    /// </summary>
    /// <param name="currentFollowUp">As for <see cref="BookFollowUp"/>: a live one refuses.</param>
    public Appointment MarkRebookUndated(AppointmentOutcome outcome, Appointment? currentFollowUp)
    {
        if (outcome is not (AppointmentOutcome.FollowUp or AppointmentOutcome.Revisit))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Outcome {outcome} is not booked with a next appointment.");
        }

        EnsureRescheduleBeforeChair(outcome);
        var hasLiveFollowUp = currentFollowUp is { Status: not AppointmentStatus.Cancelled };
        if (Status is AppointmentStatus.Cancelled || IsTemporary || hasLiveFollowUp)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot rebook appointment {Id} without a date (status {Status}).");
        }

        AdvanceForOutcome(outcome);
        Outcome = outcome;
        return this;
    }

    /// <summary>
    /// "Hẹn tái khám" moves the bar one step, and that step is the last one
    /// ("Đã hẹn lại") with its time: a visit not yet in the chair stops at
    /// step 2, one already in the chair finishes at step 3. "Đổi lịch hẹn"
    /// leaves the bar where it is.
    /// </summary>
    private void AdvanceForOutcome(AppointmentOutcome outcome)
    {
        if (outcome is not AppointmentOutcome.Revisit) return;

        if (Status is AppointmentStatus.InProgress)
            Complete(Notes);
        else if (Status is not AppointmentStatus.Completed)
            Start();
    }

    public Appointment UpdateDetails(
        string? chiefComplaint = null,
        string? notes = null,
        string? color = null)
    {
        ChiefComplaint = chiefComplaint;
        Notes = notes;
        Color = color;
        return this;
    }

    /// <summary>"Gán sao" from the booking dialogs; null takes the star off (R-1240).</summary>
    public Appointment SetStar(string? star)
    {
        Star = AppointmentStar.Normalize(star);
        return this;
    }

    /// <summary>
    /// Ghi chú on its own, from the patient's Lịch hẹn tab (R-1063). The booking
    /// dialogs no longer show it (R-1055), so this is where it is kept up. A
    /// remark never moves the booking, so every status takes one (owner,
    /// 2026-10-28). Blank clears it.
    /// </summary>
    public Appointment SetNotes(string? notes)
    {
        var text = notes?.Trim();
        if (!string.IsNullOrEmpty(text))
        {
            Check.Length(text, nameof(notes), NotesMaxLength);
        }

        Notes = string.IsNullOrEmpty(text) ? null : text;
        return this;
    }

    /// <summary>
    /// "Đặt cờ". Any status takes one — a marker never moves the visit.
    /// Flagging a flagged visit again keeps who flagged it first, and when.
    /// </summary>
    public Appointment Flag(Guid flaggedById)
    {
        if (IsFlagged) return this;

        IsFlagged = true;
        FlaggedAt = DateTimeOffset.UtcNow;
        FlaggedById = flaggedById;
        return this;
    }

    /// <summary>"Gỡ cờ". Clearing a visit that carries no flag changes nothing.</summary>
    public Appointment Unflag()
    {
        IsFlagged = false;
        FlaggedAt = null;
        FlaggedById = null;
        return this;
    }

    public Appointment UpdateTempPatientInfo(string patientName, string? patientPhone)
    {
        if (!IsTemporary)
            throw new BusinessException("BlueDental:Appointment:0010", "Cannot update patient info on a non-temporary appointment.");

        Check.NotNullOrWhiteSpace(patientName, nameof(patientName));
        PatientName = patientName;
        PatientPhone = patientPhone;
        return this;
    }

    /// <summary>
    /// "Lịch tạm" → a real booking once the walk-in has a patient record: the
    /// appointment now belongs to that patient and stops carrying its own name
    /// and phone.
    /// </summary>
    public Appointment AttachPatient(Guid patientId)
    {
        if (!IsTemporary)
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.NotTemporary,
                $"Appointment {Id} is not temporary.");

        Check.NotDefaultOrNull<Guid>(patientId, nameof(patientId));
        PatientId = patientId;
        IsTemporary = false;
        PatientName = null;
        PatientPhone = null;
        return this;
    }

    public Appointment UpdateSourceInfo(Guid? sourceTaxonomyId, Guid? sourceEntryId)
    {
        SourceTaxonomyId = sourceTaxonomyId;
        SourceEntryId = sourceEntryId;
        return this;
    }

    /// <summary>Makes this freshly booked appointment a session of <paramref name="seriesId"/>.</summary>
    public Appointment JoinSeries(Guid seriesId)
    {
        Check.NotDefaultOrNull<Guid>(seriesId, nameof(seriesId));
        SeriesId = seriesId;
        SeriesPlannedStart = Slot.Start;
        return this;
    }

    /// <summary>
    /// A finished session of a series ("Kết thúc") is read-only: it can be
    /// neither edited nor deleted (BA).
    /// </summary>
    public void EnsureSeriesSessionEditable()
    {
        if (SeriesId.HasValue && Status is AppointmentStatus.Completed)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.Appointments.SeriesSessionFinished);
        }
    }

    /// <summary>How this session of a series stands against what the series planned.</summary>
    /// <param name="followUp">
    /// The appointment <see cref="FollowUpAppointmentId"/> points at, or null.
    /// A session the patient never came to whose "Đổi lịch hẹn" booked another
    /// slot was moved there (owner, 2026-10-09): Đổi giờ on the planned day,
    /// Đã đổi lịch on another.
    /// </param>
    public SeriesOccurrenceState SeriesState(Appointment? followUp = null)
    {
        if (Status is AppointmentStatus.Cancelled) return SeriesOccurrenceState.Cancelled;
        var planned = SeriesPlannedStart ?? Slot.Start;
        if (MovedTo(followUp) is { } movedTo) return MoveState(planned, movedTo);
        if (Status is AppointmentStatus.Completed) return SeriesOccurrenceState.Finished;
        if (planned == Slot.Start) return SeriesOccurrenceState.Booked;
        return MoveState(planned, Slot.Start);
    }

    /// <summary>
    /// Where a session was moved by a follow-up booked from it: only one the
    /// patient never came to — a visit that took place and booked its next
    /// one was not moved, it was followed up.
    /// </summary>
    public DateTimeOffset? MovedTo(Appointment? followUp)
    {
        if (followUp is null || followUp.Id != FollowUpAppointmentId) return null;
        if (followUp.Status is AppointmentStatus.Cancelled) return null;
        if (Status is not (AppointmentStatus.Requested or AppointmentStatus.Confirmed or AppointmentStatus.NoShow)) return null;
        return followUp.Slot.Start;
    }

    private static SeriesOccurrenceState MoveState(DateTimeOffset planned, DateTimeOffset now) =>
        ClinicCalendar.DateOf(planned) == ClinicCalendar.DateOf(now)
            ? SeriesOccurrenceState.TimeChanged
            : SeriesOccurrenceState.Rescheduled;

    private void EnsureStatus(AppointmentStatus expected, string operation)
    {
        if (Status != expected)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Appointments.InvalidTransition,
                $"Cannot perform '{operation}' on appointment with status '{Status}'. Expected '{expected}'.");
        }
    }
}

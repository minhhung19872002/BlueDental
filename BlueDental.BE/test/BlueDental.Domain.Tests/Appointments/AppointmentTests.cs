using System;
using BlueDental.Appointments.Values;
using Volo.Abp;
using Xunit;

namespace BlueDental.Appointments;

public class AppointmentTests
{
    private readonly Guid _patientId = Guid.NewGuid();
    private readonly Guid _dentistId = Guid.NewGuid();
    private readonly Guid _branchId = Guid.NewGuid();
    private readonly AppointmentSlot _slot = new(DateTime.UtcNow.AddHours(1), DateTime.UtcNow.AddHours(2));

    [Fact]
    public void Should_Create_Appointment_With_Requested_Status()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation,
            null,
            "Kiem tra rang");

        Assert.Equal(AppointmentStatus.Requested, appointment.Status);
        Assert.Equal(_patientId, appointment.PatientId);
        Assert.Equal(_dentistId, appointment.DentistId);
    }

    [Fact]
    public void Should_Transition_Lifecycle_Correctly()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation);

        // Requested -> Confirmed
        appointment.Confirm();
        Assert.Equal(AppointmentStatus.Confirmed, appointment.Status);

        // Confirmed -> CheckedIn
        appointment.CheckIn();
        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
        Assert.NotNull(appointment.CheckedInAt);

        // CheckedIn -> InProgress
        appointment.Start();
        Assert.Equal(AppointmentStatus.InProgress, appointment.Status);
        Assert.NotNull(appointment.StartedAt);

        // InProgress -> Completed
        appointment.Complete("Kiem tra hoan tat");
        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
        Assert.NotNull(appointment.CompletedAt);
    }

    [Fact]
    public void Should_Throw_When_Invalid_Transition()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation);

        appointment.Confirm();
        appointment.CheckIn();
        appointment.Start();
        appointment.Complete();

        // Cannot start a completed appointment
        Assert.Throws<BusinessException>(() => appointment.Start());
    }

    /// <summary>
    /// The booking dialog picks a swatch and may leave a note; both ride along
    /// with the appointment from the moment it is created. The colour is stored
    /// as the swatch key, so it round-trips unchanged.
    /// </summary>
    [Fact]
    public void Should_Carry_The_Colour_And_The_Note_From_Creation()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation,
            null,
            "Kiem tra rang",
            "green",
            "Benh nhan hen buoi chieu");

        Assert.Equal("green", appointment.Color);
        Assert.Equal("Benh nhan hen buoi chieu", appointment.Notes);
    }

    /// <summary>
    /// Hoàn tất on the Tiếp nhận board sends no note: the Ghi chú written at
    /// booking must survive it, while a note given on completion replaces it.
    /// </summary>
    [Theory]
    [InlineData(null, "Ghi chu luc dat")]
    [InlineData("Ghi chu khi xong", "Ghi chu khi xong")]
    public void Complete_Should_Keep_The_Booking_Note_Unless_Given_One(string? given, string expected)
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation,
            null,
            "Kham tong quat",
            null,
            "Ghi chu luc dat");

        appointment.Complete(given);

        Assert.Equal(expected, appointment.Notes);
    }

    /// <summary>
    /// The booking form edits the reason, the note and the colour in the same
    /// submit as it moves the slot, so rescheduling alone is not enough.
    /// </summary>
    [Fact]
    public void UpdateDetails_Should_Revise_Reason_Note_And_Colour()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation,
            null,
            "Kham tong quat");

        appointment.UpdateDetails("Nieng rang", "Goi truoc mot ngay", "orange");

        Assert.Equal("Nieng rang", appointment.ChiefComplaint);
        Assert.Equal("Goi truoc mot ngay", appointment.Notes);
        Assert.Equal("orange", appointment.Color);
    }

    /// <summary>None of those three is part of the workflow, so any status may
    /// be edited.</summary>
    [Fact]
    public void UpdateDetails_Should_Be_Allowed_In_Any_Status()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation);

        appointment.Confirm();
        appointment.CheckIn();
        appointment.Start();

        appointment.UpdateDetails("Da doi", null, "red");

        Assert.Equal("Da doi", appointment.ChiefComplaint);
        Assert.Equal("red", appointment.Color);
        Assert.Equal(AppointmentStatus.InProgress, appointment.Status);
    }

    /// <summary>R-1063: Ghi chú is edited on its own from the patient's Lịch hẹn
    /// tab, whatever the status, and leaves everything else as it was.</summary>
    [Fact]
    public void SetNotes_Should_Trim_And_Touch_Nothing_Else_Even_When_Cancelled()
    {
        var appointment = new Appointment(
            Guid.NewGuid(),
            _patientId,
            _dentistId,
            _branchId,
            _slot,
            AppointmentType.Consultation,
            null,
            "Kham tong quat");
        appointment.Cancel(CancellationReason.PatientRequest, "sick");

        appointment.SetNotes("  Goi lai tuan sau  ");

        Assert.Equal("Goi lai tuan sau", appointment.Notes);
        Assert.Equal("Kham tong quat", appointment.ChiefComplaint);
        Assert.Equal(AppointmentStatus.Cancelled, appointment.Status);
        Assert.Equal("sick", appointment.CancellationNote);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void SetNotes_Should_Clear_The_Note_When_Blank(string? notes)
    {
        var appointment = NewAppointment();
        appointment.SetNotes("Ghi chu cu");

        appointment.SetNotes(notes);

        Assert.Null(appointment.Notes);
    }

    [Fact]
    public void SetNotes_Should_Refuse_A_Note_Past_The_Column_Length()
    {
        var appointment = NewAppointment();
        appointment.SetNotes("Ghi chu cu");

        Assert.Throws<ArgumentException>(() =>
            appointment.SetNotes(new string('a', Appointment.NotesMaxLength + 1)));
        appointment.SetNotes(new string('a', Appointment.NotesMaxLength));

        Assert.Equal(Appointment.NotesMaxLength, appointment.Notes!.Length);
    }

    /// <summary>
    /// Saving the edit dialog always goes through Reschedule, and the dialog
    /// states the status separately. Moving a booking therefore never changes
    /// its status on its own: a late appointment moved to next week is still
    /// late, and editing the note of one does not put it back on the book.
    /// </summary>
    [Fact]
    public void Reschedule_Should_Keep_The_Status_When_Nothing_Moved()
    {
        var appointment = NewAppointment();
        appointment.MarkNoShow();

        appointment.Reschedule(new AppointmentSlot(_slot.Start, _slot.End), _dentistId);

        Assert.Equal(AppointmentStatus.NoShow, appointment.Status);
    }

    [Fact]
    public void Reschedule_Should_Keep_A_Checked_In_Patient_Checked_In()
    {
        var appointment = NewAppointment();
        appointment.Confirm();
        appointment.CheckIn();

        appointment.Reschedule(_slot);

        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
    }

    /// <summary>R-1354: Khách đang chờ may keep or take a time that has passed.</summary>
    [Fact]
    public void SlotForEdit_Should_Let_A_Waiting_Patient_Take_A_Past_Time()
    {
        var appointment = NewAppointment();
        appointment.Confirm();
        appointment.CheckIn();
        var past = DateTimeOffset.UtcNow.AddHours(-2);

        var slot = appointment.SlotForEdit(past, past.AddMinutes(30));
        appointment.Reschedule(slot);

        Assert.Equal(past, appointment.Slot.Start);
        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
    }

    [Fact]
    public void SlotForEdit_Should_Refuse_A_Past_Time_To_A_Booking_Not_Waiting()
    {
        var booked = NewAppointment();
        var inChair = NewAppointment();
        inChair.Confirm();
        inChair.CheckIn();
        inChair.Start();
        var past = DateTimeOffset.UtcNow.AddHours(-2);

        foreach (var appointment in new[] { booked, inChair })
        {
            var error = Assert.Throws<BusinessException>(() => appointment.SlotForEdit(past, past.AddMinutes(30)));
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.SlotInThePast, error.Code);
        }
    }

    [Fact]
    public void SlotForEdit_Should_Still_Refuse_An_End_Not_After_The_Start_For_A_Waiting_Patient()
    {
        var appointment = NewAppointment();
        appointment.Confirm();
        appointment.CheckIn();
        var past = DateTimeOffset.UtcNow.AddHours(-2);

        Assert.Throws<BusinessException>(() => appointment.SlotForEdit(past, past));
        Assert.Throws<BusinessException>(() => appointment.SlotForEdit(past, past.AddMinutes(-15)));
    }

    [Fact]
    public void Reschedule_Should_Move_A_Late_Appointment_And_Leave_It_Late()
    {
        var appointment = NewAppointment();
        appointment.MarkNoShow();
        var later = new AppointmentSlot(_slot.Start.AddDays(1), _slot.End.AddDays(1));

        appointment.Reschedule(later, Guid.NewGuid());

        Assert.Equal(AppointmentStatus.NoShow, appointment.Status);
        Assert.Equal(later.Start, appointment.Slot.Start);
    }

    [Fact]
    public void Reschedule_Should_Move_A_Cancelled_Appointment()
    {
        var appointment = NewAppointment();
        appointment.Cancel(CancellationReason.PatientRequest, "sick");
        var later = new AppointmentSlot(_slot.Start.AddDays(1), _slot.End.AddDays(1));

        appointment.Reschedule(later);

        Assert.Equal(AppointmentStatus.Cancelled, appointment.Status);
        Assert.Equal(later.Start, appointment.Slot.Start);
    }

    [Fact]
    public void Reschedule_Should_Refuse_To_Move_A_Visit_In_The_Chair()
    {
        var appointment = NewAppointment();
        appointment.Confirm();
        appointment.CheckIn();
        appointment.Start();

        Assert.Throws<BusinessException>(() =>
            appointment.Reschedule(new AppointmentSlot(_slot.Start.AddDays(1), _slot.End.AddDays(1))));
    }

    /// <summary>
    /// Trạng thái in the edit dialog always offers Đã hẹn, Đã huỷ and Trễ hẹn,
    /// whatever the appointment is now.
    /// </summary>
    [Fact]
    public void ChangeStatus_Should_Cancel_With_The_Given_Reason()
    {
        var appointment = NewAppointment();

        appointment.ChangeStatus(AppointmentStatus.Cancelled, CancellationReason.PatientNoResponse, " no answer ");

        Assert.Equal(AppointmentStatus.Cancelled, appointment.Status);
        Assert.Equal(CancellationReason.PatientNoResponse, appointment.CancellationReason);
        Assert.Equal("no answer", appointment.CancellationNote);
    }

    /// <summary>Bug list #16: a cancel without a written reason is refused.</summary>
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Cancel_Should_Require_A_Reason(string? note)
    {
        var appointment = NewAppointment();

        var ex = Assert.Throws<BusinessException>(() => appointment.Cancel(CancellationReason.PatientRequest, note));
        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.CancellationReasonRequired, ex.Code);
        Assert.Throws<BusinessException>(() =>
            appointment.ChangeStatus(AppointmentStatus.Cancelled, CancellationReason.PatientRequest, note));
        Assert.Equal(AppointmentStatus.Requested, appointment.Status);
        Assert.Null(appointment.CancelledAt);
    }

    [Fact]
    public void ChangeStatus_Should_Mark_No_Show()
    {
        var appointment = NewAppointment();
        appointment.Confirm();

        appointment.ChangeStatus(AppointmentStatus.NoShow, CancellationReason.PatientRequest);

        Assert.Equal(AppointmentStatus.NoShow, appointment.Status);
    }

    [Fact]
    public void ChangeStatus_Should_Do_Nothing_Within_The_Same_Group()
    {
        var booked = NewAppointment();
        booked.Confirm();
        booked.ChangeStatus(AppointmentStatus.Requested, CancellationReason.PatientRequest);
        Assert.Equal(AppointmentStatus.Confirmed, booked.Status);

        var done = NewAppointment();
        done.Confirm();
        done.CheckIn();
        done.Start();
        done.Complete();
        done.ChangeStatus(AppointmentStatus.InProgress, CancellationReason.PatientRequest);
        Assert.Equal(AppointmentStatus.Completed, done.Status);
    }

    [Fact]
    public void ChangeStatus_Should_Put_A_Cancelled_Appointment_Back_On_The_Book()
    {
        var appointment = NewAppointment();
        appointment.Cancel(CancellationReason.PatientRequest, "sick");

        appointment.ChangeStatus(AppointmentStatus.Requested, CancellationReason.PatientRequest);

        Assert.Equal(AppointmentStatus.Confirmed, appointment.Status);
        Assert.Null(appointment.CancellationReason);
        Assert.Null(appointment.CancellationNote);
    }

    [Fact]
    public void ChangeStatus_Should_Put_A_Late_Appointment_Back_On_The_Book()
    {
        var appointment = NewAppointment();
        appointment.MarkNoShow();

        appointment.ChangeStatus(AppointmentStatus.Confirmed, CancellationReason.PatientRequest);

        Assert.Equal(AppointmentStatus.Confirmed, appointment.Status);
    }

    [Fact]
    public void ChangeStatus_Should_Move_Between_Cancelled_And_Late()
    {
        var appointment = NewAppointment();

        appointment.ChangeStatus(AppointmentStatus.Cancelled, CancellationReason.PatientRequest, "busy");
        appointment.ChangeStatus(AppointmentStatus.NoShow, CancellationReason.PatientRequest);
        Assert.Equal(AppointmentStatus.NoShow, appointment.Status);
        Assert.Null(appointment.CancellationReason);

        appointment.ChangeStatus(AppointmentStatus.Cancelled, CancellationReason.Other, "moved away");
        Assert.Equal(AppointmentStatus.Cancelled, appointment.Status);
        Assert.Equal(CancellationReason.Other, appointment.CancellationReason);
    }

    [Fact]
    public void ChangeStatus_Should_Refuse_The_Arrival_Statuses()
    {
        var appointment = NewAppointment();

        Assert.Throws<BusinessException>(() =>
            appointment.ChangeStatus(AppointmentStatus.CheckedIn, CancellationReason.PatientRequest));
    }

    [Fact]
    public void ChangeStatus_Should_Not_Undo_An_Arrival()
    {
        var appointment = NewAppointment();
        appointment.Confirm();
        appointment.CheckIn();

        Assert.Throws<BusinessException>(() =>
            appointment.ChangeStatus(AppointmentStatus.Requested, CancellationReason.PatientRequest));
        Assert.Throws<BusinessException>(() =>
            appointment.ChangeStatus(AppointmentStatus.NoShow, CancellationReason.PatientRequest));
        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
    }

    [Fact]
    public void ChangeStatus_Should_Restore_A_Visit_Cancelled_After_Arrival_To_Arrived()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        var arrivedAt = appointment.CheckedInAt;
        appointment.Cancel(CancellationReason.Other, "mis-click");

        appointment.ChangeStatus(AppointmentStatus.Confirmed, CancellationReason.PatientRequest);

        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
        Assert.Equal(arrivedAt, appointment.CheckedInAt);
        Assert.Null(appointment.CancelledAt);
        Assert.False(appointment.IsMissedAt(_slot.End.AddHours(1)));
    }

    [Fact]
    public void ChangeStatus_To_Arrived_Should_Restore_Only_A_Visit_That_Arrived()
    {
        var arrived = NewAppointment();
        arrived.CheckIn();
        arrived.Cancel(CancellationReason.Other, "mis-click");
        arrived.ChangeStatus(AppointmentStatus.InProgress, CancellationReason.PatientRequest);
        Assert.Equal(AppointmentStatus.CheckedIn, arrived.Status);

        var neverCame = NewAppointment();
        neverCame.Cancel(CancellationReason.Other, "sick");
        Assert.Throws<BusinessException>(() =>
            neverCame.ChangeStatus(AppointmentStatus.InProgress, CancellationReason.PatientRequest));
        Assert.Equal(AppointmentStatus.Cancelled, neverCame.Status);
    }

    [Fact]
    public void Restore_Should_Put_A_Visit_Cancelled_In_The_Chair_Back_In_Progress()
    {
        var appointment = NewAppointment();
        appointment.Start();
        appointment.Cancel(CancellationReason.Other, "mis-click");

        appointment.Restore();

        Assert.Equal(AppointmentStatus.InProgress, appointment.Status);
        Assert.NotNull(appointment.StartedAt);
    }

    [Fact]
    public void ChangeStatus_Should_Refuse_To_Mark_Late_A_Visit_Cancelled_After_Arrival()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        appointment.Cancel(CancellationReason.Other, "mis-click");

        var error = Assert.Throws<BusinessException>(() =>
            appointment.ChangeStatus(AppointmentStatus.NoShow, CancellationReason.PatientRequest));

        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.ArrivedCannotBeLate, error.Code);
        Assert.Equal(AppointmentStatus.Cancelled, appointment.Status);
        Assert.NotNull(appointment.CancelledAt);
    }

    [Fact]
    public void BookFollowUp_Should_Book_The_Next_Visit_And_Link_It()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        var nextSlot = new AppointmentSlot(DateTime.UtcNow.AddDays(7), DateTime.UtcNow.AddDays(7).AddMinutes(30));
        var followUpId = Guid.NewGuid();

        var followUp = appointment.BookFollowUp(followUpId, nextSlot, null, chiefComplaint: "Tai kham");

        Assert.Equal(AppointmentOutcome.FollowUp, appointment.Outcome);
        Assert.Equal(followUpId, appointment.FollowUpAppointmentId);
        Assert.Equal(followUpId, followUp.Id);
        Assert.Equal(_patientId, followUp.PatientId);
        Assert.Equal(_dentistId, followUp.DentistId);
        Assert.Equal(_branchId, followUp.BranchId);
        Assert.Equal(AppointmentType.FollowUp, followUp.Type);
        Assert.Equal(AppointmentStatus.Requested, followUp.Status);
        Assert.Equal("Tai kham", followUp.ChiefComplaint);
    }

    // P2710.drawio (owner 2026-10-27): "Đổi lịch hẹn" (FollowUp) moves a visit
    // whose work has not begun; in the chair or done, only "Hẹn tái khám" books
    // the next one. The bar and the outcome move together.

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void BookFollowUp_Should_Refuse_Doi_Lich_Hen_Once_In_The_Chair(bool finished)
    {
        var appointment = NewAppointment();
        if (finished) appointment.Complete();
        else appointment.Start();

        var error = Assert.Throws<BusinessException>(() => appointment.BookFollowUp(Guid.NewGuid(), _slot, null));

        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.RescheduleAfterStart, error.Code);
        Assert.Null(appointment.FollowUpAppointmentId);
        Assert.NotEqual(AppointmentOutcome.FollowUp, appointment.Outcome);
    }

    [Fact]
    public void MarkRebookUndated_And_SetOutcome_Should_Refuse_Doi_Lich_Hen_In_The_Chair()
    {
        var appointment = NewAppointment();
        appointment.Start();

        var undated = Assert.Throws<BusinessException>(() =>
            appointment.MarkRebookUndated(AppointmentOutcome.FollowUp, null));
        var plain = Assert.Throws<BusinessException>(() => appointment.SetOutcome(AppointmentOutcome.FollowUp));

        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.RescheduleAfterStart, undated.Code);
        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.RescheduleAfterStart, plain.Code);
    }

    [Fact]
    public void BookFollowUp_Should_Take_Hen_Tai_Kham_On_A_Finished_Visit()
    {
        var appointment = NewAppointment();
        appointment.Complete();
        var followUpId = Guid.NewGuid();

        appointment.BookFollowUp(followUpId, _slot, null, outcome: AppointmentOutcome.Revisit);

        Assert.Equal(AppointmentOutcome.Revisit, appointment.Outcome);
        Assert.Equal(followUpId, appointment.FollowUpAppointmentId);
        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(AppointmentOutcome.FollowUp)]
    public void Start_Should_Read_Chuyen_Bac_Si(AppointmentOutcome? before)
    {
        var appointment = NewAppointment();
        if (before is { } outcome) appointment.MarkRebookUndated(outcome, null);

        appointment.Start();

        Assert.Equal(AppointmentOutcome.TransferDoctor, appointment.Outcome);
    }

    [Theory]
    [InlineData(AppointmentOutcome.TransferDoctor)]
    [InlineData(AppointmentOutcome.FollowUp)]
    public void Complete_Should_Read_Ket_Thuc_Dieu_Tri(AppointmentOutcome before)
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        appointment.SetOutcome(before);

        appointment.Complete();

        Assert.Equal(AppointmentOutcome.EndTreatment, appointment.Outcome);
    }

    [Fact]
    public void BookFollowUp_Should_Use_The_Named_Dentist()
    {
        var appointment = NewAppointment();
        var otherDentist = Guid.NewGuid();

        var followUp = appointment.BookFollowUp(Guid.NewGuid(), _slot, null, otherDentist);

        Assert.Equal(otherDentist, followUp.DentistId);
        Assert.Equal(_dentistId, appointment.DentistId);
    }

    [Fact]
    public void BookFollowUp_Should_Refuse_A_Second_Live_Follow_Up()
    {
        var appointment = NewAppointment();
        var first = appointment.BookFollowUp(Guid.NewGuid(), _slot, null);

        Assert.Throws<BusinessException>(() => appointment.BookFollowUp(Guid.NewGuid(), _slot, first));
    }

    [Fact]
    public void BookFollowUp_Should_Replace_A_Cancelled_Follow_Up()
    {
        var appointment = NewAppointment();
        var first = appointment.BookFollowUp(Guid.NewGuid(), _slot, null);
        first.Cancel(CancellationReason.PatientRequest, "sick");
        var secondId = Guid.NewGuid();

        appointment.BookFollowUp(secondId, _slot, first);

        Assert.Equal(secondId, appointment.FollowUpAppointmentId);
    }

    [Fact]
    public void BookFollowUp_Should_Refuse_A_Cancelled_Visit()
    {
        var appointment = NewAppointment();
        appointment.Cancel(CancellationReason.PatientRequest, "sick");

        Assert.Throws<BusinessException>(() => appointment.BookFollowUp(Guid.NewGuid(), _slot, null));
        Assert.Null(appointment.FollowUpAppointmentId);
    }

    [Fact]
    public void BookFollowUp_Should_Stop_A_Revisit_Before_The_Chair_At_Step_Two()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        var followUpId = Guid.NewGuid();

        appointment.BookFollowUp(followUpId, _slot, null, outcome: AppointmentOutcome.Revisit);

        Assert.Equal(AppointmentOutcome.Revisit, appointment.Outcome);
        Assert.Equal(followUpId, appointment.FollowUpAppointmentId);
        Assert.Equal(AppointmentStatus.InProgress, appointment.Status);
        Assert.NotNull(appointment.StartedAt);
        Assert.Null(appointment.CompletedAt);
    }

    [Fact]
    public void BookFollowUp_Should_Finish_A_Revisit_In_The_Chair_At_Step_Three()
    {
        var appointment = NewAppointment();
        appointment.Start();

        appointment.BookFollowUp(Guid.NewGuid(), _slot, null, outcome: AppointmentOutcome.Revisit);

        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
        Assert.NotNull(appointment.CompletedAt);
    }

    [Fact]
    public void BookFollowUp_Should_Leave_The_Bar_Alone_For_A_Follow_Up()
    {
        var appointment = NewAppointment();

        appointment.BookFollowUp(Guid.NewGuid(), _slot, null);

        Assert.Equal(AppointmentOutcome.FollowUp, appointment.Outcome);
        Assert.Null(appointment.CompletedAt);
    }

    [Theory]
    [InlineData(AppointmentOutcome.EndTreatment)]
    [InlineData(AppointmentOutcome.TransferDoctor)]
    public void BookFollowUp_Should_Refuse_An_Outcome_Without_A_Next_Visit(AppointmentOutcome outcome)
    {
        var appointment = NewAppointment();

        Assert.Throws<BusinessException>(() => appointment.BookFollowUp(Guid.NewGuid(), _slot, null, outcome: outcome));
        Assert.Null(appointment.FollowUpAppointmentId);
    }

    [Fact]
    public void MarkRebookUndated_Should_Save_The_Outcome_Without_A_Booking()
    {
        var appointment = NewAppointment();

        appointment.MarkRebookUndated(AppointmentOutcome.FollowUp, null);

        Assert.Equal(AppointmentOutcome.FollowUp, appointment.Outcome);
        Assert.Null(appointment.FollowUpAppointmentId);
        Assert.Null(appointment.CompletedAt);
    }

    [Fact]
    public void MarkRebookUndated_Should_Move_A_Revisit_Like_A_Booked_One()
    {
        var appointment = NewAppointment();
        appointment.Start();

        appointment.MarkRebookUndated(AppointmentOutcome.Revisit, null);

        Assert.Equal(AppointmentOutcome.Revisit, appointment.Outcome);
        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
    }

    [Fact]
    public void MarkRebookUndated_Should_Leave_The_Date_To_Be_Booked_Later()
    {
        var appointment = NewAppointment();
        appointment.MarkRebookUndated(AppointmentOutcome.FollowUp, null);
        var followUpId = Guid.NewGuid();

        appointment.BookFollowUp(followUpId, _slot, null);

        Assert.Equal(followUpId, appointment.FollowUpAppointmentId);
    }

    [Fact]
    public void MarkRebookUndated_Should_Refuse_When_A_Live_Follow_Up_Is_Booked()
    {
        var appointment = NewAppointment();
        var booked = appointment.BookFollowUp(Guid.NewGuid(), _slot, null);

        Assert.Throws<BusinessException>(() =>
            appointment.MarkRebookUndated(AppointmentOutcome.FollowUp, booked));
    }

    [Fact]
    public void MarkRebookUndated_Should_Refuse_A_Cancelled_Visit()
    {
        var appointment = NewAppointment();
        appointment.Cancel(CancellationReason.PatientRequest, "sick");

        Assert.Throws<BusinessException>(() =>
            appointment.MarkRebookUndated(AppointmentOutcome.FollowUp, null));
        Assert.Null(appointment.Outcome);
    }

    [Theory]
    [InlineData(AppointmentOutcome.EndTreatment)]
    [InlineData(AppointmentOutcome.TransferDoctor)]
    public void MarkRebookUndated_Should_Refuse_An_Outcome_Without_A_Next_Visit(AppointmentOutcome outcome)
    {
        var appointment = NewAppointment();

        Assert.Throws<BusinessException>(() => appointment.MarkRebookUndated(outcome, null));
    }

    [Fact]
    public void AttachPatient_Turns_A_Temporary_Appointment_Into_The_Patients()
    {
        var appointment = Appointment.CreateTemporary(
            Guid.NewGuid(), "Khach tam", "0900000000", _branchId, _slot, _dentistId);

        appointment.AttachPatient(_patientId);

        Assert.False(appointment.IsTemporary);
        Assert.Equal(_patientId, appointment.PatientId);
        Assert.Null(appointment.PatientName);
        Assert.Null(appointment.PatientPhone);
    }

    /// <summary>R-1046: Lịch tạm takes "Nội dung đặt lịch" like Tạo lịch hẹn; it stays once the hồ sơ is attached.</summary>
    [Fact]
    public void CreateTemporary_Should_Keep_The_Booking_Content()
    {
        var appointment = Appointment.CreateTemporary(
            Guid.NewGuid(), "Khach tam", "0900000000", _branchId, _slot, _dentistId,
            notes: "Ghi chu", chiefComplaint: "Nho rang khon");

        Assert.Equal("Nho rang khon", appointment.ChiefComplaint);
        Assert.Equal("Ghi chu", appointment.Notes);

        appointment.AttachPatient(_patientId);
        Assert.Equal("Nho rang khon", appointment.ChiefComplaint);
    }

    [Fact]
    public void AttachPatient_Refuses_An_Appointment_That_Is_Not_Temporary()
    {
        var appointment = NewAppointment();

        var ex = Assert.Throws<BusinessException>(() => appointment.AttachPatient(Guid.NewGuid()));
        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.NotTemporary, ex.Code);
    }

    /// <summary>
    /// Bug list item 17: a booking turns Trễ hẹn as soon as its start time
    /// passes without an arrival — no grace (owner 2026-10-06).
    /// </summary>
    [Fact]
    public void IsMissedAt_Should_Hold_As_Soon_As_The_Start_Time_Passes()
    {
        var appointment = NewAppointment();

        Assert.False(appointment.IsMissedAt(_slot.Start.AddSeconds(-1)));
        Assert.True(appointment.IsMissedAt(_slot.Start));

        appointment.Confirm();
        Assert.True(appointment.IsMissedAt(_slot.End.AddHours(1)));
    }

    [Fact]
    public void IsMissedAt_Should_Not_Hold_For_An_Arrived_Cancelled_Or_Already_Late_Booking()
    {
        var after = _slot.End.AddHours(1);

        var arrived = NewAppointment();
        arrived.CheckIn();
        Assert.False(arrived.IsMissedAt(after));

        var cancelled = NewAppointment();
        cancelled.Cancel(CancellationReason.PatientRequest, "sick");
        Assert.False(cancelled.IsMissedAt(after));

        var late = NewAppointment();
        late.MarkNoShow();
        Assert.False(late.IsMissedAt(after));
    }

    [Fact]
    public void CheckIn_Should_Receive_A_Patient_Who_Arrives_After_Being_Marked_Late()
    {
        var appointment = NewAppointment();
        appointment.MarkNoShow();

        appointment.CheckIn();

        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
        Assert.NotNull(appointment.CheckedInAt);
    }

    [Fact]
    public void UndoCheckIn_Should_Put_A_Waiting_Patient_Back_On_The_Book()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();

        appointment.UndoCheckIn();

        Assert.Equal(AppointmentStatus.Requested, appointment.Status);
        Assert.Null(appointment.CheckedInAt);

        // Arriving again starts a new wait.
        appointment.CheckIn();
        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
        Assert.NotNull(appointment.CheckedInAt);
    }

    [Fact]
    public void UndoCheckIn_Should_Leave_A_Late_Booking_To_Be_Marked_Late_Again()
    {
        var appointment = NewAppointment();
        appointment.MarkNoShow();
        appointment.CheckIn();

        appointment.UndoCheckIn();

        Assert.True(appointment.IsMissedAt(_slot.Start.AddMinutes(1)));
    }

    [Fact]
    public void UndoCheckIn_Should_Refuse_Once_The_Patient_Is_In_The_Chair()
    {
        var seated = NewAppointment();
        seated.CheckIn();
        seated.Start();
        // "Hẹn tái khám" from the wait seats the patient too.
        var revisited = NewAppointment();
        revisited.CheckIn();
        revisited.BookFollowUp(
            Guid.NewGuid(), new AppointmentSlot(_slot.Start.AddDays(7), _slot.End.AddDays(7)), null, null, null,
            AppointmentOutcome.Revisit);

        foreach (var appointment in new[] { seated, revisited, NewAppointment() })
        {
            var error = Assert.Throws<BusinessException>(() => appointment.UndoCheckIn());
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, error.Code);
        }

        Assert.NotNull(seated.CheckedInAt);
    }

    /// <summary>R-1143: "Hoàn tất" pressed again puts the patient back in the chair.</summary>
    [Fact]
    public void UndoComplete_Should_Put_The_Patient_Back_In_The_Chair()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();
        appointment.Start();
        var arrivedAt = appointment.CheckedInAt;
        var startedAt = appointment.StartedAt;
        appointment.Complete();
        Assert.Equal(AppointmentOutcome.EndTreatment, appointment.Outcome);

        appointment.UndoComplete();

        Assert.Equal(AppointmentStatus.InProgress, appointment.Status);
        Assert.Null(appointment.CompletedAt);
        Assert.Equal(arrivedAt, appointment.CheckedInAt);
        Assert.Equal(startedAt, appointment.StartedAt);
        Assert.Equal(AppointmentOutcome.TransferDoctor, appointment.Outcome);

        // Finishing again takes a new time.
        appointment.Complete();
        Assert.Equal(AppointmentStatus.Completed, appointment.Status);
        Assert.NotNull(appointment.CompletedAt);
    }

    /// <summary>
    /// R-1143: "Đang khám" pressed again sends the patient back to the wait —
    /// Hoàn tất with it — keeping the arrival, so the wait timer runs on.
    /// </summary>
    [Fact]
    public void UndoStart_Should_Send_The_Patient_Back_To_The_Wait_Keeping_The_Arrival()
    {
        var seated = NewAppointment();
        seated.CheckIn();
        seated.Invite(_dentistId);
        seated.Admit();
        var finished = NewAppointment();
        finished.CheckIn();
        finished.Start();
        finished.Complete();

        foreach (var appointment in new[] { seated, finished })
        {
            var arrivedAt = appointment.CheckedInAt;

            appointment.UndoStart();

            Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
            Assert.Equal(arrivedAt, appointment.CheckedInAt);
            Assert.Null(appointment.StartedAt);
            Assert.Null(appointment.CompletedAt);
            Assert.Null(appointment.Outcome);
        }

        // The doctor's call stands: reception seats the patient again without a new one.
        Assert.NotNull(seated.InvitedAt);
        seated.Admit();
        Assert.Equal(AppointmentStatus.InProgress, seated.Status);
        Assert.Equal(AppointmentOutcome.TransferDoctor, seated.Outcome);
        Assert.NotNull(seated.StartedAt);

        // Once back to the wait, Đã đến can be taken back too.
        finished.UndoCheckIn();
        Assert.Equal(AppointmentStatus.Requested, finished.Status);
    }

    [Fact]
    public void Undoing_The_Chair_Or_The_Finish_Should_Refuse_Where_Nothing_Is_There_To_Undo()
    {
        var waiting = NewAppointment();
        waiting.CheckIn();
        var seated = NewAppointment();
        seated.CheckIn();
        seated.Start();
        var cancelled = NewAppointment();
        cancelled.CheckIn();
        cancelled.Start();
        cancelled.Cancel(CancellationReason.PatientRequest, "sick");

        foreach (var appointment in new[] { NewAppointment(), waiting, cancelled })
        {
            var error = Assert.Throws<BusinessException>(() => appointment.UndoStart());
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, error.Code);
        }

        foreach (var appointment in new[] { NewAppointment(), waiting, seated, cancelled })
        {
            var error = Assert.Throws<BusinessException>(() => appointment.UndoComplete());
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, error.Code);
        }

        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);
        Assert.NotNull(cancelled.StartedAt);
    }

    /// <summary>R-1143: a visit closed with "Hẹn tái khám" has its next visit booked on it; its bar stays.</summary>
    [Fact]
    public void Undoing_The_Chair_Or_The_Finish_Should_Refuse_A_Visit_Closed_With_A_Revisit()
    {
        var nextSlot = new AppointmentSlot(_slot.Start.AddDays(7), _slot.End.AddDays(7));
        // Booked from the wait: the bar stops at step 2 ("Đã hẹn lại").
        var fromWait = NewAppointment();
        fromWait.CheckIn();
        fromWait.BookFollowUp(Guid.NewGuid(), nextSlot, null, null, null, AppointmentOutcome.Revisit);
        // Booked from the chair: the bar finishes at step 3.
        var fromChair = NewAppointment();
        fromChair.CheckIn();
        fromChair.Start();
        fromChair.MarkRebookUndated(AppointmentOutcome.Revisit, null);

        Assert.Equal(AppointmentStatus.InProgress, fromWait.Status);
        Assert.Equal(AppointmentStatus.Completed, fromChair.Status);
        foreach (var appointment in new[] { fromWait, fromChair })
        {
            var start = Assert.Throws<BusinessException>(() => appointment.UndoStart());
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, start.Code);
            var finish = Assert.Throws<BusinessException>(() => appointment.UndoComplete());
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, finish.Code);
            Assert.Equal(AppointmentOutcome.Revisit, appointment.Outcome);
        }
    }

    [Fact]
    public void Invite_Should_Call_Up_A_Waiting_Patient_Once()
    {
        var appointment = NewAppointment();
        appointment.CheckIn();

        appointment.Invite(_dentistId);
        var firstCall = appointment.InvitedAt;
        appointment.Invite(Guid.NewGuid());

        Assert.NotNull(firstCall);
        Assert.Equal(firstCall, appointment.InvitedAt);
        Assert.Equal(_dentistId, appointment.InvitedById);
        Assert.Equal(AppointmentStatus.CheckedIn, appointment.Status);
    }

    [Fact]
    public void Invite_Should_Refuse_A_Patient_Who_Is_Not_Waiting()
    {
        var notArrived = NewAppointment();
        var seated = NewAppointment();
        seated.CheckIn();
        seated.Start();

        foreach (var appointment in new[] { notArrived, seated })
        {
            var error = Assert.Throws<BusinessException>(() => appointment.Invite(_dentistId));
            Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, error.Code);
        }
    }

    [Fact]
    public void Admit_Should_Seat_Only_A_Called_Up_Patient()
    {
        var waiting = NewAppointment();
        waiting.CheckIn();
        var error = Assert.Throws<BusinessException>(() => waiting.Admit());
        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidTransition, error.Code);

        waiting.Invite(_dentistId);
        waiting.Admit();

        Assert.Equal(AppointmentStatus.InProgress, waiting.Status);
        Assert.NotNull(waiting.StartedAt);
    }

    /// <summary>R-1134: a called-up "Lịch tạm" is seated only once reception has made its record.</summary>
    [Fact]
    public void Admit_Should_Wait_For_The_Record_Of_A_Temporary_Booking()
    {
        var walkIn = Appointment.CreateTemporary(
            Guid.NewGuid(), "Khach tam", "0900000000", _branchId, _slot, _dentistId);
        walkIn.CheckIn();
        walkIn.Invite(_dentistId);

        var error = Assert.Throws<BusinessException>(() => walkIn.Admit());
        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.TemporaryNeedsRecord, error.Code);
        Assert.Equal(AppointmentStatus.CheckedIn, walkIn.Status);

        walkIn.AttachPatient(_patientId);
        walkIn.Admit();

        Assert.Equal(AppointmentStatus.InProgress, walkIn.Status);
    }

    [Fact]
    public void Undoing_The_Arrival_Or_Handing_To_Another_Doctor_Should_Drop_The_Call()
    {
        var undone = NewAppointment();
        undone.CheckIn();
        undone.Invite(_dentistId);
        undone.UndoCheckIn();

        var handedOver = NewAppointment();
        handedOver.CheckIn();
        handedOver.Invite(_dentistId);
        handedOver.AssignDentist(Guid.NewGuid());

        var sameDoctor = NewAppointment();
        sameDoctor.CheckIn();
        sameDoctor.Invite(_dentistId);
        sameDoctor.AssignDentist(_dentistId);

        Assert.Null(undone.InvitedAt);
        Assert.Null(handedOver.InvitedAt);
        Assert.Null(handedOver.InvitedById);
        Assert.NotNull(sameDoctor.InvitedAt);
    }

    [Fact]
    public void Flagging_Should_Mark_The_Visit_And_Remember_Who_And_When()
    {
        var appointment = NewAppointment();
        var flaggedBy = Guid.NewGuid();

        appointment.Flag(flaggedBy);

        Assert.True(appointment.IsFlagged);
        Assert.Equal(flaggedBy, appointment.FlaggedById);
        Assert.NotNull(appointment.FlaggedAt);
    }

    [Fact]
    public void Flagging_Again_Should_Keep_The_First_Flag()
    {
        var appointment = NewAppointment();
        var first = Guid.NewGuid();
        appointment.Flag(first);
        var firstAt = appointment.FlaggedAt;

        appointment.Flag(Guid.NewGuid());

        Assert.Equal(first, appointment.FlaggedById);
        Assert.Equal(firstAt, appointment.FlaggedAt);
    }

    [Fact]
    public void Unflagging_Should_Clear_The_Flag_And_Be_Harmless_When_None()
    {
        var flagged = NewAppointment();
        flagged.Flag(Guid.NewGuid());
        flagged.Unflag();

        var plain = NewAppointment();
        plain.Unflag();

        Assert.False(flagged.IsFlagged);
        Assert.Null(flagged.FlaggedAt);
        Assert.Null(flagged.FlaggedById);
        Assert.False(plain.IsFlagged);
    }

    [Fact]
    public void A_Flag_Should_Not_Move_The_Visit_And_Any_Status_Should_Take_One()
    {
        var waiting = NewAppointment();
        waiting.CheckIn();
        waiting.Flag(Guid.NewGuid());

        var cancelled = NewAppointment();
        cancelled.Cancel(CancellationReason.PatientRequest, "sick");
        cancelled.Flag(Guid.NewGuid());

        Assert.Equal(AppointmentStatus.CheckedIn, waiting.Status);
        Assert.NotNull(waiting.CheckedInAt);
        Assert.True(cancelled.IsFlagged);
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);
    }

    /// <summary>"Gán sao" (R-1240): one of four stars, or none.</summary>
    [Theory]
    [InlineData("purple", "purple")]
    [InlineData(" Red ", "red")]
    [InlineData(null, null)]
    [InlineData("", null)]
    public void SetStar_Should_Keep_One_Of_The_Four_Stars_Or_None(string? given, string? expected)
    {
        var appointment = NewAppointment().SetStar("green");

        appointment.SetStar(given);

        Assert.Equal(expected, appointment.Star);
    }

    [Theory]
    [InlineData("#6366f1")]
    [InlineData("gold")]
    public void SetStar_Should_Refuse_A_Star_The_Dialog_Does_Not_Offer(string given)
    {
        var ex = Assert.Throws<BusinessException>(() => NewAppointment().SetStar(given));

        Assert.Equal(BlueDentalDomainErrorCodes.Appointments.InvalidStar, ex.Code);
    }

    [Fact]
    public void Booking_Should_Carry_Its_Star_Into_The_History_Snapshot()
    {
        var booked = new Appointment(
            Guid.NewGuid(), _patientId, _dentistId, _branchId, _slot,
            AppointmentType.Consultation, star: "orange");
        var temp = Appointment.CreateTemporary(
            Guid.NewGuid(), "Khach tam", null, _branchId, _slot, null, null, null, star: "red");

        Assert.Equal("orange", AppointmentSnapshot.From(booked, null, null, null).Star);
        Assert.Contains(AppointmentSnapshot.From(temp, null, null, null).Fields(),
            f => f.Key == "star" && f.Value == "red");
    }

    private Appointment NewAppointment() =>
        new(Guid.NewGuid(), _patientId, _dentistId, _branchId, _slot, AppointmentType.Consultation);
}

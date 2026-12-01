# F-99 — Bác sĩ chỉ định (patient designated dentist)

Status: `VERIFIED` (2026-12-01, develop only) · R-1356

## Behaviour

- **Where it is set:** the patient record card, column LỊCH HẸN GẦN NHẤT, under the Bác sĩ picker (`DesignatedDoctorPicker`).
  - It shows even when the patient has no appointment.
  - Changing it needs `Patient.Update`. Without that permission the picker is read-only and the server answers 403.
  - Only an active dentist of the branch can be chosen; anything else returns `Patient:0042`. Null clears it.
  - A dentist deleted or deactivated after being chosen shows as "Bác sĩ không còn hoạt động" and is never filled in.
- **Autofill, not a lock.** Hook `useDesignatedDoctorAutofill`. When a NEW booking opens with an empty doctor field and a patient chosen, the designated dentist is filled in.
  - A doctor already set by a calendar column, a single-doctor filter or the user is kept.
  - Switching patient swaps the doctor, but only one the hook filled itself.
  - The user can pick another doctor. Bookings already made keep their doctor, and changing the designation never moves them.
- **Day off.** If the designated dentist is off on the chosen day, the name stays in the field with an error, and Lưu is refused with a toast and no request.
  - Choosing another day or another doctor clears the error.
  - Any other doctor who is off is cleared, as before.
- **Places that autofill:**
  - Tạo lịch hẹn (`AppointmentEditorModal`): the patient's Lịch hẹn tab, Lịch hẹn list and calendar, dashboard, CSKH/Zalo.
  - Tạo tiếp nhận (`ReceptionNewDrawer`).
  - Ticket → Đặt lịch hẹn (`BookAppointmentDialog`).
  - Tiếp nhận Hẹn tái khám / Đổi lịch hẹn: the designated dentist, else the visit's doctor.
- **Not applied, deliberately:**
  - Lịch tạm.
  - Editing an existing booking.
  - The Labo booking dialog, which keeps the order's dentist.
  - `RecallDialog`, which creates a tái khám record, not a booking.
  - The server does not enforce the designation.

## API

- `PUT /api/v1/app/patients/{id}/designated-dentist` with `{ "dentistId": "<guid|null>" }` → `PatientDto`.
- `PatientDto.designatedDentistId`.
- `AppointmentDto.patientDesignatedDentistId`, read by the Tiếp nhận cards.

## Tests

- `e2e/patient-designated-dentist.spec.ts`, 10 tests. Full stack, real login, no request interception:
  1. API edge cases: assistant, unknown GUID, deleted dentist, null, branch 2.
  2. Card set / change / clear, kept after a reload.
  3. Read-only role sees a locked picker and gets a 403.
  4. Tạo lịch hẹn: prefill, change the doctor, bookings keep their doctor.
  5. Patient switching; a manual pick is kept.
  6. Off day in Tạo lịch hẹn.
  7. Tạo tiếp nhận: prefill, switching, off day.
  8. Ticket.
  9. Đổi lịch hẹn falls back to the visit's doctor.
  10. Deleted designated dentist.
- BE:
  - `PatientDesignatedDentistTests` (Domain)
  - `PatientDesignatedDentistPersistenceTests` (EF)
  - `PatientAppServiceContractTests`
- Gotcha: a role needs `BlueDental.Staff` + `BlueDental.Staff.View` for any doctor picker to show names, because `GET /staff` is gated. A role without them sees empty doctor pickers everywhere; that was already the case before F-99.

using System;
using System.Collections.Generic;
using System.Linq;
using BlueDental.Appointments;
using BlueDental.Billing;
using BlueDental.Staff;
using BlueDental.TreatmentManagement;
using Volo.Abp.Domain.Services;

namespace BlueDental.PatientManagement;

/// <summary>
/// What one row of the patient list says about a patient, beyond the record
/// itself: the treatment state, who and what is on the slips, the money and the
/// two dates.
/// </summary>
/// <param name="TreatmentStatus">Trạng thái.</param>
/// <param name="ServiceCatalogIds">Dịch vụ, as catalog ids for the caller to name.</param>
/// <param name="DentistIds">Bác sĩ, as staff ids for the caller to name.</param>
/// <param name="ServiceName">
/// The name the newest line was sold under (R-1385); null for a line sold
/// before the snapshot, which the caller names from <paramref name="ServiceCatalogIds"/>.
/// </param>
/// <param name="TotalAmount">Số tiền.</param>
/// <param name="TotalRevenue">Thực thu.</param>
/// <param name="TotalDebt">Công nợ.</param>
/// <param name="NextAppointmentAt">Lịch hẹn gần nhất.</param>
/// <param name="LastVisitAt">Lần khám cuối.</param>
/// <param name="MoneyHidden">
/// The patient has live slips but none of their money reaches the viewer, so
/// the three money columns read masked rather than a misleading 0 (BA
/// 2026-11-09, R-1174: "che luôn đi, để bị hỏi sao nó hiện 0 nữa").
/// </param>
public sealed record PatientRollup(
    PatientTreatmentStatus TreatmentStatus,
    IReadOnlyList<Guid> ServiceCatalogIds,
    IReadOnlyList<Guid> DentistIds,
    decimal TotalAmount,
    decimal TotalRevenue,
    decimal TotalDebt,
    DateTimeOffset? NextAppointmentAt,
    DateTimeOffset? LastVisitAt,
    bool MoneyHidden = false,
    string? ServiceName = null);

/// <summary>
/// Builds the patient list's per-row rollup.
///
/// Stateless and repository-free, as domain services here are: the app service
/// loads one page of patients and the slips, payments and appointments that
/// belong to them, then asks this to fold them into rows.
///
/// The treatment state is derived on every read, never stored — the reference
/// recomputes its own <c>patientSummary.treatmentStatus</c> the same way, and a
/// stored copy would only be a second thing to keep in step.
/// </summary>
public class PatientListRollupCalculator : IDomainService
{
    private readonly PatientMoneyCalculator _money;

    public PatientListRollupCalculator(PatientMoneyCalculator money)
    {
        _money = money;
    }

    /// <param name="scope">Whose slips the viewer sees; <c>null</c> sees them all.</param>
    public PatientRollup For(
        Patient patient,
        IReadOnlyCollection<TreatmentPlan> plans,
        IReadOnlyCollection<PatientPayment> payments,
        IReadOnlyCollection<Appointment> appointments,
        DateTimeOffset now,
        SlipScope? scope = null)
    {
        var live = plans.Where(p => p.Status != TreatmentPlanStatus.Cancelled).ToList();
        // Số tiền / Thực thu / Công nợ count only what the viewer may see — the
        // same figures as the record's Hồ sơ tab (BA bug 41).
        var summary = _money.ForScope(live, payments, scope);

        /*
         * Dịch vụ and Bác sĩ name the **newest** work, one each — never a list.
         * Measured on the reference 2026-09-07 across 40 of its 54 patients: no
         * row carried a second name, including one holding two slips and several
         * lines. The two travel together, so a patient with no live line shows
         * an em dash in both columns.
         *
         * The doctor is the one on the slip that newest line belongs to, so the
         * pair describes the same piece of work rather than two unrelated ones.
         */
        var newestLine = live
            .SelectMany(p => p.Services)
            .Where(s => s.Status != TreatmentServiceStatus.Cancelled)
            .OrderByDescending(s => s.CreationTime)
            .FirstOrDefault();
        var owningPlan = newestLine is null
            ? null
            : live.FirstOrDefault(p => p.Id == newestLine.TreatmentPlanId);

        return new PatientRollup(
            TreatmentStatus: StatusOf(live),
            ServiceCatalogIds: newestLine is null ? [] : [newestLine.ServiceId],
            DentistIds: owningPlan is null ? [] : [owningPlan.DentistId],
            TotalAmount: summary.TotalPrice,
            TotalRevenue: summary.TotalPaid - summary.TotalRefund,
            // A patient who paid ahead is not in credit on this column; the
            // reference shows 0 there and keeps the surplus in Trả trước.
            TotalDebt: summary.TotalDue > 0m ? summary.TotalDue : 0m,
            NextAppointmentAt: NextAppointment(appointments, now),
            LastVisitAt: LastVisit(appointments) ?? patient.RegisteredAt,
            // A patient with no live slip owes nothing anyone could hide: 0 is the truth.
            MoneyHidden: scope is not null && live.Count > 0 && !live.Exists(scope.ShowsMoneyOf),
            ServiceName: newestLine?.ServiceName);
    }

    /// <summary>
    /// Chưa phát sinh covers two states the reference keeps apart internally —
    /// no slip at all, and a slip nobody has started — and shows both the same
    /// way. Đang điều trị is any started work; Hoàn tất needs every line done.
    /// </summary>
    private static PatientTreatmentStatus StatusOf(IReadOnlyCollection<TreatmentPlan> plans)
    {
        if (plans.Count == 0)
        {
            return PatientTreatmentStatus.None;
        }

        var lines = plans
            .SelectMany(p => p.Services)
            .Where(s => s.Status != TreatmentServiceStatus.Cancelled)
            .ToList();

        if (lines.Count == 0)
        {
            return PatientTreatmentStatus.Created;
        }

        if (lines.TrueForAll(s => s.Status == TreatmentServiceStatus.Done))
        {
            return PatientTreatmentStatus.Done;
        }

        return lines.Exists(s => s.Status is TreatmentServiceStatus.InProgress or TreatmentServiceStatus.Done)
            ? PatientTreatmentStatus.InProgress
            : PatientTreatmentStatus.Created;
    }

    /// <summary>The soonest appointment still ahead that has not been called off.</summary>
    private static DateTimeOffset? NextAppointment(
        IReadOnlyCollection<Appointment> appointments,
        DateTimeOffset now)
    {
        var upcoming = appointments
            .Where(a => a.Status is not (AppointmentStatus.Cancelled or AppointmentStatus.NoShow or AppointmentStatus.Completed))
            .Select(a => a.Slot.Start)
            .Where(start => start >= now)
            .ToList();

        return upcoming.Count == 0 ? null : upcoming.Min();
    }

    /// <summary>The last visit the patient actually turned up for.</summary>
    private static DateTimeOffset? LastVisit(IReadOnlyCollection<Appointment> appointments)
    {
        var attended = appointments
            .Where(a => a.Status is AppointmentStatus.Completed or AppointmentStatus.CheckedIn or AppointmentStatus.InProgress)
            .Select(a => a.CompletedAt ?? a.CheckedInAt ?? a.Slot.Start)
            .ToList();

        return attended.Count == 0 ? null : attended.Max();
    }
}

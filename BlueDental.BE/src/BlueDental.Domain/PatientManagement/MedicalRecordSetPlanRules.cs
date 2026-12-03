using System.Linq;
using BlueDental.TreatmentManagement;
using Volo.Abp;

namespace BlueDental.PatientManagement;

/// <summary>
/// Which treatment slips may join or leave a bộ hồ sơ.
///
/// The clinic's rule (save/P1710.drawio, owner 2026-10-17):
/// - a free slip may be added to a set;
/// - a slip still "chưa điều trị" may be taken out of its set again;
/// - a slip may sit in several live sets at once — another set holding it is
///   no obstacle (BA, 2026-11-30, R-1344; was one live set per slip). Each set
///   keeps its own link and its own sheets, so editing one never touches another;
/// - once treatment has started on a slip in a set, it stays in that set;
/// - a cancelled slip joins nothing.
/// </summary>
public static class MedicalRecordSetPlanRules
{
    /// <summary>
    /// "Chưa điều trị" — the slip reads "Đã tạo" on Kế hoạch điều trị: not yet
    /// approved into progress, or in progress with no line started. The same
    /// reading the slip list makes (planTypes.ts, planPill).
    /// </summary>
    public static bool IsNotStarted(TreatmentPlan plan) =>
        plan.Status switch
        {
            TreatmentPlanStatus.Draft or TreatmentPlanStatus.PendingApproval or TreatmentPlanStatus.Approved => true,
            TreatmentPlanStatus.InProgress => plan.Services.All(service => service.Status == TreatmentServiceStatus.Created),
            _ => false,
        };

    /// <summary>
    /// A slip joining a set: it must be the patient's and not cancelled. Another
    /// live set holding it does not matter (R-1344).
    /// </summary>
    public static void EnsureCanJoin(TreatmentPlan plan, MedicalRecordSet target)
    {
        if (plan.PatientId != target.PatientId || plan.Status == TreatmentPlanStatus.Cancelled)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.MedicalRecordSetPlanUnavailable)
                .WithData("code", plan.Code);
        }
    }

    /// <summary>A slip leaving its set: only while it has not started.</summary>
    public static void EnsureCanLeave(TreatmentPlan plan)
    {
        if (!IsNotStarted(plan))
        {
            throw Locked(plan);
        }
    }

    private static BusinessException Locked(TreatmentPlan plan) =>
        new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.MedicalRecordSetPlanLocked)
            .WithData("code", plan.Code);
}

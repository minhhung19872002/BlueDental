using System.Threading.Tasks;
using BlueDental.Data;
using BlueDental.Permissions;
using Volo.Abp.Authorization.Permissions;
using Volo.Abp.DependencyInjection;
using Volo.Abp.Users;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// "Tài chính / Kế toán › Chi phí › Xem" (BA P2010). Without it a user sees only
/// the slips they received ("Bác sĩ tiếp nhận" = them) on the patient record's
/// Kế hoạch điều trị tab and in its money cards, plus those with a line
/// assigned to them, with that line's money alone (BA bug 40; see
/// <c>OrgChartScope.VisibleSlips</c>), and the patient list's money columns are
/// masked. The admin role always sees everything, like <c>PatientPhoneMasker</c>.
///
/// TEMP-NO-COST-SCOPE (BA 2026-12-09, R-1382): money is masked nowhere for now —
/// every account sees every figure (patient list + Excel, shared-phone group,
/// CSKH {so_tien_con_lai} preview, Zalo panel). The rule is to come back once
/// the per-dentist cost rule is redesigned; the old body is kept below. Goes
/// with <c>OrgChartScopeResolver.VisibleSlipsAsync</c>. Grep TEMP-NO-COST-SCOPE.
/// </summary>
#pragma warning disable CS9113 // TEMP-NO-COST-SCOPE: kept for the commented-out rule
public class TreatmentCostAccess(ICurrentUser currentUser, IPermissionChecker permissionChecker) : IScopedDependency
#pragma warning restore CS9113
{
    public virtual Task<bool> SeesCostsAsync() => Task.FromResult(true);

    // TEMP-NO-COST-SCOPE — restore this and drop the line above:
    // private bool? _seesCosts;
    //
    // public virtual async Task<bool> SeesCostsAsync()
    // {
    //     _seesCosts ??= currentUser.IsInRole(BlueDentalAbilitySeedContributor.AdminRoleName)
    //         || await permissionChecker.IsGrantedAsync(BlueDentalAbilityPermissions.TreatmentCost.Read);
    //     return _seesCosts.Value;
    // }
}

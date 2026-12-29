using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Billing;
using BlueDental.Catalogs;
using BlueDental.CustomerCare;
using BlueDental.Exporting;
using BlueDental.Labo;
using BlueDental.Organizations;
using BlueDental.Permissions;
using BlueDental.Promotions;
using BlueDental.Staff;
using BlueDental.TreatmentManagement.Values;
using Microsoft.AspNetCore.Authorization;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.Data;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Identity;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// Phiếu điều trị (patient-treatments) and the service lines it holds.
///
/// The reference has no separate ability subject for the slip; it sits inside the
/// consulting chain, so <c>treatmentConsultation</c> guards it.
/// </summary>
[Authorize]
public class PatientTreatmentAppService : BlueDentalAppService, IPatientTreatmentAppService
{
    private readonly IRepository<TreatmentPlan, Guid> _planRepository;
    private readonly IRepository<PatientAdvise, Guid> _adviseRepository;
    private readonly IRepository<PatientPayment, Guid> _paymentRepository;
    private readonly IRepository<TreatmentStage, Guid> _stageRepository;
    private readonly IRepository<CareRecord, Guid> _careRepository;
    private readonly IRepository<CatalogEntry, Guid> _catalogRepository;
    private readonly IRepository<LaboOrder, Guid> _laboRepository;
    private readonly IRepository<PatientReExamination, Guid> _reExaminationRepository;
    private readonly IRepository<Voucher, Guid> _voucherRepository;
    private readonly IIdentityUserRepository _userRepository;
    private readonly BranchAccessChecker _branchAccess;
    private readonly PatientMoneyCalculator _money;
    private readonly StageTeethPolicy _teethPolicy;
    private readonly AfterTreatmentCareRecorder _afterTreatmentCare;
    private readonly TreatmentPlanDeletion _deletion;
    private readonly OrgChartScopeResolver _orgChartScope;
    private readonly ServiceLineProgress _lineProgress;

    public PatientTreatmentAppService(
        IRepository<TreatmentPlan, Guid> planRepository,
        IRepository<PatientAdvise, Guid> adviseRepository,
        IRepository<PatientPayment, Guid> paymentRepository,
        IRepository<TreatmentStage, Guid> stageRepository,
        IRepository<CareRecord, Guid> careRepository,
        IRepository<CatalogEntry, Guid> catalogRepository,
        IRepository<LaboOrder, Guid> laboRepository,
        IRepository<PatientReExamination, Guid> reExaminationRepository,
        IRepository<Voucher, Guid> voucherRepository,
        IIdentityUserRepository userRepository,
        BranchAccessChecker branchAccess,
        PatientMoneyCalculator money,
        StageTeethPolicy teethPolicy,
        AfterTreatmentCareRecorder afterTreatmentCare,
        TreatmentPlanDeletion deletion,
        OrgChartScopeResolver orgChartScope,
        ServiceLineProgress lineProgress)
    {
        _lineProgress = lineProgress;
        _afterTreatmentCare = afterTreatmentCare;
        _deletion = deletion;
        _orgChartScope = orgChartScope;
        _laboRepository = laboRepository;
        _reExaminationRepository = reExaminationRepository;
        _voucherRepository = voucherRepository;
        _teethPolicy = teethPolicy;
        _planRepository = planRepository;
        _adviseRepository = adviseRepository;
        _paymentRepository = paymentRepository;
        _stageRepository = stageRepository;
        _careRepository = careRepository;
        _catalogRepository = catalogRepository;
        _userRepository = userRepository;
        _branchAccess = branchAccess;
        _money = money;
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<PagedResultDto<TreatmentPlanSlipDto>> GetListAsync(
        GetTreatmentPlanSlipListInput input)
    {
        var branchFilter = await _branchAccess.ResolveFilterAsync(input.ClinicBranchId);
        var query = await _planRepository.WithDetailsAsync(x => x.Services, x => x.AppliedVouchers);

        if (branchFilter.Count > 0)
            query = query.Where(x => branchFilter.Contains(x.BranchId));
        if (input.PatientId.HasValue)
            query = query.Where(x => x.PatientId == input.PatientId.Value);
        if (input.Status.HasValue)
            query = query.Where(x => x.Status == input.Status.Value);
        var scope = input.TreatingScope == true ? await _orgChartScope.VisibleSlipsAsync() : null;
        if (scope is not null)
        {
            // Same reading as SlipScope.Covers(plan): received by one of them,
            // or a line whose Bác sĩ điều trị / tư vấn (the slip's when the line
            // names none) / tư vấn 2 is one of them.
            var staff = scope.Staff.ToList();
            query = query.Where(x => staff.Contains(x.DentistId)
                || x.Services.Any(s =>
                    (s.DentistId != null && staff.Contains(s.DentistId.Value))
                    || (s.ConsultantStaffId != null && staff.Contains(s.ConsultantStaffId.Value))
                    || (s.ConsultantStaffId == null && x.ConsultantStaffId != null
                        && staff.Contains(x.ConsultantStaffId.Value))
                    || (s.SecondConsultantStaffId != null && staff.Contains(s.SecondConsultantStaffId.Value))));
        }

        // A head's own slips ("Bác sĩ tiếp nhận" = them) lead the tab, newest
        // first, ahead of their team's (owner 2026-10-15).
        var leadId = input.TreatingScope == true && await _orgChartScope.HeadsAUnitAsync()
            ? CurrentUser.Id
            : null;
        var ordered = leadId is { } lead
            ? query.OrderByDescending(x => x.DentistId == lead).ThenByDescending(x => x.CreationTime)
            : query.OrderByDescending(x => x.CreationTime);

        var totalCount = query.Count();
        var plans = ordered
            .Skip(input.SkipCount)
            .Take(input.MaxResultCount)
            .ToList();

        return new PagedResultDto<TreatmentPlanSlipDto>(totalCount, await MapManyAsync(plans, scope));
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<TreatmentPlanSlipDto> GetAsync(Guid id)
    {
        var plan = await LoadAsync(id);
        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// "Chi tiết kế hoạch điều trị" and its tabs (Chi tiết điều trị, Thanh
    /// toán, Hoàn tiền, Dư nợ): the same rule as the tab's list, so a slip
    /// hidden there cannot be opened by its link either (owner 2026-10-15),
    /// and one seen only through an assigned line shows only that line's money
    /// (BA bug 40).
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<TreatmentPlanSlipDto> GetInTreatingScopeAsync(Guid id)
    {
        var plan = await LoadAsync(id);
        var scope = await _orgChartScope.VisibleSlipsAsync();
        if (scope is not null && !scope.Covers(plan))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.PlanOutsideTreatingScope,
                "This treatment plan belongs to no dentist the caller looks after.");
        }

        return (await MapManyAsync([plan], scope)).Single();
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Create)]
    public async Task<TreatmentPlanSlipDto> OpenAsync(OpenTreatmentPlanDto input)
    {
        await _branchAccess.CheckAsync(input.ClinicBranchId);

        var advises = await GetConvertibleAdvisesAsync(input);
        if (advises.Count == 0)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidAdviseTransition,
                "A treatment slip needs at least one accepted consulting line.");
        }

        var plan = TreatmentPlan.Open(
            GuidGenerator.Create(),
            input.PatientId,
            input.DentistId,
            input.ClinicBranchId,
            await GenerateCodeAsync(input.PatientId),
            input.Title.IsNullOrWhiteSpace() ? "Kế hoạch điều trị" : input.Title!,
            input.ConsultantStaffId,
            input.DiscountType,
            input.DiscountValue);

        var opened = new List<TreatmentService>();
        // A slip line is sold as its consulting line was consulted (R-1385),
        // even when Danh mục has renamed or deleted the service since.
        var consultedAs = new Dictionary<Guid, ServiceSnapshot?>();
        foreach (var advise in advises)
        {
            var line = plan.AddService(
                GuidGenerator.Create(),
                advise.ServiceId,
                advise.Id,
                advise.Price,
                advise.Quantity,
                advise.DiscountType,
                advise.DiscountValue,
                advise.Teeth.ToList(),
                // The consulting line's list price is the line's giá gốc, kept
                // as it is even under an agreed price above it: the line lists
                // at the higher of the two (R-1396), and a later cut below the
                // giá gốc still reads as Giảm dịch vụ.
                originalPrice: advise.OriginalPrice);
            opened.Add(line);
            consultedAs[line.Id] = advise.SoldAs;

            advise.ConvertTo(plan.Id);
        }

        await StampFromCatalogAsync(opened, consultedAs);

        // "Quy định giảm giá" (Cụm 11 mục 12): the slip's own discount, before
        // vouchers (a voucher is a promotion, not the user's discount). The
        // lines were checked when they were consulted.
        await EnsurePlanDiscountAsync(plan, DiscountLimit.Measure.None);

        // Redeemed in the same unit of work as the slip: if the slip fails to
        // write, no use is burnt; if a voucher refuses, no slip opens.
        var vouchers = await RedeemVouchersAsync(plan, input.VoucherIds);

        await _planRepository.InsertAsync(plan, autoSave: true);
        await _adviseRepository.UpdateManyAsync(advises, autoSave: true);
        if (vouchers.Count > 0)
        {
            await _voucherRepository.UpdateManyAsync(vouchers, autoSave: true);
        }

        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// Loads the picked vouchers and burns one use on each — staging's
    /// <c>POST /voucher/apply</c> per coupon (BA item 24). The redemption day
    /// is the clinic's, not UTC's: a voucher valid through today must still
    /// apply at 23:30 Hà Nội.
    /// </summary>
    private async Task<List<Voucher>> RedeemVouchersAsync(TreatmentPlan plan, List<Guid>? voucherIds)
    {
        var ids = (voucherIds ?? []).Distinct().ToList();
        if (ids.Count == 0)
        {
            return [];
        }

        var found = await _voucherRepository.GetListAsync(v => ids.Contains(v.Id));
        if (found.Count != ids.Count)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Promotions.VoucherNotFound,
                "One of the picked vouchers no longer exists.");
        }

        // Keep the client's order so the slip lists coupons as they were ticked.
        var vouchers = ids.Select(id => found.Single(v => v.Id == id)).ToList();

        var planQuery = await _planRepository.GetQueryableAsync();
        var onSlips = planQuery
            .Where(p => p.PatientId == plan.PatientId)
            .SelectMany(p => p.AppliedVouchers)
            .Where(v => ids.Contains(v.VoucherId))
            .Select(v => v.VoucherId)
            .ToList();

        // A voucher picked at payment time (P2910) is a use too, while its
        // receipt is not cancelled — unpaid ones hold theirs.
        List<Guid> onReceipts;
        using (DataFilter.Disable<ISettleable>())
        {
            var paymentQuery = await _paymentRepository.GetQueryableAsync();
            onReceipts = paymentQuery
                .Where(p => p.PatientId == plan.PatientId
                    && p.VoucherId != null
                    && p.Status != PatientPaymentStatus.Cancelled
                    && ids.Contains(p.VoucherId.Value))
                .Select(p => p.VoucherId!.Value)
                .ToList();
        }

        var priorUses = onSlips
            .Concat(onReceipts)
            .GroupBy(voucherId => voucherId)
            .ToDictionary(g => g.Key, g => g.Count());

        // A service voucher may name the group instead of the service (R-949).
        var serviceIds = plan.Services.Select(s => s.ServiceId).Distinct().ToList();
        Dictionary<Guid, Guid> serviceGroups;
        using (DataFilter.Disable<ISoftDelete>())
        {
            var catalogQuery = await _catalogRepository.GetQueryableAsync();
            serviceGroups = (await AsyncExecuter.ToListAsync(catalogQuery
                    .Where(c => serviceIds.Contains(c.Id))
                    .Select(c => new { c.Id, c.TaxonomyId })))
                .ToDictionary(c => c.Id, c => c.TaxonomyId);
        }

        var clinicToday = DateOnly.FromDateTime(Clock.Now.ToUniversalTime().Add(ClinicUtcOffset));
        plan.RedeemVouchers(vouchers, priorUses, clinicToday, GuidGenerator.Create, serviceGroups);
        return vouchers;
    }

    private static readonly TimeSpan ClinicUtcOffset = TimeSpan.FromHours(7);

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> ApplyDiscountAsync(Guid id, ApplyPlanDiscountDto input)
    {
        var plan = await LoadAsync(id);
        var before = PlanDiscountOf(plan);
        plan.ApplyDiscount(input.DiscountType, input.DiscountValue);
        await EnsurePlanDiscountAsync(plan, before);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> AddServiceAsync(Guid id, AddTreatmentServiceDto input)
    {
        var plan = await LoadAsync(id);
        var slipBefore = PlanDiscountOf(plan);

        // The price the picker offered — Danh mục's "Giá sau giảm", as Phiếu tư
        // vấn and Chuyển đổi sell it (R-1235) — is the line's giá gốc. The row
        // may lower it (Giảm dịch vụ) or raise it (R-1396, listed at its price).
        var salePrice = await CatalogPriceAsync(input.ServiceId);

        var line = plan.AddService(
            GuidGenerator.Create(),
            input.ServiceId,
            sourceAdviseId: null,
            input.Price,
            input.Quantity,
            input.DiscountType,
            input.DiscountValue,
            PatientDiagnosisAppService.ToToothSelections(input.Teeth),
            originalPrice: salePrice);
        await EnsureLineDiscountAsync(line, DiscountLimit.Measure.None);
        await EnsurePlanDiscountAsync(plan, slipBefore);
        await StampFromCatalogAsync([line]);

        line.SetDetails(
            input.DiagnosisId,
            input.DentistId,
            input.Note,
            input.DiagnoserStaffId,
            input.SecondDiagnoserStaffId,
            input.ConsultantStaffId,
            input.SecondConsultantStaffId);

        if (input.Status.HasValue && input.Status.Value != TreatmentServiceStatus.Created)
        {
            line.SetInitialStatus(input.Status.Value);
        }

        plan.CloseIfAllServicesDone();
        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// "Chỉnh sửa" — the plan table's pencil. The line keeps its service and its
    /// status; everything the inline row shows can be rewritten, within what
    /// <see cref="TreatmentService.Revise"/> allows a line that has been paid on
    /// or is being treated.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> UpdateServiceAsync(
        Guid id, Guid serviceLineId, UpdateTreatmentServiceDto input)
    {
        var plan = await LoadAsync(id);
        var line = plan.GetService(serviceLineId);

        // A line a paid receipt let off (TN giảm / voucher, P2910) is as settled
        // as one it collected money on.
        var paymentQuery = await _paymentRepository.WithDetailsAsync(x => x.Lines);
        var settled = LineSettlement
            .Of(plan, paymentQuery.Where(PatientPayment.PaysPlan(plan.Id)).ToList())
            .GetValueOrDefault(line.Id, LineSettlement.None);
        var paidOnLine = settled.Cash + settled.Relief;

        var stageQuery = await _stageRepository.GetQueryableAsync();
        var lineStages = stageQuery.Where(s => s.TreatmentServiceId == line.Id).ToList();
        var staged = _teethPolicy.CoveredTeeth(line.Teeth, lineStages);
        var before = await LineDiscountAsync(line);
        var slipBefore = PlanDiscountOf(plan);

        line.Revise(
            input.Price,
            input.Quantity,
            PatientDiagnosisAppService.ToToothSelections(input.Teeth),
            input.DiagnosisId,
            paidOnLine,
            staged,
            input.DiscountType is { } discountType
                ? (discountType, input.DiscountValue ?? 0m)
                : null);
        await EnsureLineDiscountAsync(line, before);
        await EnsurePlanDiscountAsync(plan, slipBefore);

        line.SetDetails(
            input.DiagnosisId,
            input.DentistId,
            input.Note,
            input.DiagnoserStaffId,
            input.SecondDiagnoserStaffId,
            input.ConsultantStaffId,
            input.SecondConsultantStaffId);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> CompleteServiceAsync(Guid id, Guid serviceLineId)
    {
        var plan = await LoadAsync(id);
        var line = plan.GetService(serviceLineId);
        // BA P2910_03: a service whose labo order has not passed QC cannot be
        // completed — the same rule that locks its later công đoạn.
        if (await HasOpenLaboOrderAsync(serviceLineId))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Labo.ServiceLockedByLabo,
                "A labo order of the service is not QC-passed yet.");
        }

        line.Complete();
        plan.CloseIfAllServicesDone();

        await _planRepository.UpdateAsync(plan, autoSave: true);

        // Finishing the line is the patient's treatment visit for Sau điều trị
        // (QA 2026-10-06); the task links the line's live công đoạn.
        var stageQuery = await _stageRepository.GetQueryableAsync();
        var stageIds = await AsyncExecuter.ToListAsync(stageQuery
            .Where(s => s.TreatmentServiceId == line.Id && !s.IsSuperseded && !s.IsGuarantee)
            .Select(s => s.Id));
        await _afterTreatmentCare.RecordVisitAsync(
            line.PatientId,
            line.ClinicBranchId,
            line.DentistId ?? plan.DentistId,
            stageIds,
            Clock.Now);

        return (await MapManyAsync([plan])).Single();
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> CancelServiceAsync(Guid id, Guid serviceLineId)
    {
        var plan = await LoadAsync(id);
        await GuardNoOpenLaboOrderAsync(serviceLineId);
        var slipBefore = PlanDiscountOf(plan);
        plan.GetService(serviceLineId).Cancel();
        plan.CloseIfAllServicesDone();
        // A VNĐ slip discount over fewer services is a bigger share (Cụm 11 mục 12).
        await EnsurePlanDiscountAsync(plan, slipBefore);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// "Khôi phục dịch vụ" — the ↺ on a "Hủy dịch vụ" line (owner 2026-11-13,
    /// R-1230), under the same right as cancelling it. The line comes back as
    /// "Đã tạo" and its công đoạn move it on as they would have (in treatment,
    /// or done once every one is ticked); a slip the cancel had closed re-opens.
    /// Nothing about money is written: every figure is derived from the line's
    /// status, so receipts and refunds that name the line count against it again.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> RestoreServiceAsync(Guid id, Guid serviceLineId)
    {
        var plan = await LoadAsync(id);
        var slipBefore = PlanDiscountOf(plan);
        var line = plan.RestoreService(serviceLineId);

        var lineStages = await _stageRepository.GetListAsync(s => s.TreatmentServiceId == line.Id);
        _lineProgress.Move(plan, line, lineStages);
        plan.ReopenIfAnyServiceActive();
        // The line's share of the slip discount comes back with it.
        await EnsurePlanDiscountAsync(plan, slipBefore);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// "Xóa" — the bin in the plan table's Thao tác column (owner 2026-10-15,
    /// R-953). Only a line still "Đã tạo" goes, and only while nothing has been
    /// written against it: a receipt or refund (even one refunded back to zero
    /// still names the line in the ledger, reports and e-invoices), a công đoạn,
    /// a tái khám or a labo order. The consulting line it came from goes back to
    /// accepted, free for a slip again — as when the whole slip is deleted.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Delete)]
    public async Task<TreatmentPlanSlipDto> DeleteServiceAsync(Guid id, Guid serviceLineId)
    {
        var plan = await LoadAsync(id);
        var slipBefore = PlanDiscountOf(plan);
        var line = plan.RemoveService(serviceLineId);

        await GuardNothingWrittenAgainstAsync(plan.Id, line.Id);
        await ReleaseAdviseAsync(plan.Id, line.SourceAdviseId);

        plan.CloseIfAllServicesDone();
        await EnsurePlanDiscountAsync(plan, slipBefore);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    private async Task GuardNothingWrittenAgainstAsync(Guid planId, Guid serviceLineId)
    {
        var payments = await _paymentRepository.WithDetailsAsync(x => x.Lines);
        // A service line id belongs to one slip, so any receipt naming it counts,
        // whichever slip it was opened from (F-101).
        var paid = await AsyncExecuter.AnyAsync(payments.Where(p =>
            p.Lines.Any(l => l.TreatmentServiceId == serviceLineId)));
        if (paid)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceHasPayments,
                "The service line has payments against it.");
        }

        var recorded = await _stageRepository.AnyAsync(s => s.TreatmentServiceId == serviceLineId)
            || await _reExaminationRepository.AnyAsync(r => r.TreatmentServiceId == serviceLineId)
            || await _laboRepository.AnyAsync(o => o.TreatmentServiceId == serviceLineId);
        if (recorded)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceHasRecords,
                "The service line has treatment records against it.");
        }
    }

    private async Task ReleaseAdviseAsync(Guid planId, Guid? adviseId)
    {
        var advise = await ConvertedAdviseOnAsync(planId, adviseId);
        if (advise is null)
        {
            return;
        }

        advise.ReleaseFromPlan();
        await _adviseRepository.UpdateAsync(advise, autoSave: true);
    }

    /// <summary>
    /// The consulting line of a converted slip line takes the new line's
    /// service, price and teeth (BA 2026-12-29, R-1399), so Phiếu tư vấn shows
    /// what the slip charges. A line raised without one changes nothing.
    /// </summary>
    private async Task FollowConversionAsync(Guid planId, TreatmentService line)
    {
        var advise = await ConvertedAdviseOnAsync(planId, line.SourceAdviseId);
        if (advise is null)
        {
            return;
        }

        advise.FollowConversion(line);
        await _adviseRepository.UpdateAsync(advise, autoSave: true);
    }

    /// <summary>The consulting line, while it is still pulled into this slip.</summary>
    private async Task<PatientAdvise?> ConvertedAdviseOnAsync(Guid planId, Guid? adviseId)
    {
        if (!adviseId.HasValue)
        {
            return null;
        }

        var advise = await _adviseRepository.FindAsync(adviseId.Value);
        return advise is { Status: PatientAdviseStatus.Converted } && advise.TreatmentPlanId == planId
            ? advise
            : null;
    }

    /// <summary>
    /// "Hủy phiếu Labo": the reference (2026-09-24) issues one
    /// <c>PUT /orders/{id}/update-status {status: canceled, statusClinic: canceled}</c>
    /// per order of the line and then reloads the slip; the line's own status
    /// is untouched. Since P2910_03 every unfinished order (Nháp through Trả
    /// hàng) is cancelled; QC-passed and cancelled ones are left as they are.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> CancelServiceLaboOrdersAsync(Guid id, Guid serviceLineId)
    {
        var plan = await LoadAsync(id);
        plan.GetService(serviceLineId);

        var orders = await _laboRepository.GetListAsync(o => o.TreatmentServiceId == serviceLineId);
        var open = orders.Where(o => o.IsUnfinished).ToList();
        foreach (var order in open)
        {
            order.CancelForServiceChange();
        }

        if (open.Count > 0)
        {
            await _laboRepository.UpdateManyAsync(open, autoSave: true);
        }

        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// The reference's guard on cancel and convert (2026-09-24): a line whose
    /// labo order is still with the labo answers 400
    /// "Dịch vụ có đơn labo chưa hoàn tất, không thể huỷ.". Since P2910_03 an
    /// order is finished once it passed QC (Hoàn thành / Bảo hành) or was
    /// cancelled — <see cref="LaboOrder.IsUnfinished"/>.
    /// </summary>
    private async Task GuardNoOpenLaboOrderAsync(Guid serviceLineId)
    {
        if (await HasOpenLaboOrderAsync(serviceLineId))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceHasOpenLaboOrder,
                "The service line has a labo order that is not finished yet.");
        }
    }

    /// <summary>
    /// A labo order of the line that is neither QC-passed (Hoàn thành / Bảo
    /// hành) nor cancelled — Nháp counts (owner 2026-10-30, decision 9).
    /// </summary>
    private Task<bool> HasOpenLaboOrderAsync(Guid serviceLineId) =>
        _laboRepository.AnyAsync(o =>
            o.TreatmentServiceId == serviceLineId
            && o.Status != LaboStatus.Completed
            && o.Status != LaboStatus.Warranty
            && o.Status != LaboStatus.Cancelled);

    /// <summary>
    /// "Chuyển đổi dịch vụ" — closes the line and writes the one that takes its
    /// place, then moves the money already collected across.
    ///
    /// Measured on the reference 2026-09-22: the closed line keeps its own price
    /// and goes to status `replaced` (printed "BE:Status:Converted"), a fresh line is
    /// written for the new service, and the two point at each other through
    /// `replacedId`. What the reference does with công đoạn of the closed line
    /// could not be reproduced here — see docs/clone/unknowns.md.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> ConvertServiceAsync(
        Guid id, Guid serviceLineId, ConvertTreatmentServiceDto input)
    {
        if (string.IsNullOrWhiteSpace(input.Note))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.InvalidPlanTransition,
                "A conversion must say why.");
        }

        var plan = await LoadAsync(id);
        var old = plan.GetService(serviceLineId);
        await GuardNoOpenLaboOrderAsync(serviceLineId);

        // The reference refuses the conversion outright on a line that is
        // finished or cancelled — its own `treatment.validation.convertNotAllowed`,
        // "Dịch vụ đã hoàn thành/huỷ không được phép chuyển đổi." (read off its
        // published bundle 2026-09-22). A line already replaced is closed the
        // same way. Checked here rather than left to the aggregate's GuardOpen
        // so the reason reaches the screen instead of a generic transition error.
        if (old.Status is TreatmentServiceStatus.Done
            or TreatmentServiceStatus.Cancelled
            or TreatmentServiceStatus.Replaced)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceConvertNotAllowed,
                $"A service line in status {old.Status} cannot be converted.");
        }

        // And a line with a finished công đoạn stays put even while its own status
        // is still open: that work was done and charged against *this* service,
        // so moving the line would strand it. Stages are their own aggregate, so
        // the question has to be asked here.
        if (await _stageRepository.AnyAsync(stage =>
                stage.TreatmentServiceId == serviceLineId
                && stage.Status == TreatmentStageStatus.Completed))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.ServiceHasCompletedStage,
                "A service line with a completed công đoạn cannot be converted.");
        }

        var newServiceId = input.ConversionType == ServiceConversionType.Replace
            ? input.ServiceId ?? Guid.Empty
            : old.ServiceId;

        if (newServiceId == Guid.Empty)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.Catalogs.CatalogEntryNotFound,
                "A replacement must name the service it converts to.");
        }

        var unitPrice = input.ConversionType == ServiceConversionType.Replace
            ? await CatalogPriceAsync(newServiceId)
            : old.Price;

        var teeth = PatientDiagnosisAppService.ToToothSelections(input.Teeth);
        // One per tooth picked, but a whole jaw is one unit: the reference
        // stores "Nguyên hàm" as a single tooth code, so 32.000.000 đ on
        // "Nguyên hàm" stays 32.000.000 đ, while 17, 16, 15 is three times it.
        // BlueDental stores the jaw as its 16/32 teeth, so it must be folded back.
        var quantity = ToothArch.WholeJawOf(teeth) is null ? Math.Max(teeth.Count, 1) : 1;
        var gross = unitPrice * quantity;
        var charge = Math.Clamp(input.PaymentAmount ?? gross, 0m, gross);
        // "Thanh toán" below the price is a discount too (Cụm 11 mục 12), and
        // so is carrying a lowered unit price onto more teeth: measured
        // against the catalogue price of what the line becomes.
        var convertedList = await DiscountGuard.ReferencePriceAsync(newServiceId, unitPrice) * quantity;
        var slipBefore = PlanDiscountOf(plan);
        await DiscountGuard.EnsureAsync(convertedList, Math.Max(convertedList - charge, 0m));

        var line = plan.ConvertService(
            serviceLineId, GuidGenerator.Create(), newServiceId, unitPrice, quantity, charge, teeth);
        // Kept on the same service, the line keeps the name it was sold under;
        // replaced, it is sold as Danh mục names the new service now (R-1385).
        await StampFromCatalogAsync(
            [line],
            input.ConversionType == ServiceConversionType.Replace
                ? null
                : new Dictionary<Guid, ServiceSnapshot?> { [line.Id] = old.SoldAs });
        await EnsurePlanDiscountAsync(plan, slipBefore);

        line.SetDetails(
            old.DiagnosisId,
            old.DentistId,
            input.Note,
            input.DiagnoserStaffId,
            input.SecondDiagnoserStaffId,
            input.ConsultantStaffId,
            input.SecondConsultantStaffId);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        await FollowConversionAsync(plan.Id, line);
        await MoveCollectedMoneyAsync(plan, old.Id, line.Id, charge, input.DifferenceHandling);

        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// Copies each service's "% thuế" from Danh mục onto the new lines, so the
    /// slip charges VAT as the catalog's "Thực thu gồm VAT" promised — and keeps
    /// charging it that way if the catalog changes later. A service without a
    /// service config (or no longer in the catalog) is KCT.
    ///
    /// And the service's name, ĐVT and code (R-1385), unless the line carries
    /// them over (<paramref name="carried"/>, by line id) from the consulting
    /// line it was opened from or the line it was converted from. A line whose
    /// service is gone from the catalog altogether stays without one.
    /// </summary>
    private async Task StampFromCatalogAsync(
        IReadOnlyCollection<TreatmentService> lines,
        IReadOnlyDictionary<Guid, ServiceSnapshot?>? carried = null)
    {
        var serviceIds = lines.Select(l => l.ServiceId).Distinct().ToList();
        Dictionary<Guid, CatalogEntry> services;
        // A consultation taken before its service was deleted still opens a
        // slip at the service's rate.
        using (DataFilter.Disable<ISoftDelete>())
        {
            var query = await _catalogRepository.WithDetailsAsync(c => c.ServiceConfig);
            services = (await AsyncExecuter.ToListAsync(query.Where(c => serviceIds.Contains(c.Id))))
                .ToDictionary(c => c.Id);
        }

        foreach (var line in lines)
        {
            var service = services.GetValueOrDefault(line.ServiceId);
            line.StampTaxRate(service?.ServiceConfig?.TaxRate ?? ServiceTaxRate.NotTaxable);

            var soldAs = carried?.GetValueOrDefault(line.Id)
                ?? (service is null ? null : ServiceSnapshot.Of(service));
            if (soldAs is not null)
            {
                line.StampService(soldAs);
            }
        }
    }

    private DiscountLimitGuard DiscountGuard => LazyServiceProvider.LazyGetRequiredService<DiscountLimitGuard>();

    /// <summary>
    /// The slip's own %/VNĐ discount — before the cap at the slip total, so a
    /// VNĐ discount bigger than the slip cannot hide behind it — against the
    /// slip's services. Vouchers are left out (a promotion, not the user's).
    /// </summary>
    private static DiscountLimit.Measure PlanDiscountOf(TreatmentPlan plan) =>
        new(plan.PlanBase, plan.OwnDiscountUncapped);

    /// <summary>
    /// The slip's own discount must still fit after anything that changes the
    /// services it is taken off (Cụm 11 mục 12): adding services grows a % slip
    /// discount, cancelling or cheapening them grows a VNĐ one's share.
    /// </summary>
    private async Task EnsurePlanDiscountAsync(TreatmentPlan plan, DiscountLimit.Measure before)
    {
        var now = PlanDiscountOf(plan);
        await DiscountGuard.EnsureAsync(now.ListAmount, now.Discount, before);
    }

    /// <summary>
    /// What a line takes off its service's catalogue price ("Giá sau giảm") —
    /// a lowered unit price and a carried-over discount alike.
    /// </summary>
    private async Task<DiscountLimit.Measure> LineDiscountAsync(TreatmentService line)
    {
        var list = await DiscountGuard.ReferencePriceAsync(line.ServiceId, line.OriginalPrice) * line.Quantity;
        return new DiscountLimit.Measure(list, Math.Max(list - line.EffectiveAmount, 0m));
    }

    private async Task EnsureLineDiscountAsync(TreatmentService line, DiscountLimit.Measure previous)
    {
        var now = await LineDiscountAsync(line);
        await DiscountGuard.EnsureAsync(now.ListAmount, now.Discount, previous);
    }

    /// <summary>
    /// The price a service is sold at — Danh mục's "Giá sau giảm", the list
    /// price less the discount set on the service — as Chọn dịch vụ prices a
    /// new line (R-1184). A service without a service config sells at its price.
    /// </summary>
    private async Task<decimal> CatalogPriceAsync(Guid serviceId)
    {
        var query = await _catalogRepository.WithDetailsAsync(c => c.ServiceConfig);
        var catalog = await AsyncExecuter.FirstOrDefaultAsync(query.Where(c => c.Id == serviceId))
            ?? throw new BusinessException(
                BlueDentalDomainErrorCodes.Catalogs.CatalogEntryNotFound,
                "That service is not in the catalog.");

        var price = catalog.Price ?? 0m;
        return catalog.ServiceConfig?.PriceAfterDiscount(price) ?? price;
    }

    /// <summary>
    /// Follows the money across a conversion: what was collected on the closed
    /// line moves to the new one, up to what the new one costs. Anything over
    /// is refunded or left as the patient's credit, which is the choice the
    /// dialog's "Xử lý chênh lệch" offers.
    /// </summary>
    private async Task MoveCollectedMoneyAsync(
        TreatmentPlan plan,
        Guid oldLineId,
        Guid newLineId,
        decimal charge,
        ConversionDifferenceHandling? handling)
    {
        // The receipt's own lines are what say which service was paid, and a bare
        // GetListAsync leaves them unloaded — the money would then move nowhere.
        var receiptQuery = await _paymentRepository.WithDetailsAsync(x => x.Lines);
        var receipts = receiptQuery
            .Where(PatientPayment.PaysPlan(plan.Id))
            .Where(p => p.Kind == PatientPaymentKind.Payment)
            .OrderBy(p => p.PaidAt)
            .ToList();

        var budget = charge;
        var touched = new List<PatientPayment>();

        foreach (var receipt in receipts)
        {
            if (budget <= 0m)
            {
                break;
            }

            var moved = receipt.Redirect(oldLineId, newLineId, budget, GuidGenerator.Create);
            if (moved <= 0m)
            {
                continue;
            }

            budget -= moved;
            touched.Add(receipt);
        }

        if (touched.Count > 0)
        {
            await _paymentRepository.UpdateManyAsync(touched, autoSave: true);
        }

        if (handling != ConversionDifferenceHandling.Refund)
        {
            return;
        }

        var leftOnOldLine = receipts.Sum(p => p.AmountFor(oldLineId));
        if (leftOnOldLine <= 0m)
        {
            return;
        }

        var refund = PatientPayment.Record(
            GuidGenerator.Create(),
            plan.PatientId,
            plan.BranchId,
            PatientPaymentKind.Refund,
            PaymentMethodKind.Cash,
            leftOnOldLine,
            await NextRefundCodeAsync(plan.BranchId),
            CurrentUser.Id ?? plan.DentistId,
            Clock.Now,
            plan.Id,
            "Hoàn trả chênh lệch chuyển đổi dịch vụ",
            splitMode: PaymentSplitMode.Manual,
            lines: [(oldLineId, leftOnOldLine)],
            lineIdFactory: GuidGenerator.Create);

        await _paymentRepository.InsertAsync(refund, autoSave: true);
    }

    /// <summary>Per-branch, per-year refund sequence — HT26-0002, as receipts use.</summary>
    private async Task<string> NextRefundCodeAsync(Guid clinicBranchId)
    {
        var year = Clock.Now.Year;
        var query = await _paymentRepository.GetQueryableAsync();
        var sequence = query.Count(x =>
            x.ClinicBranchId == clinicBranchId
            && x.Kind == PatientPaymentKind.Refund
            && x.CreationTime.Year == year) + 1;

        return string.Format("HT{0:D2}-{1:D4}", year % 100, sequence);
    }

    /// <summary>
    /// Drag-and-drop of a service line. Only the reading order moves, so this
    /// runs on a finished slip as well — and it deliberately leaves the slip's
    /// own status alone, unlike the calls that change a line's state.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<TreatmentPlanSlipDto> ReorderServiceAsync(
        Guid id, ReorderTreatmentServiceDto input)
    {
        var plan = await LoadAsync(id);
        plan.ReorderService(input.ServiceLineId, input.SortOrder);

        await _planRepository.UpdateAsync(plan, autoSave: true);
        return (await MapManyAsync([plan])).Single();
    }

    /// <summary>
    /// "Xoá phiếu điều trị" (BlueDental-local, owner 2026-10-14): soft-deletes
    /// the slip and everything written against it, so it neither shows nor
    /// counts anywhere — see <see cref="TreatmentPlanDeletion"/>.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.DeletePlan)]
    public async Task DeleteAsync(Guid id)
    {
        var plan = await LoadAsync(id);
        await _deletion.DeleteAsync(plan);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Print)]
    public async Task<byte[]> ExportPdfAsync(Guid id)
    {
        var plan = await LoadAsync(id);
        var dto = (await MapManyAsync([plan])).Single();

        var rows = dto.Services
            .Select(line => new ClinicDocumentRow(
            [
                line.ServiceName ?? line.Code,
                line.Quantity.ToString(),
                $"{line.Price:N0}",
                $"{line.DiscountAmount:N0}",
                $"{line.EffectiveAmount:N0}"
            ]))
            .ToList();

        rows.Add(new ClinicDocumentRow(
            [L["BE:Field:GrandTotal"].Value, string.Empty, string.Empty, $"{dto.ServiceVoucherAmount + dto.PlanDiscountAmount:N0}", $"{dto.TotalAmount:N0}"],
            IsTotal: true));

        var document = new ClinicDocument
        {
            ClinicName = "BlueDental",
            Title = L["BE:Perm:TreatmentRecords"].Value,
            Code = dto.Code,
            PrintedAt = Clock.Now,
            SignatureLabel = L["BE:Col:ReceivingDoctor"].Value,
            Fields =
            [
                new ClinicDocumentField(L["BE:Col:ReceivingDoctor"].Value, dto.DentistJobTitle ?? dto.DentistName ?? "—"),
                new ClinicDocumentField(L["BE:Field:CreatedDate"].Value, dto.CreationTime.ToString("dd/MM/yyyy")),
                new ClinicDocumentField(L["BE:Field:Progress"].Value, $"{dto.ProgressPercent}%"),
                new ClinicDocumentField(L["BE:Status:Paid"].Value, $"{dto.Payment.TotalPaid:N0} đ"),
                new ClinicDocumentField(L["BE:Field:Remaining"].Value, $"{dto.Payment.TotalDue:N0} đ")
            ],
            Headers = [L["BE:Common:Service"].Value, L["BE:Col:Quantity"].Value, L["BE:Field:UnitPrice"].Value, L["BE:Common:Discount"].Value, L["BE:Col:Total"].Value],
            Rows = rows
        };

        return document.ToBytes();
    }

    private async Task<TreatmentPlan> LoadAsync(Guid id)
    {
        var query = await _planRepository.WithDetailsAsync(x => x.Services, x => x.AppliedVouchers);
        var plan = query.FirstOrDefault(x => x.Id == id)
            ?? throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.TreatmentPlanNotFound,
                "Treatment plan not found.");

        await _branchAccess.CheckAsync(plan.BranchId);
        return plan;
    }

    /// <summary>The accepted lines this slip should pull in.</summary>
    private async Task<List<PatientAdvise>> GetConvertibleAdvisesAsync(OpenTreatmentPlanDto input)
    {
        var query = await _adviseRepository.GetQueryableAsync();

        var candidates = query
            .Where(x => x.PatientId == input.PatientId)
            .Where(x => x.ClinicBranchId == input.ClinicBranchId)
            .Where(x => x.Status == PatientAdviseStatus.Accepted)
            .ToList();

        return input.AdviseIds.Count == 0
            ? candidates
            : candidates.Where(x => input.AdviseIds.Contains(x.Id)).ToList();
    }

    /// <summary>
    /// Slip numbers run per patient: DT01, DT02, ... Deleted slips still hold
    /// their number, so deleting DT01 never hands DT02 out a second time.
    /// </summary>
    private async Task<string> GenerateCodeAsync(Guid patientId)
    {
        using (DataFilter.Disable<ISoftDelete>())
        {
            var query = await _planRepository.GetQueryableAsync();
            var used = query.Count(x => x.PatientId == patientId) + 1;
            return $"DT{used:D2}";
        }
    }

    /// <param name="scope">
    /// The viewer's treating scope, on the reads that apply it: a slip it sees
    /// only through assigned lines comes back with those lines' money alone.
    /// </param>
    private async Task<List<TreatmentPlanSlipDto>> MapManyAsync(
        IReadOnlyCollection<TreatmentPlan> plans,
        SlipScope? scope = null)
    {
        if (plans.Count == 0)
        {
            return [];
        }

        var planIds = plans.Select(p => p.Id).ToList();
        var patientIds = plans.Select(p => p.PatientId).Distinct().ToList();

        // Lines carry the per-service share, so they travel with the receipt.
        var paymentQuery = await _paymentRepository.WithDetailsAsync(x => x.Lines);
        var payments = paymentQuery.Where(p => patientIds.Contains(p.PatientId)).ToList();

        var stageQuery = await _stageRepository.GetQueryableAsync();
        // Whole rows rather than a projection: the line reports which of its
        // teeth its công đoạn hold (StagedTeeth), and those ride in the JSON
        // column a projection would not read.
        var stages = stageQuery
            .Where(s => s.TreatmentId.HasValue && planIds.Contains(s.TreatmentId.Value))
            .ToList();

        // Chăm sóc sau điều trị hangs off the stages, not the service line: a care
        // record names the stages it follows up, so a line counts as cared for as
        // soon as one of its stages is on a record. The latest record wins when
        // more than one covers the same line.
        var careQuery = await _careRepository.GetQueryableAsync();
        var cares = careQuery
            .Where(c => patientIds.Contains(c.PatientId))
            .OrderByDescending(c => c.CreationTime)
            .Select(c => new { c.Status, StageIds = c.StageIds })
            .ToList();

        var careByStage = new Dictionary<Guid, CareStatus>();
        foreach (var care in cares)
        {
            foreach (var stageId in care.StageIds)
            {
                careByStage.TryAdd(stageId, care.Status);
            }
        }

        var stagesByService = stages
            .GroupBy(s => s.TreatmentServiceId)
            .ToDictionary(g => g.Key, g => g.Select(s => s.Id).ToList());

        // Đã thu of one line — its share of every receipt that named it — and
        // what those receipts let it off (P2910). A receipt covers several
        // services, so both are read off its lines, not off the receipt total.
        var settledByPlan = plans.ToDictionary(plan => plan.Id, plan => LineSettlement.Of(plan, payments));
        LineSettlement SettledOn(TreatmentPlan plan, TreatmentService line) =>
            settledByPlan[plan.Id].GetValueOrDefault(line.Id, LineSettlement.None);
        // Hoàn tiền per line, for the "Khôi phục dịch vụ" warning (R-1230).
        var refundedByLine = payments
            .Where(p => p.Kind == PatientPaymentKind.Refund
                && p.TreatmentPlanId.HasValue && planIds.Contains(p.TreatmentPlanId.Value))
            .SelectMany(p => p.Lines)
            .GroupBy(l => l.TreatmentServiceId)
            .ToDictionary(g => g.Key, g => g.Sum(l => l.Amount));

        var lines = plans.SelectMany(p => p.Services).ToList();
        var serviceIds = lines
            .Select(s => s.ServiceId)
            .Concat(lines.Select(s => s.DiagnosisId ?? Guid.Empty))
            .Where(x => x != Guid.Empty)
            .Distinct()
            .ToList();
        // **Both** navigations, or the one left out comes back null and its
        // column silently reads zero: this used to be a projection, which loaded
        // ServiceConfig implicitly, and including only Stages made every line
        // report warrantyDays 0 — no line offered Bảo hành any more (R-282).
        // Deleted services included: a slip line keeps naming the service it
        // was sold as after Danh mục deletes it.
        List<CatalogEntry> catalogRows;
        using (DataFilter.Disable<ISoftDelete>())
        {
            var catalogQuery = await _catalogRepository.WithDetailsAsync(
                c => c.Stages,
                c => c.ServiceConfig);
            catalogRows = catalogQuery
                .Where(c => serviceIds.Contains(c.Id))
                .ToList();
        }
        var serviceNames = catalogRows.ToDictionary(c => c.Id, c => c.Name);
        var catalogPrices = catalogRows.ToDictionary(c => c.Id, c => c.Price);
        var serviceUnits = catalogRows.ToDictionary(c => c.Id, c => c.Unit);
        var serviceCodes = catalogRows.ToDictionary(c => c.Id, c => c.Code);
        var serviceGroups = catalogRows.ToDictionary(c => c.Id, c => c.TaxonomyId);
        var warrantyDays = catalogRows.ToDictionary(
            c => c.Id,
            c => c.ServiceConfig?.WarrantyDays ?? 0);
        // The công đoạn form needs the step names, so the line carries the
        // service's own list rather than the form fetching the catalog again.
        var serviceSteps = catalogRows.ToDictionary(
            c => c.Id,
            c => c.Stages
                .OrderBy(step => step.SortOrder)
                .Select(step => new ServiceStepDto
                {
                    Id = step.Id,
                    Name = step.Name,
                    Value = step.Value,
                })
                .ToList());

        var staffIds = plans
            .SelectMany(p => new[] { p.DentistId, p.ConsultantStaffId ?? Guid.Empty })
            .Concat(lines.SelectMany(s => new[]
            {
                s.DentistId ?? Guid.Empty,
                s.DiagnoserStaffId ?? Guid.Empty,
                s.SecondDiagnoserStaffId ?? Guid.Empty,
                s.ConsultantStaffId ?? Guid.Empty,
                s.SecondConsultantStaffId ?? Guid.Empty
            }))
            .Where(x => x != Guid.Empty)
            .Distinct()
            .ToList();

        var users = staffIds.Count == 0 ? [] : await _userRepository.GetListByIdsAsync(staffIds);
        var staffNames = users.ToDictionary(u => u.Id, u => u.Name ?? u.UserName);
        var jobTitles = StaffJobTitles.Of(users);

        var lineIds = lines.Select(l => l.Id).ToList();
        var laboOrders = lineIds.Count == 0
            ? []
            // With teeth: Hết hạn bảo hành reads every activated card, and an
            // order loaded bare would count as all-expired.
            : await _laboRepository.GetListAsync(o =>
                o.TreatmentServiceId != null && lineIds.Contains(o.TreatmentServiceId.Value),
                includeDetails: true);
        var laboToday = ClinicCalendar.DateOf(DateTimeOffset.UtcNow);
        var laboByService = laboOrders
            .Where(o => o.TreatmentServiceId.HasValue)
            .GroupBy(o => o.TreatmentServiceId!.Value)
            .ToDictionary(g => g.Key, g => g
                .OrderBy(o => o.CreationTime)
                .Select(o => new TreatmentServiceLaboOrderDto
                {
                    Id = o.Id,
                    OrderCode = o.OrderCode,
                    Status = o.Status,
                    Kind = o.Kind,
                    IsUnfinished = o.IsUnfinished,
                    DueAt = o.DueAt,
                    ReceivedAt = o.ReceivedAt,
                    IsWarrantyExpired = o.IsWarrantyExpiredOn(laboToday)
                })
                .ToList());

        // "Giảm KHDT" / "Voucher KHDT" per line, worked out once per slip.
        var shareParts = plans.ToDictionary(p => p.Id, p => p.DiscountShareParts());

        var dtos = plans.Select(plan => new TreatmentPlanSlipDto
        {
            Id = plan.Id,
            PatientId = plan.PatientId,
            BranchId = plan.BranchId,
            DentistId = plan.DentistId,
            ConsultantStaffId = plan.ConsultantStaffId,
            Code = plan.Code,
            Title = plan.Title,
            Status = plan.Status,
            ProgressPercent = plan.ProgressPercent,
            DiscountType = plan.DiscountType,
            DiscountValue = plan.DiscountValue,
            VoucherDiscountAmount = plan.VoucherDiscountAmount,
            ServicesGrossTotal = plan.ServicesGrossTotal,
            ServicesTotal = plan.ServicesTotal,
            ServicesDiscountAmount = plan.ServicesDiscountAmount,
            PlanDiscountAmount = plan.PlanDiscountAmount,
            ServiceVoucherAmount = plan.ServiceVoucherTotal,
            TotalDiscountAmount = plan.TotalDiscountAmount,
            TotalAmount = plan.TotalAmount,
            TaxAmount = plan.TaxAmount,
            PayableAmount = plan.PayableAmount,
            Payment = MapPayment(_money.ForPlan(plan, payments)),
            AppliedVouchers = plan.AppliedVouchers
                // As ticked — the order they were worked out in (R-949).
                .OrderBy(v => v.Position)
                .Select(v => new AppliedVoucherDto
                {
                    VoucherId = v.VoucherId,
                    Code = v.Code,
                    Name = v.Name,
                    DiscountType = v.DiscountType,
                    DiscountValue = v.DiscountValue,
                    MaxDiscountAmount = v.MaxDiscountAmount,
                    ScopeTarget = v.ScopeTarget == VoucherScopeTarget.Service ? "service" : "treatment",
                    DiscountAmount = v.DiscountAmount
                })
                .ToList(),
            Services = plan.Services
                // Lines never dragged all hold 0, so the slip keeps the
                // reference's default — newest first — until the clinic drags one.
                .OrderBy(s => s.SortOrder)
                .ThenByDescending(s => s.CreationTime)
                .Select(line => new TreatmentServiceDto
                {
                    Id = line.Id,
                    TreatmentPlanId = line.TreatmentPlanId,
                    ServiceId = line.ServiceId,
                    SourceAdviseId = line.SourceAdviseId,
                    Code = line.Code,
                    OriginalPrice = line.OriginalPrice,
                    CatalogPrice = catalogPrices.GetValueOrDefault(line.ServiceId),
                    // As sold (R-1385); lines from before the snapshot read Danh mục.
                    Unit = line.ServiceName is null ? serviceUnits.GetValueOrDefault(line.ServiceId) : line.ServiceUnit,
                    ServiceCode = line.ServiceName is null
                        ? serviceCodes.GetValueOrDefault(line.ServiceId)
                        : line.ServiceCode,
                    ServiceGroupId = serviceGroups.TryGetValue(line.ServiceId, out var group) ? group : null,
                    Price = line.Price,
                    Quantity = line.Quantity,
                    DiscountType = line.DiscountType,
                    DiscountValue = line.DiscountValue,
                    GrossAmount = line.GrossAmount,
                    DiscountAmount = line.DiscountAmount,
                    EffectiveAmount = line.EffectiveAmount,
                    ServiceDiscountAmount = line.ServiceDiscountAmount,
                    ServiceVoucherAmount = plan.ServiceVoucherOf(line),
                    PlanDiscountShare = shareParts[plan.Id].GetValueOrDefault(line.Id).Own,
                    PlanVoucherShare = shareParts[plan.Id].GetValueOrDefault(line.Id).Voucher,
                    ChargedAmount = plan.ChargedAmountOf(line),
                    TaxRate = line.TaxRate,
                    TaxPercent = line.TaxPercent,
                    // VAT once the paid receipts' relief is off (P2910).
                    TaxAmount = plan.TaxAmountOf(line, SettledOn(plan, line).Relief),
                    PayableAmount = plan.PayableAmountOf(line, SettledOn(plan, line).Relief),
                    Status = line.Status,
                    SortOrder = line.SortOrder,
                    ReplacedId = line.ReplacedId,
                    Teeth = PatientDiagnosisAppService.ToToothDtos(line.Teeth),
                    ServiceName = line.ServiceNameOr(serviceNames),
                    WarrantyDays = warrantyDays.TryGetValue(line.ServiceId, out var days) ? days : 0,
                    ServiceSteps = serviceSteps.TryGetValue(line.ServiceId, out var steps)
                        ? steps
                        : [],
                    StageCount = stages.Count(s => s.TreatmentServiceId == line.Id),
                    CompletedStageCount = stages.Count(s =>
                        s.TreatmentServiceId == line.Id && s.Status == TreatmentStageStatus.Completed),
                    StagedTeeth = _teethPolicy
                        .CoveredTeeth(line.Teeth, stages.Where(s => s.TreatmentServiceId == line.Id))
                        .OrderBy(code => code)
                        .ToList(),
                    StageNotes = stages
                        .Where(s => s.TreatmentServiceId == line.Id && !string.IsNullOrWhiteSpace(s.Note))
                        .OrderBy(s => s.SequenceNumber)
                        .Select(s => s.Note!)
                        .ToList(),
                    PaidAmount = SettledOn(plan, line).Cash,
                    RefundedAmount = refundedByLine.GetValueOrDefault(line.Id),
                    // Còn nợ is what the line is charged after the slip discount
                    // (voucher included), so the lines' Còn nợ add up to Thành tiền
                    // and a receipt can never collect the pre-voucher price (R-585).
                    // VAT included, like the receipt it is collected by, and less
                    // what paid receipts let it off (P2910).
                    OutstandingAmount = plan.OutstandingOf(line, SettledOn(plan, line)),
                    ReliefAmount = SettledOn(plan, line).Relief,
                    PreTaxOutstandingAmount = plan.PreTaxOutstandingOf(line, SettledOn(plan, line)),
                    AfterCareStatus = AfterCareOn(careByStage, stagesByService, line.Id),
                    LabOrders = laboByService.TryGetValue(line.Id, out var labo) ? labo : [],
                    DiagnosisId = line.DiagnosisId,
                    DiagnosisName = NameOf(serviceNames, line.DiagnosisId),
                    DentistId = line.DentistId,
                    DentistName = NameOf(staffNames, line.DentistId),
                    Note = line.Note,
                    DiagnoserStaffId = line.DiagnoserStaffId,
                    DiagnoserName = NameOf(staffNames, line.DiagnoserStaffId),
                    SecondDiagnoserStaffId = line.SecondDiagnoserStaffId,
                    SecondDiagnoserName = NameOf(staffNames, line.SecondDiagnoserStaffId),
                    ConsultantStaffId = line.ConsultantStaffId,
                    ConsultantName = NameOf(staffNames, line.ConsultantStaffId),
                    SecondConsultantStaffId = line.SecondConsultantStaffId,
                    SecondConsultantName = NameOf(staffNames, line.SecondConsultantStaffId)
                })
                .ToList(),
            DentistName = staffNames.TryGetValue(plan.DentistId, out var dentist) ? dentist : null,
            DentistJobTitle = jobTitles.GetValueOrDefault(plan.DentistId),
            ConsultantName = plan.ConsultantStaffId.HasValue
                && staffNames.TryGetValue(plan.ConsultantStaffId.Value, out var consultant)
                    ? consultant
                    : null,
            CreationTime = plan.CreationTime,
            CreatorId = plan.CreatorId,
            LastModificationTime = plan.LastModificationTime,
            LastModifierId = plan.LastModifierId
        }).ToList();

        foreach (var (plan, dto) in plans.Zip(dtos))
        {
            if (scope.OwnLinesOf(plan) is { } ownLines)
            {
                NarrowToLines(dto, plan, ownLines, scope.MoneyLinesOf(plan)!, payments);
            }
        }

        return dtos;
    }

    /// <summary>
    /// A slip the viewer sees only through lines assigned to them (BA bug 40):
    /// its money becomes <paramref name="moneyLines"/>' alone — those lines, or
    /// none without "Chi phí › Xem" — and every other line's is withheld, so
    /// the real figures never leave the server.
    /// </summary>
    private void NarrowToLines(
        TreatmentPlanSlipDto dto,
        TreatmentPlan plan,
        IReadOnlySet<Guid> ownLines,
        IReadOnlySet<Guid> moneyLines,
        IReadOnlyCollection<PatientPayment> payments)
    {
        var money = plan.MoneyOfLines(moneyLines);

        dto.SeenThroughLines = true;
        dto.MoneyHidden = moneyLines.Count == 0;
        if (dto.DiscountType == DiscountType.Money)
        {
            dto.DiscountValue = money.PlanOwnDiscount;
        }

        dto.VoucherDiscountAmount = dto.VoucherDiscountAmount is null ? null : money.PlanVoucher;
        dto.ServicesGrossTotal = money.GrossTotal;
        dto.ServicesTotal = money.ServicesTotal;
        dto.ServicesDiscountAmount = money.ServicesDiscount;
        dto.PlanDiscountAmount = money.PlanDiscount;
        dto.ServiceVoucherAmount = money.ServiceVoucher;
        dto.TotalDiscountAmount = money.TotalDiscount;
        dto.TotalAmount = money.Total;
        dto.TaxAmount = money.Tax;
        dto.PayableAmount = money.Payable;
        dto.Payment = MapPayment(_money.ForLines(plan, moneyLines, payments));
        // A voucher's amount is the whole slip's.
        dto.AppliedVouchers = [];

        foreach (var line in dto.Services)
        {
            line.AssignedToViewer = ownLines.Contains(line.Id);
            if (!moneyLines.Contains(line.Id))
            {
                HideMoney(line);
            }
        }
    }

    private static void HideMoney(TreatmentServiceDto line)
    {
        line.MoneyHidden = true;
        line.OriginalPrice = 0m;
        line.Price = 0m;
        line.DiscountValue = 0m;
        line.GrossAmount = 0m;
        line.DiscountAmount = 0m;
        line.EffectiveAmount = 0m;
        line.ServiceDiscountAmount = 0m;
        line.ServiceVoucherAmount = 0m;
        line.PlanDiscountShare = 0m;
        line.PlanVoucherShare = 0m;
        line.ChargedAmount = 0m;
        line.TaxAmount = 0m;
        line.PayableAmount = 0m;
        line.PaidAmount = 0m;
        line.RefundedAmount = 0m;
        line.OutstandingAmount = 0m;
        line.ReliefAmount = 0m;
        line.PreTaxOutstandingAmount = 0m;
    }

    private static string? NameOf(IReadOnlyDictionary<Guid, string> names, Guid? id) =>
        id.HasValue && names.TryGetValue(id.Value, out var name) ? name : null;

    private static CareStatus? AfterCareOn(
        IReadOnlyDictionary<Guid, CareStatus> careByStage,
        IReadOnlyDictionary<Guid, List<Guid>> stagesByService,
        Guid serviceLineId)
    {
        if (!stagesByService.TryGetValue(serviceLineId, out var stageIds))
        {
            return null;
        }

        foreach (var stageId in stageIds)
        {
            if (careByStage.TryGetValue(stageId, out var status))
            {
                return status;
            }
        }

        return null;
    }

    internal static PaymentSummaryDto MapPayment(PaymentSummary summary) => new()
    {
        TotalPrice = summary.TotalPrice,
        TotalPaid = summary.TotalPaid,
        TotalDue = summary.TotalDue,
        Receivable = summary.Receivable,
        PaidUncompleted = summary.PaidUncompleted,
        CompletedValue = summary.CompletedValue,
        TotalRefund = summary.TotalRefund,
        Debt = summary.Debt,
        Discount = summary.Discount,
        OutstandingDebt = summary.OutstandingDebt,
        OutstandingDebtConsumed = summary.OutstandingDebtConsumed,
        Prepaid = summary.Prepaid,
        CarryOverAmount = summary.CarryOverAmount,
        Relief = summary.Relief,
        Promotion = summary.Promotion
    };
}

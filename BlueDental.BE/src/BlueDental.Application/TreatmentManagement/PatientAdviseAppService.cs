using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Billing;
using BlueDental.Catalogs;
using BlueDental.Organizations;
using BlueDental.Staff;
using BlueDental.Permissions;
using BlueDental.TreatmentManagement.Values;
using Microsoft.AspNetCore.Authorization;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Identity;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// Tư vấn dịch vụ cho bệnh nhân — the priced bridge between a diagnosis and a
/// treatment plan.
/// </summary>
[Authorize]
public class PatientAdviseAppService : ApplicationService, IPatientAdviseAppService
{
    private readonly IRepository<PatientAdvise, Guid> _repository;
    private readonly IRepository<PatientDiagnosis, Guid> _diagnosisRepository;
    private readonly IRepository<CatalogEntry, Guid> _catalogRepository;
    private readonly IRepository<TreatmentPlan, Guid> _planRepository;
    private readonly IRepository<PatientPayment, Guid> _paymentRepository;
    private readonly IIdentityUserRepository _userRepository;
    private readonly ICurrentClinicBranchResolver _branchResolver;

    public PatientAdviseAppService(
        IRepository<PatientAdvise, Guid> repository,
        IRepository<PatientDiagnosis, Guid> diagnosisRepository,
        IRepository<CatalogEntry, Guid> catalogRepository,
        IRepository<TreatmentPlan, Guid> planRepository,
        IRepository<PatientPayment, Guid> paymentRepository,
        IIdentityUserRepository userRepository,
        ICurrentClinicBranchResolver branchResolver)
    {
        _repository = repository;
        _diagnosisRepository = diagnosisRepository;
        _catalogRepository = catalogRepository;
        _planRepository = planRepository;
        _paymentRepository = paymentRepository;
        _userRepository = userRepository;
        _branchResolver = branchResolver;
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<PagedResultDto<PatientAdviseDto>> GetListAsync(GetPatientAdviseListInput input)
    {
        var query = await BuildQueryAsync(input);

        var totalCount = query.Count();
        var items = query
            .OrderBy(x => x.SortOrder)
            .ThenByDescending(x => x.CreationTime)
            .Skip(input.SkipCount)
            .Take(input.MaxResultCount)
            .ToList();

        var dtos = items.Select(MapToDto).ToList();
        await FillNamesAsync(dtos);
        await FillPaymentReliefAsync(dtos);

        return new PagedResultDto<PatientAdviseDto>(totalCount, dtos);
    }

    /// <summary>
    /// "Ưu đãi khi thanh toán" under TỔNG KẾ HOẠCH (P2910): what the paid
    /// receipts let off each slip line raised from these advices, VAT included,
    /// as the slip's own rollup takes it off the debt. The payment repository's
    /// filter keeps only "Đã thanh toán" receipts, so a waiting one adds nothing.
    /// </summary>
    private async Task FillPaymentReliefAsync(IReadOnlyList<PatientAdviseDto> dtos)
    {
        var adviseIds = dtos.Select(d => d.Id).ToList();
        if (adviseIds.Count == 0)
        {
            return;
        }

        var planQuery = await _planRepository.WithDetailsAsync(x => x.Services, x => x.AppliedVouchers);
        var plans = await AsyncExecuter.ToListAsync(planQuery.Where(p =>
            p.Services.Any(s => s.SourceAdviseId.HasValue && adviseIds.Contains(s.SourceAdviseId.Value))));
        if (plans.Count == 0)
        {
            return;
        }

        var planIds = plans.Select(p => p.Id).ToList();
        var paymentQuery = await _paymentRepository.WithDetailsAsync(x => x.Lines);
        var payments = await AsyncExecuter.ToListAsync(
            paymentQuery.Where(PatientPayment.PaysAnyPlan(planIds)));

        var reliefByAdvise = new Dictionary<Guid, decimal>();
        foreach (var plan in plans)
        {
            var settled = LineSettlement.Of(plan, payments);
            // A converted-away line still names its consulting line, which now
            // reads as the line that replaced it (R-1399): counting both would
            // let the same money off twice.
            foreach (var line in plan.Services.Where(s =>
                         s.SourceAdviseId.HasValue && s.Status != TreatmentServiceStatus.Replaced))
            {
                var relief = settled.GetValueOrDefault(line.Id, LineSettlement.None).Relief;
                var adviseId = line.SourceAdviseId!.Value;
                reliefByAdvise[adviseId] =
                    reliefByAdvise.GetValueOrDefault(adviseId) + plan.ReliefOffPayableOf(line, relief);
            }
        }

        foreach (var dto in dtos)
        {
            dto.PaymentReliefAmount = reliefByAdvise.GetValueOrDefault(dto.Id);
        }
    }

    /// <summary>
    /// An advise row stores ids; the reference's table shows names in four of
    /// its columns — Dịch vụ, Chẩn đoán, Nhân sự tư vấn 1 and 2. Resolved in one
    /// read per kind rather than one per row.
    ///
    /// Services and diagnoses are both <see cref="CatalogEntry"/> rows, so the
    /// two ids are looked up together.
    /// </summary>
    private async Task FillNamesAsync(IReadOnlyList<PatientAdviseDto> dtos)
    {
        if (dtos.Count == 0)
        {
            return;
        }

        // The diagnosis carries its own pair of doctors, and they are not the
        // ones who advised: the reference prints the advisor under "Nhân sự tư
        // vấn" and the diagnosing doctors under "BE:Role:DiagnosingDentist".
        var diagnosisIds = dtos
            .Where(d => d.PatientDiagnosisId.HasValue)
            .Select(d => d.PatientDiagnosisId!.Value)
            .Distinct()
            .ToList();

        var diagnoses = diagnosisIds.Count == 0
            ? new List<PatientDiagnosis>()
            : await _diagnosisRepository.GetListAsync(x => diagnosisIds.Contains(x.Id));
        var diagnosisById = diagnoses.ToDictionary(x => x.Id);

        var staffIds = dtos
            .SelectMany(d => new[] { (Guid?)d.StaffId, d.SecondStaffId })
            .Concat(diagnoses.SelectMany(d => new[] { (Guid?)d.StaffId, d.SecondStaffId }))
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();

        var users = await _userRepository.GetListByIdsAsync(staffIds);
        var staff = users.ToDictionary(u => u.Id, u => u.Name ?? u.UserName);
        var jobTitles = StaffJobTitles.Of(users);

        var catalogIds = dtos
            .SelectMany(d => d.DiagnosisId.HasValue
                ? new[] { d.ServiceId, d.DiagnosisId.Value }
                : new[] { d.ServiceId })
            .Distinct()
            .ToList();

        // A service or diagnosis deleted in Danh mục since still names the advice.
        Dictionary<Guid, CatalogEntry> catalogs;
        using (DataFilter.Disable<ISoftDelete>())
        {
            var catalogQuery = await _catalogRepository.GetQueryableAsync();
            catalogs = (await AsyncExecuter.ToListAsync(
                    catalogQuery.Where(c => catalogIds.Contains(c.Id))))
                .ToDictionary(c => c.Id);
        }

        foreach (var dto in dtos)
        {
            dto.StaffName = staff.GetValueOrDefault(dto.StaffId);
            dto.SecondStaffName = dto.SecondStaffId.HasValue
                ? staff.GetValueOrDefault(dto.SecondStaffId.Value)
                : null;
            dto.StaffJobTitle = jobTitles.GetValueOrDefault(dto.StaffId);
            dto.SecondStaffJobTitle = StaffJobTitles.Lookup(jobTitles, dto.SecondStaffId);
            // Name, ĐVT and code as consulted (R-1385); the catalog only for a
            // line with no snapshot. The group stays the catalog's: it filters.
            var service = catalogs.GetValueOrDefault(dto.ServiceId);
            if (dto.ServiceName is null && service is not null)
            {
                dto.ServiceName = service.Name;
                dto.ServiceUnit = service.Unit;
                dto.ServiceCode = service.Code;
            }
            dto.ServiceGroupId = service?.TaxonomyId;
            dto.DiagnosisName = dto.DiagnosisId.HasValue
                ? catalogs.GetValueOrDefault(dto.DiagnosisId.Value)?.Name
                : null;

            var diagnosis = dto.PatientDiagnosisId.HasValue
                ? diagnosisById.GetValueOrDefault(dto.PatientDiagnosisId.Value)
                : null;
            dto.DiagnosisStaffId = diagnosis?.StaffId;
            dto.DiagnosisSecondStaffId = diagnosis?.SecondStaffId;
            dto.DiagnosisStaffName = diagnosis is null ? null : staff.GetValueOrDefault(diagnosis.StaffId);
            dto.DiagnosisSecondStaffName = diagnosis?.SecondStaffId is null
                ? null
                : staff.GetValueOrDefault(diagnosis.SecondStaffId.Value);
        }
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<PatientAdviseSummaryDto> GetSummaryAsync(GetPatientAdviseListInput input)
    {
        var query = await BuildQueryAsync(input);
        var items = query.ToList();

        return new PatientAdviseSummaryDto
        {
            TotalCount = items.Count,
            AcceptedCount = items.Count(x => x.Status == PatientAdviseStatus.Accepted),
            ConvertedCount = items.Count(x => x.Status == PatientAdviseStatus.Converted),
            TotalGrossAmount = items.Sum(x => x.GrossAmount),
            TotalDiscountAmount = items.Sum(x => x.DiscountAmount),
            TotalEffectiveAmount = items.Sum(x => x.EffectiveAmount)
        };
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Read)]
    public async Task<PatientAdviseDto> GetAsync(Guid id)
    {
        return MapToDto(await GetInBranchAsync(id));
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Create)]
    public async Task<PatientAdviseDto> CreateAsync(CreatePatientAdviseDto input)
    {
        var clinicBranchId = _branchResolver.GetRequiredClinicBranchId();

        // A service Danh mục has deleted is not offered again (BA 2026-12-11) —
        // the soft-delete filter is on here, so a deleted one is not found.
        var service = await _catalogRepository.FindAsync(input.ServiceId, includeDetails: false)
            ?? throw new BusinessException(
                BlueDentalDomainErrorCodes.Catalogs.CatalogEntryNotFound,
                "That service is not in the catalog.");

        // A line raised from a diagnosis row names it and it has to hold up; a
        // line raised straight off a service names none at all.
        if (input.PatientDiagnosisId.HasValue)
        {
            var diagnosis = await _diagnosisRepository.FindAsync(input.PatientDiagnosisId.Value)
                ?? throw new BusinessException(
                    BlueDentalDomainErrorCodes.TreatmentManagement.PatientDiagnosisNotFound,
                    $"Patient diagnosis {input.PatientDiagnosisId} was not found.");

            if (diagnosis.PatientId != input.PatientId)
            {
                throw new BusinessException(
                    BlueDentalDomainErrorCodes.TreatmentManagement.PatientDiagnosisNotFound,
                    "The diagnosis does not belong to the given patient.");
            }
        }

        var code = await GenerateCodeAsync(clinicBranchId);

        var advise = PatientAdvise.Offer(
            GuidGenerator.Create(),
            input.PatientId,
            clinicBranchId,
            input.PatientDiagnosisId,
            input.DiagnosisId,
            input.ServiceId,
            input.StaffId,
            code,
            input.OriginalPrice,
            input.Price,
            input.Quantity,
            PatientDiagnosisAppService.ToToothSelections(input.Teeth),
            input.DiscountType,
            input.DiscountValue,
            input.SortOrder,
            input.Note,
            input.SecondStaffId,
            input.AdviseGroupId);
        // The line keeps the service's name, ĐVT and code as Danh mục has them now (R-1385).
        if (ServiceSnapshot.Of(service) is { } offeredAs)
        {
            advise.StampService(offeredAs);
        }

        await EnsureDiscountLimitAsync(advise, previous: null);

        await _repository.InsertAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<PatientAdviseDto> UpdateAsync(Guid id, UpdatePatientAdviseDto input)
    {
        var advise = await GetInBranchAsync(id);
        var before = await DiscountOfAsync(advise);

        advise.ChangePricing(input.Price, input.Quantity);
        advise.ApplyDiscount(input.DiscountType, input.DiscountValue);
        await EnsureDiscountLimitAsync(advise, before);
        advise.MoveToGroup(input.AdviseGroupId);
        advise.Reorder(input.SortOrder);

        await _repository.UpdateAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    // Accepting only ever happens on the way into a new slip ("Tạo kế hoạch
    // mới", "Thêm vào kế hoạch"), both of which are Thêm — not Sửa.
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Create)]
    public async Task<PatientAdviseDto> AcceptAsync(Guid id)
    {
        var advise = await GetInBranchAsync(id);
        advise.Accept();
        await _repository.UpdateAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<PatientAdviseDto> RejectAsync(Guid id)
    {
        var advise = await GetInBranchAsync(id);
        advise.Reject();
        await _repository.UpdateAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<PatientAdviseDto> CancelAsync(Guid id)
    {
        var advise = await GetInBranchAsync(id);
        advise.Cancel();
        await _repository.UpdateAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task<PatientAdviseDto> ApplyVoucherAsync(Guid id, decimal voucherDiscountAmount)
    {
        var advise = await GetInBranchAsync(id);
        var before = await DiscountOfAsync(advise);
        advise.ApplyVoucher(voucherDiscountAmount);
        await EnsureDiscountLimitAsync(advise, before);
        await _repository.UpdateAsync(advise, autoSave: true);
        return MapToDto(advise);
    }

    /// <summary>
    /// "Quy định giảm giá" (Cụm 11 mục 12): what the line takes off the price it
    /// would otherwise sell at — a lowered unit price and a %/VNĐ discount alike.
    /// </summary>
    private async Task<DiscountLimit.Measure> DiscountOfAsync(PatientAdvise advise)
    {
        var guard = LazyServiceProvider.LazyGetRequiredService<DiscountLimitGuard>();
        var list = await guard.ReferencePriceAsync(advise.ServiceId, advise.OriginalPrice) * advise.Quantity;
        return new DiscountLimit.Measure(list, Math.Max(list - advise.EffectiveAmount, 0m));
    }

    private async Task EnsureDiscountLimitAsync(PatientAdvise advise, DiscountLimit.Measure? previous)
    {
        var now = await DiscountOfAsync(advise);
        await LazyServiceProvider.LazyGetRequiredService<DiscountLimitGuard>()
            .EnsureAsync(now.ListAmount, now.Discount, previous ?? DiscountLimit.Measure.None);
    }

    /// <summary>
    /// Moves one advise row to a position and renumbers the patient's rows
    /// 1..N around it, so the stored order never has gaps or ties — the list
    /// reads <c>OrderBy(SortOrder)</c>, and ties there fall back to creation
    /// time, which makes a dragged order look like it half-applied.
    ///
    /// The position is clamped rather than rejected: a client that dragged onto
    /// a row deleted in the meantime still lands somewhere sensible.
    ///
    /// Scoped to the caller's branch the same way the list is, so a row of
    /// another branch cannot be reordered through a guessed id.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Update)]
    public async Task ReorderAsync(ReorderPatientAdviseDto input)
    {
        var clinicBranchId = _branchResolver.GetRequiredClinicBranchId();
        var moved = await _repository.FindAsync(input.Id);

        // Answered the same way whether the row is missing or belongs to another
        // branch, so a guessed id cannot tell the two apart.
        if (moved is null || moved.ClinicBranchId != clinicBranchId)
            throw new BusinessException(
                BlueDentalDomainErrorCodes.TreatmentManagement.PatientAdviseNotFound,
                "Advise not found.");

        var sequence = (await _repository.GetListAsync(x =>
                x.PatientId == moved.PatientId && x.ClinicBranchId == clinicBranchId))
            .OrderBy(x => x.SortOrder)
            .ThenByDescending(x => x.CreationTime)
            .ToList();

        sequence.RemoveAll(x => x.Id == moved.Id);
        var target = Math.Clamp(input.SortOrder, 1, sequence.Count + 1);
        sequence.Insert(target - 1, moved);

        var changed = new List<PatientAdvise>();
        for (var index = 0; index < sequence.Count; index++)
        {
            var position = index + 1;
            if (sequence[index].SortOrder == position)
                continue;

            changed.Add(sequence[index].Reorder(position));
        }

        if (changed.Count > 0)
            await _repository.UpdateManyAsync(changed, autoSave: true);
    }

    [Authorize(BlueDentalAbilityPermissions.TreatmentConsultation.Delete)]
    public async Task DeleteAsync(Guid id)
    {
        var advise = await GetInBranchAsync(id);
        advise.EnsureDeletable();
        await _repository.DeleteAsync(advise, autoSave: true);
    }

    /// <summary>
    /// Reads one consulting line, refusing ids that belong to another branch — GetAsync
    /// alone would happily return, edit or delete somebody else's.
    /// </summary>
    private async Task<PatientAdvise> GetInBranchAsync(Guid id)
    {
        var clinicBranchId = _branchResolver.GetRequiredClinicBranchId();
        var entity = await _repository.GetAsync(id);
        if (entity.ClinicBranchId != clinicBranchId)
        {
            throw new Volo.Abp.Domain.Entities.EntityNotFoundException(typeof(PatientAdvise), id);
        }

        return entity;
    }

    private async Task<IQueryable<PatientAdvise>> BuildQueryAsync(GetPatientAdviseListInput input)
    {
        var clinicBranchId = _branchResolver.GetRequiredClinicBranchId();
        var query = await _repository.GetQueryableAsync();

        query = query.Where(x => x.ClinicBranchId == clinicBranchId);
        if (input.PatientId.HasValue)
            query = query.Where(x => x.PatientId == input.PatientId.Value);
        if (input.PatientDiagnosisId.HasValue)
            query = query.Where(x => x.PatientDiagnosisId == input.PatientDiagnosisId.Value);
        if (input.AdviseGroupId.HasValue)
            query = query.Where(x => x.AdviseGroupId == input.AdviseGroupId.Value);
        if (input.TreatmentPlanId.HasValue)
            query = query.Where(x => x.TreatmentPlanId == input.TreatmentPlanId.Value);
        if (input.Status.HasValue)
            query = query.Where(x => x.Status == input.Status.Value);

        return query;
    }

    /// <summary>Sequential per-branch, per-year code — e.g. <c>TV26-0012</c>.</summary>
    private async Task<string> GenerateCodeAsync(Guid clinicBranchId)
    {
        var year = Clock.Now.Year;
        var query = await _repository.GetQueryableAsync();
        var sequence = query.Count(x => x.ClinicBranchId == clinicBranchId && x.CreationTime.Year == year) + 1;
        return $"TV{year % 100:D2}-{sequence:D4}";
    }

    private static PatientAdviseDto MapToDto(PatientAdvise entity) => new()
    {
        Id = entity.Id,
        PatientId = entity.PatientId,
        ClinicBranchId = entity.ClinicBranchId,
        ServiceId = entity.ServiceId,
        ServiceName = entity.ServiceName,
        ServiceUnit = entity.ServiceUnit,
        ServiceCode = entity.ServiceCode,
        DiagnosisId = entity.DiagnosisId,
        PatientDiagnosisId = entity.PatientDiagnosisId,
        TreatmentPlanId = entity.TreatmentPlanId,
        AdviseGroupId = entity.AdviseGroupId,
        StaffId = entity.StaffId,
        SecondStaffId = entity.SecondStaffId,
        Code = entity.Code,
        Note = entity.Note,
        OriginalPrice = entity.OriginalPrice,
        Price = entity.Price,
        Quantity = entity.Quantity,
        DiscountType = entity.DiscountType,
        DiscountValue = entity.DiscountValue,
        VoucherDiscountAmount = entity.VoucherDiscountAmount,
        Status = entity.Status,
        SortOrder = entity.SortOrder,
        Teeth = PatientDiagnosisAppService.ToToothDtos(entity.Teeth),
        ImageIds = entity.ImageIds.ToList(),
        GrossAmount = entity.GrossAmount,
        DiscountAmount = entity.DiscountAmount,
        EffectiveAmount = entity.EffectiveAmount,
        CreationTime = entity.CreationTime,
        CreatorId = entity.CreatorId,
        LastModificationTime = entity.LastModificationTime,
        LastModifierId = entity.LastModifierId
    };

    internal static PatientAdviseDto ToDto(PatientAdvise entity) => MapToDto(entity);

    internal static List<PatientAdviseDto> ToDtos(IEnumerable<PatientAdvise> entities) =>
        entities.Select(MapToDto).ToList();
}

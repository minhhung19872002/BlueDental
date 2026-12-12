using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Appointments;
using BlueDental.Billing;
using BlueDental.Catalogs;
using BlueDental.Exporting;
using BlueDental.Organizations;
using BlueDental.PatientManagement.Values;
using BlueDental.Permissions;
using BlueDental.Staff;
using BlueDental.TreatmentManagement;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Logging;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.BlobStoring;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Identity;

namespace BlueDental.PatientManagement;

[Authorize]
public class PatientAppService : BlueDentalAppService, IPatientAppService
{
    /// <summary>What "BE:Common:ExportFile" pulls — the reference exports the whole filtered list.</summary>
    private const int ExportRowCap = 5000;

    private readonly IRepository<Patient, Guid> _repository;
    private readonly IRepository<PatientTag, Guid> _tagRepository;
    private readonly IRepository<CatalogEntry, Guid> _catalogRepository;
    private readonly IRepository<TreatmentPlan, Guid> _planRepository;
    private readonly IRepository<PatientPayment, Guid> _paymentRepository;
    private readonly IRepository<Appointment, Guid> _appointmentRepository;
    private readonly IRepository<ClinicBranch, Guid> _branchRepository;
    private readonly IIdentityUserRepository _userRepository;
    private readonly PatientListRollupCalculator _rollup;
    private readonly ICurrentClinicBranchResolver _branchResolver;
    private readonly IBlobContainer _blobContainer;

    public PatientAppService(
        IRepository<Patient, Guid> repository,
        IRepository<PatientTag, Guid> tagRepository,
        IRepository<CatalogEntry, Guid> catalogRepository,
        IRepository<TreatmentPlan, Guid> planRepository,
        IRepository<PatientPayment, Guid> paymentRepository,
        IRepository<Appointment, Guid> appointmentRepository,
        IRepository<ClinicBranch, Guid> branchRepository,
        IIdentityUserRepository userRepository,
        PatientListRollupCalculator rollup,
        ICurrentClinicBranchResolver branchResolver,
        IBlobContainer blobContainer)
    {
        _blobContainer = blobContainer;
        _repository = repository;
        _tagRepository = tagRepository;
        _catalogRepository = catalogRepository;
        _planRepository = planRepository;
        _paymentRepository = paymentRepository;
        _appointmentRepository = appointmentRepository;
        _branchRepository = branchRepository;
        _userRepository = userRepository;
        _rollup = rollup;
        _branchResolver = branchResolver;
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PagedResultDto<PatientListItemDto>> GetListAsync(GetPatientListInput input)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();
        var page = await ReadPageAsync(input, branchId, input.SkipCount, input.MaxResultCount);
        await HideMoneyIfRequiredAsync(page.Items);
        return new PagedResultDto<PatientListItemDto>(page.TotalCount, page.Items);
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PatientDto> GetAsync(Guid id)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);
        return MapToDto(patient);
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PatientCodeEstimateDto> GetCodeEstimateAsync()
    {
        var year = Clock.Now.Year;
        var sequence = await NextFreeSequenceAsync(year);

        return new PatientCodeEstimateDto
        {
            Prefix = PatientCodeNumbering.Prefix(year),
            Sequence = PatientCodeNumbering.FormatSequence(sequence),
            Code = PatientCodeNumbering.Format(year, sequence)
        };
    }

    /// <summary>
    /// The dialog asks when "Mã khách hàng" loses focus, so a taken code is
    /// flagged before the rest of the form is filled. The same rule the save
    /// applies: one code across every branch, deleted records included.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PatientCodeAvailabilityDto> CheckCodeAsync(string? code, Guid? excludeId = null)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            return new PatientCodeAvailabilityDto { Exists = false };
        }

        return new PatientCodeAvailabilityDto
        {
            Exists = await IsCodeTakenAsync(PatientCodeNumbering.Normalize(code), excludeId)
        };
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PhoneAvailabilityDto> CheckPhoneAsync(string phone, Guid? excludeId = null)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();

        if (string.IsNullOrWhiteSpace(phone))
        {
            return new PhoneAvailabilityDto { Exists = false };
        }

        var trimmed = PatientPhoneFormat.Normalize(phone)!;

        // Every holder, not the first one found (bug list item 29: a number
        // shared by DH260039 and DH260040 named only one of them). The record
        // being edited still counts when telling who the Chủ số is.
        var everyone = await SharedPhone.HoldersAsync(branchId, trimmed, excludeId: null);
        var holders = everyone.Where(p => !excludeId.HasValue || p.Id != excludeId.Value).ToList();

        // A masked account (Cụm 11 mục 9) learns only that the number is
        // taken, not whose it is: naming the holder would turn this check
        // into a way to look up whose number a guess is.
        if (await LazyServiceProvider.LazyGetRequiredService<PatientPhoneMasker>().ShouldMaskAsync())
        {
            return new PhoneAvailabilityDto { Exists = holders.Count > 0 };
        }

        var labels = await SharedPhone.LabelsAsync(everyone);
        var lastVisits = (await BuildRowsAsync(holders, branchId)).ToDictionary(row => row.Id, row => row.LastVisitAt);
        var today = ClinicToday;

        return new PhoneAvailabilityDto
        {
            Exists = holders.Count > 0,
            Owners = holders
                .Select(p => new PhoneOwnerDto
                {
                    Id = p.Id,
                    PatientCode = p.PatientCode,
                    PatientName = p.FullName,
                    Gender = p.Gender,
                    DateOfBirth = p.DateOfBirth,
                    LastVisitAt = lastVisits.GetValueOrDefault(p.Id),
                    IsPhoneOwner = p.Id == everyone[0].Id,
                    IsAdult = PatientSharedPhoneRule.IsAdult(p.DateOfBirth, today),
                    RelationType = labels.GetValueOrDefault(p.Id)?.Type,
                    RelatedToName = labels.GetValueOrDefault(p.Id)?.RelatedToName
                })
                .ToList(),
            Guardians = await SharedPhone.GuardiansOnPhoneAsync(branchId, trimmed)
        };
    }

    /// <summary>
    /// The Hồ sơ tab's "Người dùng chung SĐT" (P2710_02) and the hồ sơ codes
    /// of guardians who have one. Money follows "Chi phí › Xem" (BA P2010).
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<PatientLinkedPeopleDto> GetLinkedPeopleAsync(Guid id)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);

        var holders = await SharedPhone.HoldersAsync(patient.BranchId, patient.Contact.PhoneNumber, excludeId: null);
        var group = holders.Count > 1 ? holders : [];
        var linkedIds = patient.Guardians.Select(g => g.LinkedPatientId).OfType<Guid>().ToHashSet();
        var linked = linkedIds.Count == 0
            ? []
            : await _repository.GetListAsync(p => p.BranchId == patient.BranchId && linkedIds.Contains(p.Id));

        var rows = (await BuildRowsAsync(group.Concat(linked).DistinctBy(p => p.Id).ToList(), patient.BranchId))
            .ToDictionary(row => row.Id);
        await HideMoneyIfRequiredAsync(rows.Values);
        var labels = await SharedPhone.LabelsAsync(group);
        var masked = await LazyServiceProvider.LazyGetRequiredService<PatientPhoneMasker>().ShouldMaskAsync();

        return new PatientLinkedPeopleDto
        {
            SharedPhone = group
                .Where(p => p.Id != patient.Id)
                .Select(p => new PhoneGroupMemberDto
                {
                    Id = p.Id,
                    PatientCode = p.PatientCode,
                    FullName = p.FullName,
                    Gender = p.Gender,
                    DateOfBirth = p.DateOfBirth,
                    LastVisitAt = rows[p.Id].LastVisitAt,
                    TotalDebt = rows[p.Id].TotalDebt,
                    IsPhoneOwner = p.Id == group[0].Id,
                    RelationType = labels.GetValueOrDefault(p.Id)?.Type,
                    RelatedToName = labels.GetValueOrDefault(p.Id)?.RelatedToName
                })
                .ToList(),
            GroupDebt = group.Sum(p => rows[p.Id].TotalDebt),
            MoneyHidden = !await LazyServiceProvider.LazyGetRequiredService<TreatmentCostAccess>().SeesCostsAsync(),
            CanAddSharedPhone = !masked && !string.IsNullOrWhiteSpace(patient.Contact.PhoneNumber),
            Guardians = patient.Guardians
                .Where(g => g.LinkedPatientId is { } linkedId && rows.ContainsKey(linkedId))
                .Select(g => new LinkedGuardianDto
                {
                    GuardianId = g.Id,
                    PatientId = g.LinkedPatientId!.Value,
                    PatientCode = rows[g.LinkedPatientId!.Value].PatientCode,
                    LastVisitAt = rows[g.LinkedPatientId!.Value].LastVisitAt
                })
                .ToList()
        };
    }

    private PatientSharedPhoneRule SharedPhone => LazyServiceProvider.LazyGetRequiredService<PatientSharedPhoneRule>();

    /// <summary>
    /// "Quét CCCD". Branch-scoped like the uniqueness rule it mirrors: a number
    /// held at another branch is a new record here, not a match.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<NationalIdLookupDto> FindByNationalIdAsync(string nationalId)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();

        if (string.IsNullOrWhiteSpace(nationalId))
        {
            return new NationalIdLookupDto { Exists = false };
        }

        var trimmed = nationalId.Trim();
        var query = await _repository.GetQueryableAsync();

        var exists = await AsyncExecuter.AnyAsync(query
            .Where(p => p.BranchId == branchId && p.NationalId == trimmed));

        return new NationalIdLookupDto { Exists = exists };
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Create)]
    public async Task<PatientDto> RegisterAsync(RegisterPatientDto input)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();
        // "Tạo hồ sơ" on a Lịch tạm card pre-fills the walk-in's phone, masked
        // for an account with "Ẩn số điện thoại" (Cụm 11 mục 9): the card the
        // dialog came from knows the real number.
        var sourcePhone = await SourceAppointmentPhoneAsync(input.SourceAppointmentId, branchId);
        var phone = PatientPhoneFormat.Prepare(PatientPhoneMask.Resolve(input.PhoneNumber, sourcePhone), sourcePhone);
        var contact = new ContactInfo(phone, input.Email, input.Address);

        var patient = Patient.Register(
            GuidGenerator.Create(),
            await ResolveCodeAsync(input.PatientCode),
            input.FirstName,
            input.LastName,
            input.DateOfBirth,
            input.Gender,
            contact,
            branchId,
            input.NationalId);

        await EnsureNationalIdIsFreeAsync(branchId, patient.NationalId, excludeId: null);
        var sharedPhoneLink = await SharedPhone.CheckAsync(
            branchId, null, patient.Contact.PhoneNumber, patient.FullName, input.SharedPhoneLink, ClinicToday);
        patient.SetOldAddress(input.OldAddress);

        await ApplyProfileAsync(
            patient,
            branchId,
            input.SourceTaxonomyId,
            input.SourceEntryId,
            input.OccupationEntryId,
            input.OccupationOther,
            input.InsuranceNumber,
            input.ProvinceCode,
            input.WardCode,
            input.ExaminationReason,
            input.Note,
            input.TagIds,
            input.DiseaseHistoryEntryIds);

        await ApplyGuardiansAsync(patient, branchId, input.Guardians, input.GuardiansConsented);

        await _repository.InsertAsync(patient, autoSave: true);

        if (input.SourceGuardianId is { } sourceGuardianId)
        {
            await SharedPhone.LinkGuardianAsync(branchId, sourceGuardianId, patient);
        }

        if (sharedPhoneLink is not null)
        {
            await SharedPhone.LinkAsync(branchId, patient, sharedPhoneLink);
        }

        return MapToDto(patient);
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task<PatientDto> UpdateAsync(Guid id, UpdatePatientDto input)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);
        var phoneBefore = PatientPhoneFormat.Normalize(patient.Contact.PhoneNumber);
        var nameBefore = patient.FullName;

        patient.UpdateDemographics(input.FirstName, input.LastName, input.DateOfBirth, input.Gender);
        // A masked phone sent back unchanged (Cụm 11 mục 9) keeps the real one.
        var phone = PatientPhoneFormat.Prepare(
            PatientPhoneMask.Resolve(input.PhoneNumber, patient.Contact.PhoneNumber),
            patient.Contact.PhoneNumber);
        patient.UpdateContact(new ContactInfo(phone, input.Email, input.Address));
        patient.SetNationalId(input.NationalId);
        await EnsureNationalIdIsFreeAsync(patient.BranchId, patient.NationalId, patient.Id);

        // A number the record already had is not asked about again (P2710_02);
        // moving to one another hồ sơ holds is handled like creating a record.
        SharedPhoneLink? sharedPhoneLink = null;
        if (PatientPhoneFormat.Normalize(patient.Contact.PhoneNumber) != phoneBefore)
        {
            sharedPhoneLink = await SharedPhone.CheckAsync(
                patient.BranchId, patient.Id, patient.Contact.PhoneNumber, patient.FullName, input.SharedPhoneLink, ClinicToday);
        }
        else if (patient.FullName != nameBefore)
        {
            await SharedPhone.EnsureNameIsFreeAsync(patient.BranchId, patient.Id, patient.Contact.PhoneNumber, patient.FullName);
        }

        patient.SetOldAddress(input.OldAddress);

        // Compared as stored, so an old "DH26200" sent back untouched is not a new code.
        var code = string.IsNullOrWhiteSpace(input.PatientCode) ? null : PatientCodeNumbering.Normalize(input.PatientCode);
        if (code != null && code != PatientCodeNumbering.Normalize(patient.PatientCode))
        {
            patient.SetPatientCode(await EnsureCodeIsFreeAsync(code, patient.Id));
        }

        await ApplyProfileAsync(
            patient,
            patient.BranchId,
            input.SourceTaxonomyId,
            input.SourceEntryId,
            input.OccupationEntryId,
            input.OccupationOther,
            input.InsuranceNumber,
            input.ProvinceCode,
            input.WardCode,
            input.ExaminationReason,
            input.Note,
            input.TagIds,
            input.DiseaseHistoryEntryIds);

        var documentsBefore = GuardianDocuments(patient);
        await ApplyGuardiansAsync(patient, patient.BranchId, input.Guardians, input.GuardiansConsented);

        await _repository.UpdateAsync(patient, autoSave: true);

        if (sharedPhoneLink is not null)
        {
            await SharedPhone.LinkAsync(patient.BranchId, patient, sharedPhoneLink);
        }

        await DeleteDroppedDocumentsAsync(documentsBefore, GuardianDocuments(patient));
        return MapToDto(patient);
    }

    /// <summary>
    /// The + beside "BE:Field:ReasonForVisit". Appends a dated line and leaves the ones
    /// already on the record alone — the reference never rewrites them from here.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task<PatientDto> AddExaminationReasonAsync(Guid id, AddExaminationReasonDto input)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);

        patient.AddExaminationReason(GuidGenerator.Create(), input.Content, input.Note, Clock.Now);

        await _repository.UpdateAsync(patient, autoSave: true);
        return MapToDto(patient);
    }

    /// <summary>
    /// "Người giám hộ" on the record's Hồ sơ tab (BA 2026-10-07): add, edit and
    /// delete write the group straight away. Same rules as the hồ sơ save — an
    /// under-16 record is refused once its last guardian goes.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task<PatientDto> UpdateGuardiansAsync(Guid id, UpdatePatientGuardiansDto input)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);

        var documentsBefore = GuardianDocuments(patient);
        await ApplyGuardiansAsync(patient, patient.BranchId, input.Guardians, input.GuardiansConsented);

        await _repository.UpdateAsync(patient, autoSave: true);
        await DeleteDroppedDocumentsAsync(documentsBefore, GuardianDocuments(patient));
        return MapToDto(patient);
    }

    /// <summary>
    /// Thẻ hồ sơ, ticked from the record's picker or a Tiếp nhận card. Its own
    /// endpoint: the card holds none of the hồ sơ a full update would resend.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task<PatientDto> SetTagsAsync(Guid id, SetPatientTagsDto input)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);

        patient.SetTags(await OwnBranchTagsAsync(patient.BranchId, input.TagIds));

        await _repository.UpdateAsync(patient, autoSave: true);
        return MapToDto(patient);
    }

    /// <summary>
    /// Bác sĩ chỉ định (F-99), picked on the record's card. Only a default for
    /// the next Tạo lịch hẹn — the editor may still book someone else, so no
    /// booking is checked against it here.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task<PatientDto> SetDesignatedDentistAsync(Guid id, SetPatientDesignatedDentistDto input)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);

        var dentistId = input.DentistId == Guid.Empty ? null : input.DentistId;
        if (dentistId is Guid picked && picked != patient.DesignatedDentistId)
        {
            var user = await _userRepository.FindAsync(picked, includeDetails: false);
            if (user is null || !user.IsActive || user.ExtraProperties.GetOrDefault("IsDentist") is not true)
                throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.DesignatedDentistInvalid);
        }

        patient.SetDesignatedDentist(dentistId);

        await _repository.UpdateAsync(patient, autoSave: true);
        return MapToDto(patient);
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Update)]
    public async Task DeactivateAsync(Guid id)
    {
        var patient = await _repository.GetAsync(id);
        GuardBranchAccess(patient);
        patient.Deactivate();
        await _repository.UpdateAsync(patient, autoSave: true);
    }

    [Authorize(BlueDentalAbilityPermissions.Patient.Read)]
    public async Task<byte[]> ExportAsync(GetPatientListInput input)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();
        var branchName = (await _branchRepository.FindAsync(branchId))?.Name ?? string.Empty;
        var page = await ReadPageAsync(input, branchId, skipCount: 0, maxResultCount: ExportRowCap);
        // A file leaves the API without the response filter: mask it here (Cụm 11 mục 9).
        await LazyServiceProvider.LazyGetRequiredService<PatientPhoneMasker>().MaskIfRequiredAsync(page);
        await HideMoneyIfRequiredAsync(page.Items);

        // Same twelve columns, in the same order, as the reference's export.
        return ExcelSheet.Build(
            "Benh nhan",
            L["BE:Perm:PatientList"],
            new List<ExcelColumn<PatientListItemDto>>
            {
                new(L["BE:Field:RecordCreated"], row => row.CreationTime, 18),
                new(L["BE:Field:FullName"], row => row.FullName, 24),
                new(L["BE:Field:Phone"], row => row.PhoneNumber, 18),
                new(L["BE:Col:CustomerCode"], row => row.PatientCode, 16),
                new(L["BE:Perm:Branch"], _ => branchName, 28),
                new(L["BE:Col:TreatmentStatus"], row => TreatmentStatusLabel(row.TreatmentStatus), 18),
                new(L["BE:Common:Service"], row => string.Join(", ", row.ServiceNames), 28),
                new(L["BE:Role:Dentist"], row => string.Join(", ", row.StaffNames), 28),
                new(L["BE:Field:Amount"], row => row.MoneyHidden ? MoneyMask : row.TotalAmount, 20),
                new(L["BE:Field:ActualReceived"], row => row.MoneyHidden ? MoneyMask : row.TotalRevenue, 18),
                new(L["BE:Field:OutstandingBalance"], row => row.MoneyHidden ? MoneyMask : row.TotalDebt, 18),
                new(L["BE:CareType:LastVisit"], row => row.LastVisitAt?.DateTime, 20)
            },
            page.Items);
    }

    /// <summary>What a hidden money cell reads, on screen and in the file.</summary>
    private const string MoneyMask = "*********";

    /// <summary>
    /// BA P2010: without "Chi phí › Xem" the list's Số tiền / Thực thu / Công nợ
    /// are masked on every row. The figures are zeroed here, so they never
    /// leave the API — neither in the response nor in the export.
    /// </summary>
    private async Task HideMoneyIfRequiredAsync(IEnumerable<PatientListItemDto> rows)
    {
        if (await LazyServiceProvider.LazyGetRequiredService<TreatmentCostAccess>().SeesCostsAsync())
        {
            return;
        }

        foreach (var row in rows)
        {
            row.TotalAmount = 0m;
            row.TotalRevenue = 0m;
            row.TotalDebt = 0m;
            row.MoneyHidden = true;
        }
    }

    // ── Reading one page ─────────────────────────────────────────────────────

    /// <summary>
    /// Filters, pages, then rolls up.
    ///
    /// The rollup normally covers the requested page only — pulling every slip
    /// in the branch to render twenty rows does not scale. Trạng thái is the one
    /// filter that cannot work that way: it is derived from the slips, so when a
    /// tab other than "BE:Common:All" is chosen every match has to be rolled up before
    /// the page can be cut. That path is bounded by <see cref="ExportRowCap"/>.
    /// </summary>
    private async Task<PagedResultDto<PatientListItemDto>> ReadPageAsync(
        GetPatientListInput input,
        Guid branchId,
        int skipCount,
        int maxResultCount)
    {
        var query = await _repository.GetQueryableAsync();
        query = query.Where(p => p.BranchId == branchId);

        var terms = SearchTerms.From(input.Filter);
        // "Ẩn số điện thoại" (Cụm 11 mục 9): a masked account finds a record
        // by its whole number only, so typing digit after digit cannot spell
        // out the part it is not shown.
        var wholePhone = await LazyServiceProvider.LazyGetRequiredService<PatientPhoneMasker>().ShouldMaskAsync();
        // The name is matched without Vietnamese marks (R-1035): "ha my" finds
        // "Hà My". The whole name covers a term typed from either part.
        foreach (var term in terms)
        {
            query = query.Where(p =>
                DbText.Unaccent((p.LastName + " " + p.FirstName).ToLower()).Contains(DbText.Unaccent(term))
                || p.PatientCode.ToLower().Contains(term)
                || (p.Contact.PhoneNumber != null
                    && (wholePhone ? p.Contact.PhoneNumber == term : p.Contact.PhoneNumber.Contains(term)))
                || (p.NationalId != null && p.NationalId.Contains(term)));
        }

        if (input.Status.HasValue) query = query.Where(p => p.Status == input.Status.Value);
        if (input.TagId.HasValue) query = query.Where(p => p.TagIds.Contains(input.TagId.Value));
        if (input.FromDate.HasValue) query = query.Where(p => p.CreationTime >= input.FromDate.Value.UtcDateTime);
        if (input.ToDate.HasValue) query = query.Where(p => p.CreationTime <= input.ToDate.Value.UtcDateTime);

        // Bác sĩ and Phân loại dịch vụ are facts about the slips, not the record,
        // so they narrow the patient set before paging rather than after.
        var slipScope = await SlipScopedPatientIdsAsync(branchId, input.StaffId, input.ServiceTaxonomyId);
        if (slipScope is not null) query = query.Where(p => slipScope.Contains(p.Id));

        // Newest first: a receptionist looks for the record they just created.
        var ordered = query.OrderByDescending(p => p.CreationTime);

        if (!input.TreatmentStatus.HasValue)
        {
            var totalCount = ordered.Count();
            var pageOfPatients = ordered.Skip(skipCount).Take(maxResultCount).ToList();
            return new PagedResultDto<PatientListItemDto>(
                totalCount,
                await BuildRowsAsync(pageOfPatients, branchId));
        }

        var rows = await BuildRowsAsync(ordered.Take(ExportRowCap).ToList(), branchId);
        var matching = rows.Where(r => Matches(r.TreatmentStatus, input.TreatmentStatus.Value)).ToList();

        return new PagedResultDto<PatientListItemDto>(
            matching.Count,
            matching.Skip(skipCount).Take(maxResultCount).ToList());
    }

    private static bool Matches(PatientTreatmentStatus status, PatientTreatmentFilter filter) => filter switch
    {
        PatientTreatmentFilter.Pending =>
            status is PatientTreatmentStatus.None or PatientTreatmentStatus.Created,
        PatientTreatmentFilter.InTreatment => status == PatientTreatmentStatus.InProgress,
        PatientTreatmentFilter.Completed => status == PatientTreatmentStatus.Done,
        _ => true
    };

    /// <summary>
    /// The patients whose slips match the Bác sĩ / Phân loại dịch vụ pickers, or
    /// null when neither is set and every patient still qualifies.
    /// </summary>
    private async Task<HashSet<Guid>?> SlipScopedPatientIdsAsync(
        Guid branchId,
        Guid? staffId,
        Guid? serviceTaxonomyId)
    {
        if (!staffId.HasValue && !serviceTaxonomyId.HasValue)
        {
            return null;
        }

        var plans = await _planRepository.GetQueryableAsync();
        var scoped = plans.Where(p => p.BranchId == branchId && p.Status != TreatmentPlanStatus.Cancelled);

        if (staffId.HasValue)
        {
            scoped = scoped.Where(p => p.DentistId == staffId.Value);
        }

        if (serviceTaxonomyId.HasValue)
        {
            HashSet<Guid> serviceIds;
            using (DataFilter.Disable<ISoftDelete>())
            {
                var catalog = await _catalogRepository.GetQueryableAsync();
                serviceIds = catalog
                    .Where(c => c.TaxonomyId == serviceTaxonomyId.Value)
                    .Select(c => c.Id)
                    .ToHashSet();
            }

            scoped = scoped.Where(p => p.Services.Any(s => serviceIds.Contains(s.ServiceId)));
        }

        return scoped.Select(p => p.PatientId).ToHashSet();
    }

    /// <summary>Folds the loaded aggregates into rows, naming ids as it goes.</summary>
    private async Task<List<PatientListItemDto>> BuildRowsAsync(List<Patient> patients, Guid branchId)
    {
        if (patients.Count == 0)
        {
            return new List<PatientListItemDto>();
        }

        var patientIds = patients.Select(p => p.Id).ToHashSet();

        // WithDetails, not GetQueryable: every column the rollup builds off a
        // slip — Dịch vụ, Bác sĩ, Số tiền, Thực thu, Công nợ — reads
        // `plan.Services`, and a bare queryable leaves that navigation empty, so
        // the row came back as "BE:CareType:NoActivity" with an em dash and a zero for a
        // patient who plainly had a slip.
        var planQuery = await _planRepository.WithDetailsAsync(p => p.Services);
        var plansByPatient = planQuery
            .Where(p => p.BranchId == branchId && patientIds.Contains(p.PatientId))
            .ToList()
            .GroupBy(p => p.PatientId)
            .ToDictionary(g => g.Key, g => (IReadOnlyCollection<TreatmentPlan>)g.ToList());

        // With the receipts' lines too: a slip seen only through its assigned
        // lines counts what was paid on those lines (BA bug 41), not the slip's.
        var paymentQuery = await _paymentRepository.WithDetailsAsync(p => p.Lines);
        var paymentsByPatient = paymentQuery
            .Where(p => p.ClinicBranchId == branchId && patientIds.Contains(p.PatientId))
            .ToList()
            .GroupBy(p => p.PatientId)
            .ToDictionary(g => g.Key, g => (IReadOnlyCollection<PatientPayment>)g.ToList());

        var appointmentQuery = await _appointmentRepository.GetQueryableAsync();
        var appointmentsByPatient = appointmentQuery
            .Where(a => a.BranchId == branchId && patientIds.Contains(a.PatientId))
            .ToList()
            .GroupBy(a => a.PatientId)
            .ToDictionary(g => g.Key, g => (IReadOnlyCollection<Appointment>)g.ToList());

        var empty = Array.Empty<TreatmentPlan>();
        var noPayments = Array.Empty<PatientPayment>();
        var noAppointments = Array.Empty<Appointment>();
        var now = Clock.Now;
        // BA bug 41: a row's money is what the record's Hồ sơ tab shows the viewer.
        var slipScope = await LazyServiceProvider.LazyGetRequiredService<OrgChartScopeResolver>().VisibleSlipsAsync();

        var rollups = patients.ToDictionary(
            patient => patient.Id,
            patient => _rollup.For(
                patient,
                plansByPatient.GetValueOrDefault(patient.Id, empty),
                paymentsByPatient.GetValueOrDefault(patient.Id, noPayments),
                appointmentsByPatient.GetValueOrDefault(patient.Id, noAppointments),
                now,
                slipScope));

        var serviceNames = await NamesOfServicesAsync(
            rollups.Values.Where(r => r.ServiceName is null).SelectMany(r => r.ServiceCatalogIds).ToHashSet());
        var staffNames = await NamesOfStaffAsync(
            rollups.Values.SelectMany(r => r.DentistIds).ToHashSet());

        return patients.Select(patient =>
        {
            var rollup = rollups[patient.Id];

            return new PatientListItemDto
            {
                Id = patient.Id,
                PatientCode = patient.PatientCode,
                FullName = patient.FullName,
                DateOfBirth = patient.DateOfBirth,
                PhoneNumber = patient.Contact.PhoneNumber,
                TreatmentStatus = rollup.TreatmentStatus,
                // The name the line was sold under (R-1385); older lines read Danh mục.
                ServiceNames = rollup.ServiceName is { } sold ? [sold] : Named(rollup.ServiceCatalogIds, serviceNames),
                StaffNames = Named(rollup.DentistIds, staffNames),
                TotalAmount = rollup.TotalAmount,
                TotalRevenue = rollup.TotalRevenue,
                TotalDebt = rollup.TotalDebt,
                MoneyHidden = rollup.MoneyHidden,
                NextAppointmentAt = rollup.NextAppointmentAt,
                LastVisitAt = rollup.LastVisitAt,
                CreationTime = patient.CreationTime
            };
        }).ToList();
    }

    private static List<string> Named(IReadOnlyList<Guid> ids, IReadOnlyDictionary<Guid, string> names) =>
        ids.Select(id => names.GetValueOrDefault(id)).Where(name => name is not null).Select(name => name!).ToList();

    private async Task<Dictionary<Guid, string>> NamesOfServicesAsync(HashSet<Guid> ids)
    {
        if (ids.Count == 0) return new Dictionary<Guid, string>();

        using var _ = DataFilter.Disable<ISoftDelete>();
        var query = await _catalogRepository.GetQueryableAsync();
        return query
            .Where(c => ids.Contains(c.Id))
            .Select(c => new { c.Id, c.Name })
            .ToList()
            .ToDictionary(c => c.Id, c => c.Name);
    }

    private async Task<Dictionary<Guid, string>> NamesOfStaffAsync(HashSet<Guid> ids)
    {
        if (ids.Count == 0) return new Dictionary<Guid, string>();

        var users = await _userRepository.GetListByIdsAsync(ids.ToList());
        return users.ToDictionary(
            u => u.Id,
            u => string.Join(" ", new[] { u.Surname, u.Name }.Where(part => !string.IsNullOrWhiteSpace(part))).Trim() is { Length: > 0 } full
                ? full
                : u.UserName);
    }

    private string TreatmentStatusLabel(PatientTreatmentStatus status) => status switch
    {
        PatientTreatmentStatus.InProgress => L["BE:CareType:InTreatment"],
        PatientTreatmentStatus.Done => L["BE:Common:Done"],
        _ => L["BE:CareType:NoActivity"]
    };

    // ── Writing ──────────────────────────────────────────────────────────────

    /// <summary>
    /// The parts of the hồ sơ dialog that are the same on create and edit. Each
    /// list is optional: null keeps what is stored, a list replaces it whole.
    /// </summary>
    private async Task ApplyProfileAsync(
        Patient patient,
        Guid branchId,
        Guid? sourceTaxonomyId,
        Guid? sourceEntryId,
        Guid? occupationEntryId,
        string? occupationOther,
        string? insuranceNumber,
        string? provinceCode,
        string? wardCode,
        string? examinationReason,
        string? note,
        List<Guid>? tagIds,
        List<Guid>? diseaseHistoryEntryIds)
    {
        patient.SetSource(sourceTaxonomyId, sourceEntryId);
        patient.SetOccupation(occupationEntryId, occupationOther);
        patient.SetInsuranceNumber(insuranceNumber);
        patient.SetResidence(provinceCode, wardCode);
        patient.SetNote(note);
        patient.SetRootExaminationReason(GuidGenerator.Create(), examinationReason, Clock.Now);

        if (tagIds is not null)
        {
            patient.SetTags(await OwnBranchTagsAsync(branchId, tagIds));
        }

        if (diseaseHistoryEntryIds is not null)
        {
            patient.SetDiseaseHistory(await OwnBranchCatalogEntriesAsync(branchId, diseaseHistoryEntryIds));
        }
    }

    /// <summary>
    /// Người giám hộ. A null list keeps the group on file; either way an
    /// under-16 record is refused while it has nobody — that also stops an old
    /// record being edited and saved without one (BA 2026-10-07).
    /// </summary>
    private async Task ApplyGuardiansAsync(
        Patient patient,
        Guid branchId,
        List<PatientGuardianInput>? inputs,
        bool consented)
    {
        if (inputs is not null)
        {
            var onFile = GuardianDocuments(patient);
            foreach (var blobName in inputs
                         .Where(input => input.Relation == GuardianRelation.Other)
                         .Select(input => input.ProofBlobName?.Trim())
                         .OfType<string>()
                         .Where(name => name.Length > 0 && !onFile.Contains(name)))
            {
                // A fresh upload: it must be this branch's and actually stored.
                if (!PatientGuardianDocuments.BelongsToBranch(blobName, branchId)
                    || !await _blobContainer.ExistsAsync(blobName))
                {
                    throw new Volo.Abp.BusinessException(
                        BlueDentalDomainErrorCodes.PatientManagement.InvalidGuardianDocument);
                }
            }

            var linkable = await OwnBranchPatientsAsync(
                branchId,
                inputs.Select(input => input.LinkedPatientId).OfType<Guid>().Where(id => id != patient.Id).ToList());
            var occupations = await OwnBranchCatalogEntriesAsync(
                branchId,
                inputs.Select(input => input.OccupationEntryId).OfType<Guid>().ToList());

            // The real numbers a masked guardian phone may stand for: the
            // guardian's own on file, or the linked patient's (Cụm 11 mục 9).
            var linkedPhones = linkable.Count == 0
                ? new Dictionary<Guid, string?>()
                : (await _repository.GetListAsync(p => linkable.Contains(p.Id)))
                    .ToDictionary(p => p.Id, p => p.Contact.PhoneNumber);
            string? GuardianPhone(PatientGuardianInput input)
            {
                var known = new[]
                {
                    patient.Guardians.FirstOrDefault(g => input.Id.HasValue && g.Id == input.Id.Value)?.Phone,
                    input.LinkedPatientId is { } linked ? linkedPhones.GetValueOrDefault(linked) : null
                };
                return PatientPhoneFormat.Prepare(PatientPhoneMask.Resolve(input.Phone, known), known);
            }

            var guardians = inputs
                .Select(input => new PatientGuardianData(
                    input.Id,
                    input.LinkedPatientId is { } linked && linkable.Contains(linked) ? linked : null,
                    input.Relation,
                    input.RelationNote,
                    input.ProofType,
                    input.ProofBlobName?.Trim(),
                    input.ProofFileName,
                    input.FullName,
                    GuardianPhone(input),
                    input.NationalId,
                    input.DateOfBirth,
                    input.IdIssuedOn,
                    input.IdIssuedPlace,
                    input.Gender,
                    input.Email,
                    input.OccupationEntryId is { } occupation && occupations.Contains(occupation) ? occupation : null,
                    input.SameAddressAsPatient,
                    input.Address,
                    input.IsPrimaryContact))
                .ToList();

            patient.SetGuardians(guardians, consented, GuidGenerator.Create, Clock.Now);
        }

        patient.EnsureGuardianRequirement(ClinicToday);
    }

    /// <summary>The phone of the Lịch tạm card a new record is made from, when it is this branch's.</summary>
    private async Task<string?> SourceAppointmentPhoneAsync(Guid? appointmentId, Guid branchId)
    {
        if (appointmentId is null) return null;
        var appointment = await _appointmentRepository.FindAsync(appointmentId.Value);
        return appointment?.BranchId == branchId ? appointment.PatientPhone : null;
    }

    private static HashSet<string> GuardianDocuments(Patient patient) =>
        patient.Guardians.Select(guardian => guardian.ProofBlobName).OfType<string>().ToHashSet();

    /// <summary>
    /// Papers whose guardian was removed, or replaced by a new upload. Uploads
    /// abandoned by a cancelled dialog are never referenced and stay behind.
    /// </summary>
    private async Task DeleteDroppedDocumentsAsync(HashSet<string> before, HashSet<string> after)
    {
        foreach (var blobName in before.Where(name => !after.Contains(name)))
        {
            try
            {
                await _blobContainer.DeleteAsync(blobName);
            }
            catch (Exception exception)
            {
                // The record is already saved; a stray blob is not worth failing it over.
                Logger.LogWarning(exception, "Could not delete guardian document blob {BlobName}.", blobName);
            }
        }
    }

    /// <summary>The ids that are patients of this branch — guardians may only link to those.</summary>
    private async Task<List<Guid>> OwnBranchPatientsAsync(Guid branchId, List<Guid> patientIds)
    {
        if (patientIds.Count == 0)
        {
            return patientIds;
        }

        var query = await _repository.GetQueryableAsync();
        return await AsyncExecuter.ToListAsync(query
            .Where(p => p.BranchId == branchId && patientIds.Contains(p.Id))
            .Select(p => p.Id));
    }

    /// <summary>
    /// The clinic's calendar day (UTC+7, no DST). <c>Clock.Now</c> is UTC, so its
    /// own date runs a day behind between 00:00 and 07:00 local time.
    /// </summary>
    private DateOnly ClinicToday =>
        DateOnly.FromDateTime(DateTime.SpecifyKind(Clock.Now, DateTimeKind.Utc).AddHours(7));

    /// <summary>
    /// Keeps only ids that exist in this branch's Thẻ hồ sơ catalog, so a
    /// client cannot pin another branch's tag (or a random id) on a patient.
    /// </summary>
    private async Task<List<Guid>> OwnBranchTagsAsync(Guid branchId, List<Guid> tagIds)
    {
        if (tagIds.Count == 0)
        {
            return tagIds;
        }

        var tagQuery = await _tagRepository.GetQueryableAsync();
        return tagQuery
            .Where(t => t.ClinicBranchId == branchId && tagIds.Contains(t.Id))
            .Select(t => t.Id)
            .ToList();
    }

    /// <summary>The same guard for catalog entries — Tiểu sử bệnh boxes here.</summary>
    private async Task<List<Guid>> OwnBranchCatalogEntriesAsync(Guid branchId, List<Guid> entryIds)
    {
        if (entryIds.Count == 0)
        {
            return entryIds;
        }

        var query = await _catalogRepository.GetQueryableAsync();
        return query
            .Where(c => c.ClinicBranchId == branchId && entryIds.Contains(c.Id))
            .Select(c => c.Id)
            .ToList();
    }

    /// <summary>
    /// Human-readable patient code — the reference uses the same shape (e.g.
    /// <c>DH260010</c>) and lets the front desk overwrite the numeric half, so a
    /// supplied code wins as long as it is free; a blank one gets the next number.
    /// </summary>
    private async Task<string> ResolveCodeAsync(string? supplied)
    {
        if (!string.IsNullOrWhiteSpace(supplied))
        {
            return await EnsureCodeIsFreeAsync(PatientCodeNumbering.Normalize(supplied), excludeId: null);
        }

        var year = Clock.Now.Year;
        return PatientCodeNumbering.Format(year, await NextFreeSequenceAsync(year));
    }

    private async Task<string> EnsureCodeIsFreeAsync(string code, Guid? excludeId)
    {
        if (await IsCodeTakenAsync(code, excludeId))
        {
            throw new Volo.Abp.BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.DuplicatePatientCode,
                $"Patient code '{code}' is already in use.");
        }

        return code;
    }

    /// <param name="code">Already normalised; its bare-number spelling is checked too.</param>
    private async Task<bool> IsCodeTakenAsync(string code, Guid? excludeId)
    {
        var spellings = PatientCodeNumbering.StoredSpellings(code);

        // A deleted record keeps its code — the unique index still counts it.
        using (DataFilter.Disable<ISoftDelete>())
        {
            var query = await _repository.GetQueryableAsync();
            return await AsyncExecuter.AnyAsync(
                query.Where(p => spellings.Contains(p.PatientCode) && (!excludeId.HasValue || p.Id != excludeId.Value)));
        }
    }

    /// <summary>
    /// One CCCD, one record. Scoped to the branch: a person seen at two
    /// branches holds a record at each, but never two in one. The refusal
    /// names the holder so the front desk can open that record instead of
    /// typing a second one. A shared phone number is allowed with a link
    /// (P2710_02, <see cref="PatientSharedPhoneRule"/>).
    /// </summary>
    private async Task EnsureNationalIdIsFreeAsync(Guid branchId, string? nationalId, Guid? excludeId)
    {
        if (string.IsNullOrWhiteSpace(nationalId))
        {
            return;
        }

        var query = await _repository.GetQueryableAsync();
        var exists = await AsyncExecuter.AnyAsync(query
            .Where(p => p.BranchId == branchId && p.NationalId == nationalId)
            .Where(p => !excludeId.HasValue || p.Id != excludeId.Value));

        if (exists)
        {
            throw new Volo.Abp.BusinessException(BlueDentalDomainErrorCodes.PatientManagement.DuplicateNationalId);
        }
    }

    /// <summary>
    /// The next number of the year (<see cref="PatientCodeNumbering"/>): the
    /// smallest one no record holds — every branch, since a code is unique
    /// system-wide, and deleted records too, since their codes hold the index.
    /// </summary>
    private async Task<int> NextFreeSequenceAsync(int year)
    {
        var prefix = PatientCodeNumbering.Prefix(year);
        using (DataFilter.Disable<ISoftDelete>())
        {
            var query = await _repository.GetQueryableAsync();
            var codes = await AsyncExecuter.ToListAsync(query
                .Where(p => p.PatientCode.StartsWith(prefix))
                .Select(p => p.PatientCode));
            return PatientCodeNumbering.FirstFreeSequence(prefix, codes);
        }
    }

    private static PatientDto MapToDto(Patient patient) => new()
    {
        Id = patient.Id,
        PatientCode = patient.PatientCode,
        FirstName = patient.FirstName,
        LastName = patient.LastName,
        FullName = patient.FullName,
        DateOfBirth = patient.DateOfBirth,
        Gender = patient.Gender,
        PhoneNumber = patient.Contact.PhoneNumber,
        Email = patient.Contact.Email,
        NationalId = patient.NationalId,
        Status = patient.Status,
        BranchId = patient.BranchId,
        SourceTaxonomyId = patient.SourceTaxonomyId,
        SourceEntryId = patient.SourceEntryId,
        OccupationEntryId = patient.OccupationEntryId,
        OccupationOther = patient.OccupationOther,
        InsuranceNumber = patient.InsuranceNumber,
        Address = patient.Contact.Address,
        ProvinceCode = patient.ProvinceCode,
        WardCode = patient.WardCode,
        OldAddress = patient.OldAddress,
        ExaminationReason = patient.ExaminationReason,
        // Newest first, as the card lists them.
        ExaminationReasons = patient.ExaminationReasons
            .OrderByDescending(reason => reason.RecordedAt)
            .Select(reason => new PatientExaminationReasonDto
            {
                Id = reason.Id,
                Content = reason.Content,
                Note = reason.Note,
                IsRoot = reason.IsRoot,
                RecordedAt = reason.RecordedAt
            })
            .ToList(),
        Note = patient.Note,
        TagIds = patient.TagIds.ToList(),
        DiseaseHistoryEntryIds = patient.DiseaseHistoryEntryIds.ToList(),
        Guardians = patient.Guardians.Select(MapGuardian).ToList(),
        DesignatedDentistId = patient.DesignatedDentistId,
        CreationTime = patient.CreationTime,
        CreatorId = patient.CreatorId,
        LastModificationTime = patient.LastModificationTime,
        LastModifierId = patient.LastModifierId,
        IsDeleted = patient.IsDeleted,
        DeleterId = patient.DeleterId,
        DeletionTime = patient.DeletionTime
    };

    private static PatientGuardianDto MapGuardian(PatientGuardian guardian) => new()
    {
        Id = guardian.Id,
        LinkedPatientId = guardian.LinkedPatientId,
        Relation = guardian.Relation,
        RelationNote = guardian.RelationNote,
        ProofType = guardian.ProofType,
        ProofBlobName = guardian.ProofBlobName,
        ProofFileName = guardian.ProofFileName,
        FullName = guardian.FullName,
        Phone = guardian.Phone,
        NationalId = guardian.NationalId,
        DateOfBirth = guardian.DateOfBirth,
        IdIssuedOn = guardian.IdIssuedOn,
        IdIssuedPlace = guardian.IdIssuedPlace,
        Gender = guardian.Gender,
        Email = guardian.Email,
        OccupationEntryId = guardian.OccupationEntryId,
        SameAddressAsPatient = guardian.SameAddressAsPatient,
        Address = guardian.Address,
        IsPrimaryContact = guardian.IsPrimaryContact,
        ConsentedAt = guardian.ConsentedAt
    };

    private void GuardBranchAccess(Patient entity)
    {
        var branchId = _branchResolver.GetRequiredClinicBranchId();
        if (entity.BranchId != branchId)
            throw new EntityNotFoundException(typeof(Patient), entity.Id);
    }
}

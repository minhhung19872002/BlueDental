using System;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace BlueDental.PatientManagement;

public interface IPatientAppService : IApplicationService
{
    Task<PagedResultDto<PatientListItemDto>> GetListAsync(GetPatientListInput input);
    Task<PatientDto> GetAsync(Guid id);
    Task<PatientDto> RegisterAsync(RegisterPatientDto input);
    Task<PatientDto> UpdateAsync(Guid id, UpdatePatientDto input);
    Task DeactivateAsync(Guid id);

    /// <summary>The + beside "BE:Field:ReasonForVisit" — appends one dated line.</summary>
    Task<PatientDto> AddExaminationReasonAsync(Guid id, AddExaminationReasonDto input);

    /// <summary>"Người giám hộ" on the Hồ sơ tab — replaces the group alone.</summary>
    Task<PatientDto> UpdateGuardiansAsync(Guid id, UpdatePatientGuardiansDto input);

    /// <summary>Thẻ hồ sơ — replaces the record's tags alone.</summary>
    Task<PatientDto> SetTagsAsync(Guid id, SetPatientTagsDto input);

    /// <summary>Bác sĩ chỉ định (F-99) — sets or clears the record's doctor alone.</summary>
    Task<PatientDto> SetDesignatedDentistAsync(Guid id, SetPatientDesignatedDentistDto input);

    /// <summary>The code the "BE:Common:CreateRecord" dialog opens with.</summary>
    Task<PatientCodeEstimateDto> GetCodeEstimateAsync();

    /// <summary>Duplicate check behind the dialog's "Mã khách hàng" field — the same rule the save applies.</summary>
    Task<PatientCodeAvailabilityDto> CheckCodeAsync(string? code, Guid? excludeId = null);

    /// <summary>Duplicate-phone check behind the dialog's Điện thoại field.</summary>
    Task<PhoneAvailabilityDto> CheckPhoneAsync(string phone, Guid? excludeId = null);

    /// <summary>"Người dùng chung SĐT" and the hồ sơ of guardians who have one (P2710_02).</summary>
    Task<PatientLinkedPeopleDto> GetLinkedPeopleAsync(Guid id);

    /// <summary>"Quét CCCD" — is the scanned number already on a record in the branch?</summary>
    Task<NationalIdLookupDto> FindByNationalIdAsync(string nationalId);

    /// <summary>"BE:Common:ExportFile" on the patient list — the filtered list as .xlsx.</summary>
    Task<byte[]> ExportAsync(GetPatientListInput input);
}

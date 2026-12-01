using System;
using System.Threading.Tasks;
using BlueDental.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Volo.Abp;
using Volo.Abp.Application.Dtos;

namespace BlueDental.PatientManagement;

[RemoteService]
[Authorize]
[Route("api/v1/app/patients")]
public sealed class PatientController(IPatientAppService service) : BlueDentalController
{
    [HttpGet]
    public Task<PagedResultDto<PatientListItemDto>> GetListAsync([FromQuery] GetPatientListInput input) =>
        service.GetListAsync(input);

    [HttpGet("{id:guid}")]
    public Task<PatientDto> GetAsync(Guid id) => service.GetAsync(id);

    /// <summary>The code the "BE:Common:CreateRecord" dialog opens with.</summary>
    [HttpGet("code-estimate")]
    public Task<PatientCodeEstimateDto> GetCodeEstimateAsync() => service.GetCodeEstimateAsync();

    /// <summary>Duplicate check behind the dialog's "Mã khách hàng" field, asked on blur.</summary>
    [HttpGet("check-code")]
    public Task<PatientCodeAvailabilityDto> CheckCodeAsync(
        [FromQuery] string? code,
        [FromQuery] Guid? excludeId = null) =>
        service.CheckCodeAsync(code, excludeId);

    /// <summary>Duplicate-phone check behind the dialog's Điện thoại field.</summary>
    [HttpGet("check-phone")]
    public Task<PhoneAvailabilityDto> CheckPhoneAsync(
        [FromQuery] string phone,
        [FromQuery] Guid? excludeId = null) =>
        service.CheckPhoneAsync(phone, excludeId);

    /// <summary>"Người dùng chung SĐT" on the Hồ sơ tab, and the guardian cards' hồ sơ codes.</summary>
    [HttpGet("{id:guid}/linked-people")]
    public Task<PatientLinkedPeopleDto> GetLinkedPeopleAsync(Guid id) => service.GetLinkedPeopleAsync(id);

    /// <summary>"Quét CCCD" — the record already holding a scanned number, if any.</summary>
    [HttpGet("by-national-id")]
    public Task<NationalIdLookupDto> FindByNationalIdAsync([FromQuery] string nationalId) =>
        service.FindByNationalIdAsync(nationalId);

    [HttpPost]
    public Task<PatientDto> RegisterAsync([FromBody] RegisterPatientDto input) =>
        service.RegisterAsync(input);

    [HttpPut("{id:guid}")]
    public Task<PatientDto> UpdateAsync(Guid id, [FromBody] UpdatePatientDto input) =>
        service.UpdateAsync(id, input);

    [HttpGet("excel")]
    public async Task<IActionResult> ExportAsync([FromQuery] GetPatientListInput input) =>
        Excel(await service.ExportAsync(input), "danh-sach-benh-nhan");

    /// <summary>The + beside "BE:Field:ReasonForVisit" — appends one dated line.</summary>
    [HttpPost("{id:guid}/examination-reasons")]
    public Task<PatientDto> AddExaminationReasonAsync(
        Guid id,
        [FromBody] AddExaminationReasonDto input) =>
        service.AddExaminationReasonAsync(id, input);

    /// <summary>"Người giám hộ" on the Hồ sơ tab — replaces the group alone.</summary>
    [HttpPut("{id:guid}/guardians")]
    public Task<PatientDto> UpdateGuardiansAsync(
        Guid id,
        [FromBody] UpdatePatientGuardiansDto input) =>
        service.UpdateGuardiansAsync(id, input);

    /// <summary>Thẻ hồ sơ — replaces the record's tags alone.</summary>
    [HttpPut("{id:guid}/tags")]
    public Task<PatientDto> SetTagsAsync(Guid id, [FromBody] SetPatientTagsDto input) =>
        service.SetTagsAsync(id, input);

    /// <summary>Bác sĩ chỉ định (F-99) — sets or clears the record's doctor alone.</summary>
    [HttpPut("{id:guid}/designated-dentist")]
    public Task<PatientDto> SetDesignatedDentistAsync(Guid id, [FromBody] SetPatientDesignatedDentistDto input) =>
        service.SetDesignatedDentistAsync(id, input);

    [HttpPost("{id:guid}/deactivate")]
    public Task DeactivateAsync(Guid id) => service.DeactivateAsync(id);
}

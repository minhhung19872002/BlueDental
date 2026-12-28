using System;
using System.Threading.Tasks;
using BlueDental.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Volo.Abp;
using Volo.Abp.Application.Dtos;

namespace BlueDental.PatientManagement;

/// <summary>"Mẫu trình tự phẫu thuật/ thủ thuật" — saved lines of the TRÌNH TỰ cell (R-1397).</summary>
[RemoteService]
[Authorize]
[Route("api/v1/app/medical-record-procedure-step-templates")]
public sealed class MedicalRecordProcedureStepTemplateController(IMedicalRecordProcedureStepTemplateAppService service)
    : BlueDentalController
{
    [HttpGet]
    public Task<ListResultDto<MedicalRecordProcedureStepTemplateDto>> GetListAsync() => service.GetListAsync();

    [HttpPost]
    public Task<MedicalRecordProcedureStepTemplateDto> CreateAsync(
        [FromBody] SaveMedicalRecordProcedureStepTemplateDto input) => service.CreateAsync(input);

    [HttpPut("{id:guid}")]
    public Task<MedicalRecordProcedureStepTemplateDto> UpdateAsync(
        Guid id,
        [FromBody] SaveMedicalRecordProcedureStepTemplateDto input) => service.UpdateAsync(id, input);

    [HttpDelete("{id:guid}")]
    public Task DeleteAsync(Guid id) => service.DeleteAsync(id);
}

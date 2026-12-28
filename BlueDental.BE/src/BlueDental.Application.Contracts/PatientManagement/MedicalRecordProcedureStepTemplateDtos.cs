using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;

namespace BlueDental.PatientManagement;

/// <summary>A mẫu trình tự phẫu thuật/ thủ thuật as the popup of the TRÌNH TỰ cell lists it (R-1397).</summary>
public class MedicalRecordProcedureStepTemplateDto : EntityDto<Guid>
{
    public string Name { get; set; } = string.Empty;

    /// <summary>The cell's lines, top to bottom, without the empty lines at the end.</summary>
    public List<string> Lines { get; set; } = [];

    public DateTime CreationTime { get; set; }
}

/// <summary>"Lưu" adds one; "Cập nhật" replaces both the name and the lines.</summary>
public class SaveMedicalRecordProcedureStepTemplateDto
{
    public string? Name { get; set; }

    public List<string?>? Lines { get; set; }
}

public interface IMedicalRecordProcedureStepTemplateAppService : IApplicationService
{
    Task<ListResultDto<MedicalRecordProcedureStepTemplateDto>> GetListAsync();

    Task<MedicalRecordProcedureStepTemplateDto> CreateAsync(SaveMedicalRecordProcedureStepTemplateDto input);

    Task<MedicalRecordProcedureStepTemplateDto> UpdateAsync(Guid id, SaveMedicalRecordProcedureStepTemplateDto input);

    Task DeleteAsync(Guid id);
}

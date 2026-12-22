using System;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.Content;

namespace BlueDental.PatientManagement;

/// <summary>A mẫu lược đồ as the "Mẫu đã lưu" column lists it (R-1395).</summary>
public class MedicalRecordDrawingTemplateDto : EntityDto<Guid>
{
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// The picture, fetched as an <c>&lt;img&gt;</c> with the session cookie. It
    /// carries the row's concurrency stamp, so a replaced picture has a new address.
    /// </summary>
    public string ImageUrl { get; set; } = string.Empty;

    public DateTime CreationTime { get; set; }
}

/// <summary>Multipart: a name and the flattened PNG of the whole canvas.</summary>
public class CreateMedicalRecordDrawingTemplateDto
{
    public string? Name { get; set; }
    public IRemoteStreamContent? File { get; set; }
}

public class RenameMedicalRecordDrawingTemplateDto
{
    public string? Name { get; set; }
}

/// <summary>Multipart: the flattened PNG that takes the place of the template's picture.</summary>
public class ReplaceMedicalRecordDrawingTemplateImageDto
{
    public IRemoteStreamContent? File { get; set; }
}

public interface IMedicalRecordDrawingTemplateAppService : IApplicationService
{
    Task<ListResultDto<MedicalRecordDrawingTemplateDto>> GetListAsync();

    Task<MedicalRecordDrawingTemplateDto> CreateAsync(CreateMedicalRecordDrawingTemplateDto input);

    Task<MedicalRecordDrawingTemplateDto> RenameAsync(Guid id, RenameMedicalRecordDrawingTemplateDto input);

    Task<MedicalRecordDrawingTemplateDto> ReplaceImageAsync(Guid id, ReplaceMedicalRecordDrawingTemplateImageDto input);

    Task DeleteAsync(Guid id);

    Task<IRemoteStreamContent> GetImageAsync(Guid id);
}

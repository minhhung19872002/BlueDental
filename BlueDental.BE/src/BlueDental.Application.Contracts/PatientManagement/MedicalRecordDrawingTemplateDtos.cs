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

    /// <summary>The tab it is listed under (R-1398).</summary>
    public DrawingTemplateSide Side { get; set; }

    /// <summary>Its place in its tab, from 1 at the top.</summary>
    public int Ordering { get; set; }

    public DateTime CreationTime { get; set; }
}

/// <summary>Multipart: a name and the flattened PNG of the whole canvas.</summary>
public class CreateMedicalRecordDrawingTemplateDto
{
    public string? Name { get; set; }

    /// <summary>The tab it goes under, at the top; left out means "Trái".</summary>
    public DrawingTemplateSide? Side { get; set; }

    public IRemoteStreamContent? File { get; set; }
}

public class RenameMedicalRecordDrawingTemplateDto
{
    public string? Name { get; set; }

    /// <summary>
    /// Another tab moves it there, at the top (R-1398); left out or the same
    /// tab keeps its place.
    /// </summary>
    public DrawingTemplateSide? Side { get; set; }
}

/// <summary>Multipart: the flattened PNG that takes the place of the template's picture.</summary>
public class ReplaceMedicalRecordDrawingTemplateImageDto
{
    public IRemoteStreamContent? File { get; set; }
}

/// <summary>"Kéo thả để sắp xếp" in a tab of "Mẫu đã lưu" (R-1398).</summary>
public class ReorderMedicalRecordDrawingTemplateDto
{
    public Guid Id { get; set; }

    /// <summary>The place it takes in its own tab, from 1; the others shift around it.</summary>
    public int Ordering { get; set; }
}

public interface IMedicalRecordDrawingTemplateAppService : IApplicationService
{
    Task<ListResultDto<MedicalRecordDrawingTemplateDto>> GetListAsync();

    Task<MedicalRecordDrawingTemplateDto> CreateAsync(CreateMedicalRecordDrawingTemplateDto input);

    Task<MedicalRecordDrawingTemplateDto> RenameAsync(Guid id, RenameMedicalRecordDrawingTemplateDto input);

    Task<MedicalRecordDrawingTemplateDto> ReplaceImageAsync(Guid id, ReplaceMedicalRecordDrawingTemplateImageDto input);

    Task ReorderAsync(ReorderMedicalRecordDrawingTemplateDto input);

    Task DeleteAsync(Guid id);

    Task<IRemoteStreamContent> GetImageAsync(Guid id);
}

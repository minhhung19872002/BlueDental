using System;
using System.Threading.Tasks;
using BlueDental.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Content;
using Volo.Abp.Domain.Entities;

namespace BlueDental.PatientManagement;

/// <summary>"Mẫu lược đồ" — the drawing pad's saved templates (R-1395).</summary>
[RemoteService]
[Authorize]
[Route("api/v1/app/medical-record-drawing-templates")]
public sealed class MedicalRecordDrawingTemplateController(IMedicalRecordDrawingTemplateAppService service)
    : BlueDentalController
{
    [HttpGet]
    public Task<ListResultDto<MedicalRecordDrawingTemplateDto>> GetListAsync() => service.GetListAsync();

    /// <summary>Multipart, so the file is bound by hand rather than from a JSON body.</summary>
    [HttpPost]
    public Task<MedicalRecordDrawingTemplateDto> CreateAsync(
        [FromForm] string? name,
        [FromForm] DrawingTemplateSide? side,
        [FromForm] IFormFile? file) =>
        service.CreateAsync(new CreateMedicalRecordDrawingTemplateDto
        {
            Name = name,
            Side = side,
            File = file is null
                ? null
                : new RemoteStreamContent(file.OpenReadStream(), file.FileName, file.ContentType),
        });

    /// <summary>"Kéo thả để sắp xếp" within one tab (R-1398).</summary>
    [HttpPut("reorder")]
    public Task ReorderAsync([FromBody] ReorderMedicalRecordDrawingTemplateDto input) => service.ReorderAsync(input);

    [HttpPut("{id:guid}")]
    public Task<MedicalRecordDrawingTemplateDto> RenameAsync(
        Guid id,
        [FromBody] RenameMedicalRecordDrawingTemplateDto input) => service.RenameAsync(id, input);

    [HttpPut("{id:guid}/image")]
    public Task<MedicalRecordDrawingTemplateDto> ReplaceImageAsync(Guid id, [FromForm] IFormFile? file) =>
        service.ReplaceImageAsync(id, new ReplaceMedicalRecordDrawingTemplateImageDto
        {
            File = file is null
                ? null
                : new RemoteStreamContent(file.OpenReadStream(), file.FileName, file.ContentType),
        });

    [HttpDelete("{id:guid}")]
    public Task DeleteAsync(Guid id) => service.DeleteAsync(id);

    [HttpGet("{id:guid}/image")]
    public async Task<IActionResult> GetImageAsync(Guid id)
    {
        IRemoteStreamContent content;
        try
        {
            content = await service.GetImageAsync(id);
        }
        catch (EntityNotFoundException)
        {
            // An <img> is not a JSON caller; ABP would report this as a fault.
            return NotFound();
        }

        // The address carries the row's stamp: a replaced picture is fetched at a new one.
        Response.Headers.CacheControl = "private, max-age=31536000, immutable";
        return File(content.GetStream(), content.ContentType ?? "image/png");
    }
}

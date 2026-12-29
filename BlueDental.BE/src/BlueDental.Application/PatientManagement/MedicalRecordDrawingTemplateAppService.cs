using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Permissions;
using Microsoft.AspNetCore.Authorization;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.BlobStoring;
using Volo.Abp.Content;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Domain.Repositories;

namespace BlueDental.PatientManagement;

/// <summary>
/// "Mẫu đã lưu" of the drawing pad (R-1395, F-102).
///
/// Reading the list and the pictures is part of reading a sheet — anyone who
/// may open Bệnh án may start a drawing from a template. Saving, renaming and
/// deleting one changes what every branch is offered, so it takes its own
/// leaf, <see cref="BlueDentalAbilityPermissions.PatientMedicalRecord.Manage"/>,
/// which only admin holds by default (BA 2026-12-22).
/// </summary>
[Authorize]
public class MedicalRecordDrawingTemplateAppService : BlueDentalAppService, IMedicalRecordDrawingTemplateAppService
{
    private readonly IRepository<MedicalRecordDrawingTemplate, Guid> _repository;
    private readonly IBlobContainer _blobContainer;

    public MedicalRecordDrawingTemplateAppService(
        IRepository<MedicalRecordDrawingTemplate, Guid> repository,
        IBlobContainer blobContainer)
    {
        _repository = repository;
        _blobContainer = blobContainer;
    }

    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    public async Task<ListResultDto<MedicalRecordDrawingTemplateDto>> GetListAsync()
    {
        var query = await _repository.GetQueryableAsync();
        var templates = await AsyncExecuter.ToListAsync(
            query.OrderBy(x => x.Side)
                .ThenBy(x => x.Ordering)
                .ThenByDescending(x => x.CreationTime)
                .ThenBy(x => x.Name));

        return new ListResultDto<MedicalRecordDrawingTemplateDto>(templates.Select(Map).ToList());
    }

    /// <summary>
    /// The row and its picture go in one unit of work: the picture is stored
    /// first, so a refused name or a failed save leaves at worst an orphan PNG,
    /// never a template with nothing to show. It goes at the top of its tab
    /// (R-1398), as the newest went first before the tabs.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task<MedicalRecordDrawingTemplateDto> CreateAsync(CreateMedicalRecordDrawingTemplateDto input)
    {
        var template = MedicalRecordDrawingTemplate.Create(
            GuidGenerator.Create(), input.Name, input.Side ?? DrawingTemplateSide.Left);
        await EnsureNameFreeAsync(template.Name, exceptId: null);

        var bytes = await ReadPictureAsync(input.File);
        var shifted = MedicalRecordDrawingTemplate.Place(template, await TabOfAsync(template.Side), 1);

        await _blobContainer.SaveAsync(MedicalRecordDrawingTemplate.BlobNameOf(template.Id), bytes);
        await _repository.InsertAsync(template, autoSave: true);
        await UpdateManyAsync(shifted.Where(x => x.Id != template.Id));
        return Map(template);
    }

    /// <summary>
    /// "Kéo thả để sắp xếp" (R-1398): the template takes the place it was
    /// dropped on in its own tab. The tab is renumbered from what is stored,
    /// so a template deleted in the meantime still leaves a sensible order.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task ReorderAsync(ReorderMedicalRecordDrawingTemplateDto input)
    {
        var template = await _repository.GetAsync(input.Id);
        var changed = MedicalRecordDrawingTemplate.Place(template, await TabOfAsync(template.Side), input.Ordering);
        await UpdateManyAsync(changed);
    }

    /// <summary>
    /// "Cập nhật mẫu": the template keeps its name and its place in the list,
    /// and shows the picture drawn over it from now on. Its picture version,
    /// which is in <see cref="MedicalRecordDrawingTemplateDto.ImageUrl"/>, goes
    /// up, so no browser keeps showing the picture it cached before.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task<MedicalRecordDrawingTemplateDto> ReplaceImageAsync(Guid id, ReplaceMedicalRecordDrawingTemplateImageDto input)
    {
        var template = await _repository.GetAsync(id);
        var bytes = await ReadPictureAsync(input.File);

        await _blobContainer.SaveAsync(MedicalRecordDrawingTemplate.BlobNameOf(template.Id), bytes, overrideExisting: true);
        await _repository.UpdateAsync(template.PictureReplaced(), autoSave: true);
        return Map(template);
    }

    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task<MedicalRecordDrawingTemplateDto> RenameAsync(Guid id, RenameMedicalRecordDrawingTemplateDto input)
    {
        var template = await _repository.GetAsync(id);
        template.Rename(input.Name);
        await EnsureNameFreeAsync(template.Name, exceptId: id);

        // Moved to the other tab (R-1398): it goes on top there, like a new one.
        if (input.Side is { } side && side != template.Side)
        {
            var changed = MedicalRecordDrawingTemplate.Place(template.MoveToSide(side), await TabOfAsync(side), 1);
            await UpdateManyAsync(changed.Where(x => x.Id != template.Id));
        }

        await _repository.UpdateAsync(template, autoSave: true);
        return Map(template);
    }

    /// <summary>
    /// The row is soft-deleted like everything else; the picture goes once that
    /// has committed. A sheet drawn from the template keeps its own copy.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task DeleteAsync(Guid id)
    {
        var template = await _repository.GetAsync(id);
        await _repository.DeleteAsync(template, autoSave: true);

        var blobName = MedicalRecordDrawingTemplate.BlobNameOf(template.Id);
        var unitOfWork = UnitOfWorkManager.Current;
        if (unitOfWork is null)
        {
            await _blobContainer.DeleteAsync(blobName);
            return;
        }

        unitOfWork.OnCompleted(() => _blobContainer.DeleteAsync(blobName));
    }

    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    public async Task<IRemoteStreamContent> GetImageAsync(Guid id)
    {
        var template = await _repository.FindAsync(id)
            ?? throw new EntityNotFoundException(typeof(MedicalRecordDrawingTemplate), id);

        var stream = await _blobContainer.GetOrNullAsync(MedicalRecordDrawingTemplate.BlobNameOf(template.Id))
            ?? throw new EntityNotFoundException(typeof(MedicalRecordDrawingTemplate), id);

        return new RemoteStreamContent(stream, $"{template.Id}.png", MedicalRecordDrawing.ContentType);
    }

    /// <summary>The PNG of the request, checked by the rules of a sheet's drawing.</summary>
    private static async Task<byte[]> ReadPictureAsync(IRemoteStreamContent? file)
    {
        var bytes = file is null
            ? []
            : await BoundedUpload.ReadAtMostAsync(file.GetStream(), MedicalRecordDrawing.MaxSizeInBytes + 1);
        MedicalRecordDrawing.EnsureValid(bytes);
        return bytes;
    }

    /// <summary>Two templates of one name would be told apart only by their picture.</summary>
    private async Task EnsureNameFreeAsync(string name, Guid? exceptId)
    {
        var lowered = name.ToLower();
        var taken = await _repository.AnyAsync(x => x.Name.ToLower() == lowered && x.Id != exceptId);
        if (taken)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.DuplicateDrawingTemplateName)
                .WithData("name", name);
        }
    }

    private Task<List<MedicalRecordDrawingTemplate>> TabOfAsync(DrawingTemplateSide side) =>
        _repository.GetListAsync(x => x.Side == side);

    private async Task UpdateManyAsync(IEnumerable<MedicalRecordDrawingTemplate> templates)
    {
        var list = templates.ToList();
        if (list.Count > 0) await _repository.UpdateManyAsync(list, autoSave: true);
    }

    private static MedicalRecordDrawingTemplateDto Map(MedicalRecordDrawingTemplate template) => new()
    {
        Id = template.Id,
        Name = template.Name,
        Side = template.Side,
        Ordering = template.Ordering,
        ImageUrl = $"/api/v1/app/medical-record-drawing-templates/{template.Id}/image?v={template.PictureVersion}",
        CreationTime = template.CreationTime,
    };
}

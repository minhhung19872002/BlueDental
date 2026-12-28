using System;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Permissions;
using Microsoft.AspNetCore.Authorization;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Domain.Repositories;

namespace BlueDental.PatientManagement;

/// <summary>
/// Saved trình tự of the TRÌNH TỰ PHẪU THUẬT/ THỦ THUẬT cell (R-1397, F-103).
///
/// Same split as the mẫu lược đồ (BA 2026-12-28, "giống bên lược đồ"): anyone
/// who may read Bệnh án may fill a sheet from the list, and saving, updating or
/// deleting one — which changes what every branch is offered — takes
/// <see cref="BlueDentalAbilityPermissions.PatientMedicalRecord.Manage"/>.
/// </summary>
[Authorize]
public class MedicalRecordProcedureStepTemplateAppService
    : BlueDentalAppService, IMedicalRecordProcedureStepTemplateAppService
{
    private readonly IRepository<MedicalRecordProcedureStepTemplate, Guid> _repository;

    public MedicalRecordProcedureStepTemplateAppService(IRepository<MedicalRecordProcedureStepTemplate, Guid> repository)
    {
        _repository = repository;
    }

    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Read)]
    public async Task<ListResultDto<MedicalRecordProcedureStepTemplateDto>> GetListAsync()
    {
        var query = await _repository.GetQueryableAsync();
        var templates = await AsyncExecuter.ToListAsync(
            query.OrderByDescending(x => x.CreationTime).ThenBy(x => x.Name));

        return new ListResultDto<MedicalRecordProcedureStepTemplateDto>(templates.Select(Map).ToList());
    }

    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task<MedicalRecordProcedureStepTemplateDto> CreateAsync(SaveMedicalRecordProcedureStepTemplateDto input)
    {
        var template = MedicalRecordProcedureStepTemplate.Create(GuidGenerator.Create(), input.Name, input.Lines);
        await EnsureNameFreeAsync(template.Name, exceptId: null);

        await _repository.InsertAsync(template, autoSave: true);
        return Map(template);
    }

    /// <summary>"Cập nhật": the name from the dialog and the lines now in the cell.</summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task<MedicalRecordProcedureStepTemplateDto> UpdateAsync(
        Guid id, SaveMedicalRecordProcedureStepTemplateDto input)
    {
        var template = await _repository.GetAsync(id);
        template.Update(input.Name, input.Lines);
        await EnsureNameFreeAsync(template.Name, exceptId: id);

        await _repository.UpdateAsync(template, autoSave: true);
        return Map(template);
    }

    /// <summary>Soft-deleted; a sheet filled from it keeps its own text.</summary>
    [Authorize(BlueDentalAbilityPermissions.PatientMedicalRecord.Manage)]
    public async Task DeleteAsync(Guid id)
    {
        var template = await _repository.GetAsync(id);
        await _repository.DeleteAsync(template, autoSave: true);
    }

    /// <summary>Two trình tự of one name could not be told apart in the popup.</summary>
    private async Task EnsureNameFreeAsync(string name, Guid? exceptId)
    {
        var lowered = name.ToLower();
        var taken = await _repository.AnyAsync(x => x.Name.ToLower() == lowered && x.Id != exceptId);
        if (taken)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.DuplicateProcedureStepTemplateName)
                .WithData("name", name);
        }
    }

    private static MedicalRecordProcedureStepTemplateDto Map(MedicalRecordProcedureStepTemplate template) => new()
    {
        Id = template.Id,
        Name = template.Name,
        Lines = [.. template.Lines],
        CreationTime = template.CreationTime,
    };
}

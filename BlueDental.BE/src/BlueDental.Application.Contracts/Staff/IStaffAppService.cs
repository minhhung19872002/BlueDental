using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.Content;

namespace BlueDental.Staff;

public interface IStaffAppService : IApplicationService
{
    Task<PagedResultDto<StaffDto>> GetListAsync(GetStaffListInput input);
    Task<StaffDto> GetAsync(Guid id);
    Task<StaffDto> CreateAsync(CreateStaffDto input);
    Task<StaffDto> UpdateAsync(Guid id, UpdateStaffDto input);
    Task DeleteAsync(Guid id);
    Task<List<string>> GetRoleNamesAsync();

    /// <summary>"Chức vụ" already in use, for the field's suggestions (Cụm 11 mục 1).</summary>
    Task<List<string>> GetPositionsAsync();

    /// <summary>"Chức danh" already in use, for the field's suggestions (R-1393).</summary>
    Task<List<string>> GetProfessionalTitlesAsync();
    Task<AvatarResultDto> UploadAvatarAsync(Guid id, RemoteStreamContent file);
    Task DeleteAvatarAsync(Guid id);
    Task<Stream> GetAvatarContentAsync(Guid id);
}

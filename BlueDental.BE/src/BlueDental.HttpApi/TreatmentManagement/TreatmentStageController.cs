using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using BlueDental.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Volo.Abp;
using Volo.Abp.Application.Dtos;

namespace BlueDental.TreatmentManagement;

/// <summary>
/// Công đoạn điều trị.
///
/// TreatmentStageAppService and its interface have both existed for a while,
/// and the frontend ships a full stageApi.ts against /v1/app/treatment-stages,
/// but nothing ever exposed the routes — every call answered 404. This project
/// declares its controllers explicitly rather than relying on ABP's
/// conventional ones, and this service was the one that never got hers.
/// </summary>
[RemoteService]
[Authorize]
[Route("api/v1/app/treatment-stages")]
public sealed class TreatmentStageController(ITreatmentStageAppService service)
    : BlueDentalController
{
    [HttpGet]
    public Task<PagedResultDto<TreatmentStageDto>> GetListAsync(
        [FromQuery] GetTreatmentStageListInput input) => service.GetListAsync(input);

    [HttpGet("latest")]
    public Task<LatestTreatmentStageDto?> GetLatestAsync([FromQuery] Guid patientId) =>
        service.GetLatestAsync(patientId);

    [HttpGet("progress")]
    public Task<TreatmentStageProgressDto> GetProgressAsync([FromQuery] Guid treatmentServiceId) =>
        service.GetProgressAsync(treatmentServiceId);

    [HttpGet("{id:guid}")]
    public Task<TreatmentStageDto> GetAsync(Guid id) => service.GetAsync(id);

    [HttpPost]
    public Task<TreatmentStageDto> CreateAsync([FromBody] CreateTreatmentStageDto input) =>
        service.CreateAsync(input);

    [HttpPut("{id:guid}")]
    public Task<TreatmentStageDto> UpdateAsync(Guid id, [FromBody] UpdateTreatmentStageDto input) =>
        service.UpdateAsync(id, input);

    /// <summary>
    /// Writes the next công đoạn of the chain and answers with it — the
    /// reference's <c>POST patient-stages/{id}/continue</c>.
    /// </summary>
    [HttpPost("{id:guid}/continue")]
    public Task<TreatmentStageDto> ContinueAsync(
        Guid id,
        [FromBody] ContinueTreatmentStageDto input) => service.ContinueAsync(id, input);

    [HttpPost("{id:guid}/complete")]
    public Task<TreatmentStageDto> CompleteAsync(Guid id) => service.CompleteAsync(id);

    [HttpPost("{id:guid}/revert-status")]
    public Task<TreatmentStageDto> RevertAsync(Guid id) => service.RevertAsync(id);

    /// <summary>
    /// Mirrors the reference's <c>PUT /v1/patient-stages/{id}/stage-service-items</c>.
    /// </summary>
    [HttpPut("{id:guid}/service-items")]
    public Task<TreatmentStageDto> UpdateServiceItemsAsync(
        Guid id,
        [FromBody] UpdateStageServiceItemsDto input) => service.UpdateServiceItemsAsync(id, input);

    /// <summary>Ghi chú — a BlueDental field, not the reference's.</summary>
    [HttpPut("{id:guid}/remark")]
    public Task<TreatmentStageDto> UpdateRemarkAsync(
        Guid id,
        [FromBody] UpdateTreatmentStageRemarkDto input) => service.UpdateRemarkAsync(id, input);

    /// <summary>Nội dung điều trị on its own, logged; refused once Hoàn thành is ticked (R-1386).</summary>
    [HttpPut("{id:guid}/note")]
    public Task<TreatmentStageDto> UpdateNoteAsync(
        Guid id,
        [FromBody] UpdateTreatmentStageNoteDto input) => service.UpdateNoteAsync(id, input);

    /// <summary>Bác sĩ / Phụ tá / Bác sĩ hỗ trợ on their own, logged; refused once Hoàn thành is ticked (R-1386).</summary>
    [HttpPut("{id:guid}/staff")]
    public Task<TreatmentStageDto> UpdateStaffAsync(
        Guid id,
        [FromBody] UpdateTreatmentStageStaffDto input) => service.UpdateStaffAsync(id, input);

    /// <summary>The công đoạn's change log, oldest first — admin only.</summary>
    [HttpGet("{id:guid}/change-logs")]
    public Task<List<TreatmentStageChangeLogDto>> GetChangeLogsAsync(Guid id) => service.GetChangeLogsAsync(id);

    /// <summary>"Lịch sử chỉnh sửa" of a slip, deleted công đoạn included, newest first — admin only.</summary>
    [HttpGet("change-logs")]
    public Task<List<TreatmentStageChangeLogDto>> GetTreatmentChangeLogsAsync([FromQuery] Guid treatmentId) =>
        service.GetTreatmentChangeLogsAsync(treatmentId);

    [HttpPost("{id:guid}/images")]
    public Task<TreatmentStageDto> AttachImageAsync(
        Guid id, [FromBody] AttachStageImageDto input) => service.AttachImageAsync(id, input);

    [HttpDelete("{id:guid}")]
    public Task DeleteAsync(Guid id) => service.DeleteAsync(id);
}

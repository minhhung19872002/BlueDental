using System;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;

namespace BlueDental.PatientManagement;

/// <summary>
/// "Mẫu lược đồ" (R-1395, F-102): a picture saved from the drawing pad of
/// Phiếu phẫu thuật/thủ thuật so the next sheet can start from it.
///
/// Shared by the whole system, not owned by a branch (BA 2026-12-22): every
/// branch picks from one list, and only someone holding
/// <c>patientMedicalRecord.manage</c> — admin by default — saves, renames or
/// deletes one. The picture is a flattened PNG in blob storage, checked by the
/// same rules as a sheet's drawing (<see cref="MedicalRecordDrawing"/>); a
/// sheet that started from a template keeps its own copy, so deleting a
/// template never changes a sheet already drawn.
/// </summary>
public class MedicalRecordDrawingTemplate : FullAuditedAggregateRoot<Guid>
{
    public const int MaxNameLength = 128;

    public string Name { get; private set; } = default!;

    /// <summary>
    /// Goes up each time "Cập nhật mẫu" puts a new picture in. It is in the
    /// image URL, and the picture is served as immutable, so a browser that
    /// holds an older picture asks for the new one.
    /// </summary>
    public int PictureVersion { get; private set; }

    protected MedicalRecordDrawingTemplate() { }

    public static MedicalRecordDrawingTemplate Create(Guid id, string? name)
    {
        var template = new MedicalRecordDrawingTemplate { Id = id };
        return template.Rename(name);
    }

    public MedicalRecordDrawingTemplate Rename(string? name)
    {
        var trimmed = name?.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length > MaxNameLength)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.DrawingTemplateNameInvalid,
                $"A drawing template needs a name of at most {MaxNameLength} characters.")
                .WithData("max", MaxNameLength);
        }

        Name = trimmed;
        return this;
    }

    /// <summary>"Cập nhật mẫu": same name, same place in the list, new picture.</summary>
    public MedicalRecordDrawingTemplate PictureReplaced()
    {
        PictureVersion++;
        return this;
    }

    /// <summary>Its own folder: a template belongs to no sheet and no branch.</summary>
    public static string BlobNameOf(Guid id) => $"medical-record-drawing-templates/{id:N}.png";
}

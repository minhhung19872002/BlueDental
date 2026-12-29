using System;
using System.Collections.Generic;
using System.Linq;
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

    /// <summary>The tab it is listed under, "Trái" or "Phải" (R-1398).</summary>
    public DrawingTemplateSide Side { get; private set; } = DrawingTemplateSide.Left;

    /// <summary>
    /// Its place in its tab, from 1 at the top. Set by <see cref="Place"/>,
    /// which every tab shares, so the order an admin drags is the one every
    /// branch sees (R-1398).
    /// </summary>
    public int Ordering { get; private set; }

    protected MedicalRecordDrawingTemplate() { }

    public static MedicalRecordDrawingTemplate Create(Guid id, string? name, DrawingTemplateSide side = DrawingTemplateSide.Left)
    {
        var template = new MedicalRecordDrawingTemplate { Id = id };
        return template.Rename(name).MoveToSide(side);
    }

    /// <summary>Moves it to the other tab; <see cref="Place"/> then gives it a place there.</summary>
    public MedicalRecordDrawingTemplate MoveToSide(DrawingTemplateSide side)
    {
        if (!Enum.IsDefined(side))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.DrawingTemplateSideInvalid,
                $"A drawing template sits under Left or Right, not {(int)side}.");
        }

        Side = side;
        return this;
    }

    /// <summary>
    /// Puts <paramref name="moved"/> at <paramref name="position"/> (1 = top,
    /// clamped to the tab) among the templates of its tab and numbers the tab
    /// 1, 2, 3… again. <paramref name="tab"/> is the tab as stored; it may or
    /// may not hold <paramref name="moved"/> already, and templates of the other
    /// tab in it are ignored. Returns the templates whose place changed, so
    /// only those are written.
    /// </summary>
    public static IReadOnlyList<MedicalRecordDrawingTemplate> Place(
        MedicalRecordDrawingTemplate moved,
        IEnumerable<MedicalRecordDrawingTemplate> tab,
        int position)
    {
        var sequence = tab
            .Where(x => x.Side == moved.Side && x.Id != moved.Id)
            .OrderBy(x => x.Ordering)
            .ThenByDescending(x => x.CreationTime)
            .ToList();

        sequence.Insert(Math.Clamp(position, 1, sequence.Count + 1) - 1, moved);

        var changed = new List<MedicalRecordDrawingTemplate>();
        for (var index = 0; index < sequence.Count; index++)
        {
            if (sequence[index].Ordering == index + 1) continue;
            sequence[index].Ordering = index + 1;
            changed.Add(sequence[index]);
        }

        return changed;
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

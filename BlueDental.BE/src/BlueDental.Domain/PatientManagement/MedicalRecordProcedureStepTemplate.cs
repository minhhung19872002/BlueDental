using System;
using System.Collections.Generic;
using System.Linq;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;

namespace BlueDental.PatientManagement;

/// <summary>
/// "Mẫu trình tự phẫu thuật/ thủ thuật" (R-1397, F-103): the lines written in
/// the TRÌNH TỰ cell of Phiếu phẫu thuật/thủ thuật, saved under a name so the
/// next sheet can be filled from them.
///
/// Shared by the whole system like <see cref="MedicalRecordDrawingTemplate"/>
/// (BA 2026-12-28): every branch picks from one list, and only someone holding
/// <c>patientMedicalRecord.manage</c> saves, updates or deletes one. A sheet
/// filled from a template keeps its own text, so a later change to the template
/// never rewrites a sheet already written.
/// </summary>
public class MedicalRecordProcedureStepTemplate : FullAuditedAggregateRoot<Guid>
{
    public const int MaxNameLength = 128;

    /// <summary>A line of the cell holds a few hundred characters at most once flowed.</summary>
    public const int MaxLineLength = 2000;

    /// <summary>The cell has 11 printed lines; Enter adds more, never a book's worth.</summary>
    public const int MaxLines = 200;

    public string Name { get; private set; } = default!;

    /// <summary>
    /// One entry per line of the cell, top to bottom. Empty lines in between are
    /// kept — they are spacing the doctor wrote — but the empty lines at the end
    /// are not: the cell draws its own blank lines.
    /// </summary>
    public IReadOnlyList<string> Lines => _lines.AsReadOnly();

    private readonly List<string> _lines = [];

    protected MedicalRecordProcedureStepTemplate() { }

    public static MedicalRecordProcedureStepTemplate Create(Guid id, string? name, IEnumerable<string?>? lines)
    {
        var template = new MedicalRecordProcedureStepTemplate { Id = id };
        return template.Update(name, lines);
    }

    /// <summary>"Cập nhật": the name typed in the dialog, and the lines now in the cell.</summary>
    public MedicalRecordProcedureStepTemplate Update(string? name, IEnumerable<string?>? lines)
    {
        var checkedName = CheckedName(name);
        var checkedLines = CheckedLines(lines);
        _lines.Clear();
        _lines.AddRange(checkedLines);
        Name = checkedName;
        return this;
    }

    private static string CheckedName(string? name)
    {
        var trimmed = name?.Trim();
        if (string.IsNullOrEmpty(trimmed) || trimmed.Length > MaxNameLength)
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateNameInvalid,
                $"A procedure step template needs a name of at most {MaxNameLength} characters.")
                .WithData("max", MaxNameLength);
        }

        return trimmed;
    }

    /// <summary>
    /// Line ends and trailing spaces are dropped (a blank is one line of plain
    /// text); a template with nothing written in it would only clear the cell,
    /// which "Tự điền" already does.
    /// </summary>
    private static List<string> CheckedLines(IEnumerable<string?>? lines)
    {
        var cleaned = (lines ?? [])
            .Select(line => (line ?? string.Empty).Replace("\r", " ").Replace("\n", " ").TrimEnd())
            .ToList();

        while (cleaned.Count > 0 && cleaned[^1].Length == 0)
        {
            cleaned.RemoveAt(cleaned.Count - 1);
        }

        if (cleaned.Count == 0 || cleaned.All(line => line.Trim().Length == 0))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateEmpty,
                "A procedure step template needs at least one written line.");
        }

        if (cleaned.Count > MaxLines || cleaned.Any(line => line.Length > MaxLineLength))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.ProcedureStepTemplateTooLong,
                $"A procedure step template holds at most {MaxLines} lines of {MaxLineLength} characters.")
                .WithData("lines", MaxLines)
                .WithData("max", MaxLineLength);
        }

        return cleaned;
    }
}

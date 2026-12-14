using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace BlueDental.CustomerCare;

/// <summary>
/// "Nội dung điều trị" on the CSKH board (R-1388): the công đoạn notes a care
/// row is about, read the way LỊCH SỬ ĐIỀU TRỊ shows them.
/// </summary>
public static class CareTreatmentContent
{
    /// <summary>The tabs that show the column besides Sau điều trị.</summary>
    public static readonly IReadOnlySet<CareType> LastTreatmentDayTypes = new HashSet<CareType>
    {
        CareType.AppointmentReminder,
        CareType.UndatedRebook,
        CareType.NoService,
        CareType.MissedAppointment,
        CareType.CancelledAppointment,
    };

    /// <summary>
    /// A marker typed at the start of a line ("-", "–", "—", "•") with the
    /// spaces after it — the FE's stageNoteLines rule, so "- - …" never shows.
    /// </summary>
    private static readonly Regex LeadingMarker = new(@"^[-–—•]+\s*", RegexOptions.Compiled);

    /// <summary>The note's lines: trimmed, marker dropped, blanks left out.</summary>
    public static List<string> Lines(string? note) =>
        (note ?? string.Empty)
            .Replace("\r", string.Empty)
            .Split('\n')
            .Select(line => LeadingMarker.Replace(line.Trim(), string.Empty).Trim())
            .Where(line => line.Length > 0)
            .ToList();

    /// <summary>A written công đoạn, as much as the column needs.</summary>
    public sealed record StageNote(
        Guid PatientId,
        Guid BranchId,
        DateOnly TreatmentDate,
        DateTime CreationTime,
        string? Note);

    /// <summary>
    /// The lines of the patient's last treatment day on or before
    /// <paramref name="asOf"/> in <paramref name="branchId"/> — every công đoạn
    /// of that day, in the order they were written. A day whose notes are all
    /// blank does not count, so the column falls back to the day before it.
    /// </summary>
    public static List<string> LastDayLines(
        IEnumerable<StageNote> stages, Guid patientId, Guid branchId, DateOnly asOf)
    {
        var day = stages
            .Where(s => s.PatientId == patientId && s.BranchId == branchId && s.TreatmentDate <= asOf)
            .Where(s => Lines(s.Note).Count > 0)
            .GroupBy(s => s.TreatmentDate)
            .OrderByDescending(g => g.Key)
            .FirstOrDefault();
        return day is null
            ? []
            : day.OrderBy(s => s.CreationTime).SelectMany(s => Lines(s.Note)).ToList();
    }
}

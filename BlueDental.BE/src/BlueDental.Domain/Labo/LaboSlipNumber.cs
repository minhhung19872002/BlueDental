using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace BlueDental.Labo;

/// <summary>
/// Mã số of a Phiếu yêu cầu, handed out by the server (R-1288):
/// "{Mã bệnh nhân}-{yyyyMMdd}-{xxx}". yyyyMMdd is the clinic day the slip was
/// created on; xxx counts that patient's slips, from 001, and never restarts.
/// The patient code keeps the number unique in the branch; the screens cut it
/// off because the patient sits next to the number everywhere it is shown.
/// </summary>
public static partial class LaboSlipNumber
{
    [GeneratedRegex(@"-(\d{8})-(\d{3,9})$")]
    private static partial Regex Tail();

    public static string Format(string patientCode, DateOnly createdOn, int sequence) =>
        $"{patientCode}-{createdOn.ToString("yyyyMMdd", CultureInfo.InvariantCulture)}-{sequence:D3}";

    /// <summary>
    /// The longest Mã số a warranty card code can carry (R-1358):
    /// "BH-{no}-{ddMMyyyy}-{xxx}" must fit the 50 characters of the card code
    /// columns. A number sent to the API is held to it when it is saved.
    /// </summary>
    public const int MaxLength = 34;

    /// <summary>
    /// What the cards of a slip with no service line are numbered on (R-1358):
    /// its whole Mã số, the patient code kept, so two patients' slips that both
    /// show "20261201-001" never share a card code. A number too long for the
    /// card code (saved before the limit, or made from a very long patient
    /// code) falls back to the Mã phiếu, then to the order Id — never a failed save.
    /// </summary>
    public static string CardScope(string? labSlipNo, string orderCode, Guid orderId) =>
        new[] { labSlipNo?.Trim(), orderCode.Trim() }.FirstOrDefault(no => no is { Length: > 0 and <= MaxLength })
        ?? orderId.ToString("N");

    /// <summary>
    /// The sequence the next slip of a patient takes: one past the highest
    /// already used on any of their slips, cancelled and deleted ones too, so
    /// a number is never handed out twice. Hand-typed numbers of another shape
    /// do not count.
    /// </summary>
    public static int NextSequence(IEnumerable<string> usedNumbers) =>
        usedNumbers
            .Select(no => Tail().Match(no))
            .Where(match => match.Success)
            .Select(match => int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture))
            .DefaultIfEmpty(0)
            .Max() + 1;
}

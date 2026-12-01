using System;

namespace BlueDental.Labo;

/// <summary>
/// One activated Labo warranty card as its readers see it (Tổng quan thẻ bảo
/// hành, Lịch sử bảo hành, Tiếp tục bảo hành): a tooth's card, or the whole
/// slip's when <see cref="ToothNumber"/> is <see cref="LaboOrder.WholeSlipCard"/>
/// (R-1358, a Phiếu Labo with no tooth).
/// </summary>
public sealed record LaboWarrantyCardView(
    int ToothNumber,
    string Code,
    string? ManufacturerSerial,
    DateOnly StartDate,
    int Months,
    DateOnly EndDate,
    string? Conditions,
    DateTimeOffset ActivatedAt)
{
    public bool IsWholeSlip => ToothNumber == LaboOrder.WholeSlipCard;

    /// <summary>The card ran out before <paramref name="today"/>.</summary>
    public bool IsExpiredOn(DateOnly today) => EndDate < today;
}

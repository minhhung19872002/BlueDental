namespace BlueDental.Promotions;

public enum VoucherStatus
{
    Active = 1,
    Expired = 2,
    OutOfUses = 3
}

public enum VoucherScopeTarget
{
    Service = 1,
    Treatment = 2
}

/// <summary>
/// "Cơ sở tính giảm giá" (F-101, BA 2026-12-18): what a voucher used on a
/// receipt takes its % on. On a slip nothing is paid yet, so both give the same.
/// </summary>
public enum VoucherDiscountBasis
{
    /// <summary>"Số tiền còn lại": what the lines still owe before VAT — every voucher made before F-101.</summary>
    Remaining = 1,

    /// <summary>"Tổng giá trị dịch vụ": the lines' whole value before VAT (after the doctor's discount), even when part is paid.</summary>
    TotalValue = 2
}

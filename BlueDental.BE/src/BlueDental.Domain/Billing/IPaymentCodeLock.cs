using System;
using System.Threading.Tasks;

namespace BlueDental.Billing;

/// <summary>
/// Lines up the saves that hand out a day's next payment code (F-101).
///
/// The <c>xxxx</c> in <c>TT-YYMMDD-…-xxxx.y</c> is counted over every branch
/// and patient, so two receipts written at once would both read the same
/// highest number. Held until the request's transaction ends, so the second
/// save reads the number the first one committed.
/// </summary>
public interface IPaymentCodeLock
{
    Task WaitForDayAsync(DateOnly day);
}

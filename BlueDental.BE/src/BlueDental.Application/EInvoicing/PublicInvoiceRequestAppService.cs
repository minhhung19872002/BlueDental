using System;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Organizations;
using BlueDental.PatientManagement;
using Volo.Abp;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Domain.Repositories;

namespace BlueDental.EInvoicing;

/// <summary>
/// The page the QR on a PHIẾU THU opens (BA 2026-10-12). Anyone holding the
/// paper may open it, so only the name, birth year and company lines come back
/// whole; phone, CCCD, email and address are shown as hints and a field left
/// blank keeps the value already given. The link expires (30 days from print).
/// While the receipt's request is Mới — from this QR, staff or the iPad — the
/// customer may send the form again over it; once Xử lý was pressed the page
/// only says it was processed (BA 2026-12-08, R-1380).
/// </summary>
public class PublicInvoiceRequestAppService(
    IRepository<InvoiceRequestLink, Guid> links,
    IRepository<InvoiceRequest, Guid> requests,
    IRepository<Patient, Guid> patients,
    IRepository<ClinicBranch, Guid> branches,
    InvoiceRequestSources sources) : BlueDentalAppService, IPublicInvoiceRequestAppService
{
    public async Task<PublicInvoiceRequestFormDto> GetFormAsync(string token)
    {
        var link = await LinkAsync(token);
        var payment = await sources.EligiblePaymentAsync(link.PatientPaymentId);
        var patient = await patients.GetAsync(link.PatientId);
        var branch = await branches.FindAsync(link.ClinicBranchId);
        var live = await LiveRequestAsync(link.PatientPaymentId);
        var onFile = OnFile.Of(live, patient);
        var processed = live is { CustomerMayEdit: false };
        // This link's answer was dropped (Đã hủy yêu cầu): one answer per link, as before.
        var submitted = live == null && link.SubmittedAt != null;
        var editing = live is { CustomerMayEdit: true } ? live : null;

        return new PublicInvoiceRequestFormDto
        {
            ClinicName = branch?.Name ?? string.Empty,
            ClinicAddress = Blank(branch?.Address),
            ClinicPhone = Blank(branch?.PhoneNumber),
            ClinicPhone2 = Blank(branch?.SecondaryPhoneNumber),
            PaymentCode = payment.Code,
            ServiceName = await sources.ServiceNameAsync(payment),
            Amount = payment.Amount,
            FullName = onFile.FullName ?? string.Empty,
            BirthYear = onFile.BirthYear,
            PhoneHint = PatientPhoneMask.Mask(onFile.Phone),
            NationalIdHint = MaskTail(onFile.NationalId),
            EmailHint = MaskEmail(onFile.Email),
            AddressHint = MaskAddress(onFile.PersonalAddress),
            Submitted = submitted,
            Processed = processed,
            Expired = !processed && !submitted && link.IsExpired(DateTimeOffset.UtcNow),
            RequestCode = editing?.Code,
            IsCompany = editing?.IsCompany ?? false,
            CompanyName = editing?.CompanyName,
            TaxCode = editing?.TaxCode,
            CompanyAddress = editing?.CompanyAddress,
            WantsPaperInvoice = editing?.WantsPaperInvoice
        };
    }

    public async Task<PublicInvoiceRequestResultDto> SubmitAsync(string token, SubmitPublicInvoiceRequestDto input)
    {
        var now = DateTimeOffset.UtcNow;
        var link = await LinkAsync(token);
        var payment = await sources.EligiblePaymentAsync(link.PatientPaymentId);
        var patient = await patients.GetAsync(link.PatientId);
        var live = await LiveRequestAsync(payment.Id);

        if (live == null)
        {
            link.EnsureOpen(now);
            var request = InvoiceRequest.Create(
                GuidGenerator.Create(),
                payment.ClinicBranchId,
                payment.PatientId,
                payment.Id,
                payment.TreatmentPlanId,
                await sources.NextCodeAsync(payment.ClinicBranchId),
                InvoiceRequestSource.CustomerQr,
                DetailsOf(input, patient, OnFile.Of(null, patient)),
                await sources.ServiceNameAsync(payment),
                payment.Amount,
                now);

            link.MarkSubmitted(now);
            await requests.InsertAsync(request);
            await links.UpdateAsync(link, autoSave: true);
            return new PublicInvoiceRequestResultDto { Code = request.Code, DueAt = request.DueAt };
        }

        // Processed beats expired: the customer learns it is done, not that the QR ran out.
        live.EnsureCustomerMayEdit();
        if (link.IsExpired(now))
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.LinkExpired);
        }

        // Saved with the row's concurrency stamp: a Xử lý that landed after the
        // read refuses this write instead of being overwritten.
        live.UpdateFromCustomer(DetailsOf(input, patient, OnFile.Of(live, patient)));
        await requests.UpdateAsync(live, autoSave: true);
        return new PublicInvoiceRequestResultDto { Code = live.Code, DueAt = live.DueAt, Updated = true };
    }

    /// <summary>
    /// Loại hóa đơn (R-916): Công ty keeps only the patient's name of the
    /// personal lines; Cá nhân does not ask the Email. A blank contact field
    /// keeps <paramref name="onFile"/>.
    /// </summary>
    private static InvoiceRequestDetails DetailsOf(SubmitPublicInvoiceRequestDto input, Patient patient, OnFile onFile) =>
        input.IsCompany
            ? new InvoiceRequestDetails(
                true,
                patient.FullName,
                null,
                null,
                null,
                null,
                input.CompanyName,
                input.TaxCode,
                input.CompanyAddress,
                Kept(input.Email, onFile.Email),
                input.WantsPaperInvoice)
            : new InvoiceRequestDetails(
                false,
                Kept(input.FullName, onFile.FullName),
                input.BirthYear ?? onFile.BirthYear,
                Kept(input.Phone, onFile.Phone),
                Kept(input.NationalId, onFile.NationalId),
                Kept(input.PersonalAddress, onFile.PersonalAddress),
                null,
                null,
                null,
                null,
                input.WantsPaperInvoice);

    /// <summary>
    /// What a blank field keeps: the Mới request's value when it has one, else
    /// the patient's. A company request has no personal lines, so switching it
    /// to Cá nhân falls back to the patient's file.
    /// </summary>
    private sealed record OnFile(
        string? FullName, int? BirthYear, string? Phone, string? NationalId, string? PersonalAddress, string? Email)
    {
        public static OnFile Of(InvoiceRequest? request, Patient patient)
        {
            var mine = request is { CustomerMayEdit: true } ? request : null;
            return new OnFile(
                Either(mine?.IsCompany == false ? mine.FullName : null, patient.FullName),
                mine?.IsCompany == false ? mine.BirthYear ?? patient.DateOfBirth?.Year : patient.DateOfBirth?.Year,
                Either(mine?.Phone, patient.Contact?.PhoneNumber),
                Either(mine?.NationalId, patient.NationalId),
                Either(mine?.PersonalAddress, patient.Contact?.Address ?? patient.OldAddress),
                Either(mine?.Email, patient.Contact?.Email));
        }

        private static string? Either(string? first, string? second) =>
            string.IsNullOrWhiteSpace(first) ? second : first;
    }
    private async Task<InvoiceRequestLink> LinkAsync(string token)
    {
        var trimmed = token?.Trim() ?? string.Empty;
        if (trimmed.Length != InvoiceRequestLink.TokenLength)
        {
            throw new EntityNotFoundException(typeof(InvoiceRequestLink), token);
        }

        return await links.FirstOrDefaultAsync(l => l.Token == trimmed)
            ?? throw new EntityNotFoundException(typeof(InvoiceRequestLink), token);
    }

    /// <summary>The receipt's request that is not Đã hủy yêu cầu; a receipt holds one at most.</summary>
    private async Task<InvoiceRequest?> LiveRequestAsync(Guid patientPaymentId)
    {
        var query = (await requests.GetQueryableAsync())
            .Where(r => r.PatientPaymentId == patientPaymentId && r.Status != InvoiceRequestStatus.Withdrawn)
            .OrderByDescending(r => r.RequestedAt);
        return await AsyncExecuter.FirstOrDefaultAsync(query);
    }

    private static string? Blank(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>The customer's value, or the one on file when the field was left blank.</summary>
    private static string? Kept(string? typed, string? onFile) =>
        string.IsNullOrWhiteSpace(typed) ? onFile : typed;

    /// <summary>"*********123".</summary>
    private static string? MaskTail(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var visible = Math.Min(3, value.Length / 3);
        return new string(PatientPhoneMask.MaskChar, value.Length - visible) + value[^visible..];
    }

    /// <summary>"n***@gmail.com".</summary>
    private static string? MaskEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        var at = email.IndexOf('@');
        return at <= 0 ? MaskTail(email) : $"{email[0]}***{email[at..]}";
    }

    /// <summary>Only the last part (province) of the address shows: "***, Hà Nội".</summary>
    private static string? MaskAddress(string? address)
    {
        if (string.IsNullOrWhiteSpace(address))
        {
            return null;
        }

        var comma = address.LastIndexOf(',');
        return comma < 0 ? "***" : $"***{address[comma..]}";
    }
}

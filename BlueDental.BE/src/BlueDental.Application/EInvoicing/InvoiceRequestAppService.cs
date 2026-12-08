using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BlueDental.Organizations;
using BlueDental.PatientManagement;
using BlueDental.Permissions;
using Microsoft.AspNetCore.Authorization;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Domain.Entities;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Identity;
using Volo.Abp.Users;

namespace BlueDental.EInvoicing;

/// <summary>
/// Yêu cầu xuất HĐ — on the patient's Hóa đơn tab, and for every customer of
/// the branch under Tài chính › Hóa đơn đỏ. Reading and keying in a request is
/// the cashier's (payment.read / payment.create); Xử lý, which sends it to
/// EasyInvoice, and Hủy yêu cầu are the accountant's (payment.finalize). From
/// there its status follows EasyInvoice (P1811). Rows are scoped to the
/// branches the caller may see.
/// </summary>
[Authorize]
public class InvoiceRequestAppService(
    IRepository<InvoiceRequest, Guid> requests,
    IRepository<Patient, Guid> patients,
    IRepository<IdentityUser, Guid> users,
    InvoiceRequestSources sources,
    ElectronicInvoiceAppService electronicInvoices,
    BranchAccessChecker branchAccess) : BlueDentalAppService, IInvoiceRequestAppService
{
    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<PagedResultDto<InvoiceRequestDto>> GetListAsync(GetInvoiceRequestListInput input)
    {
        var query = await ScopedAsync(input.PatientId, input.ClinicBranchId);
        if (input.OpenOnly)
        {
            query = query.Where(r => r.Status == InvoiceRequestStatus.Pending
                || r.Status == InvoiceRequestStatus.Cancelled);
        }
        else if (input.Status is { } status)
        {
            query = query.Where(r => r.Status == status);
        }

        var total = await AsyncExecuter.CountAsync(query);
        var rows = await AsyncExecuter.ToListAsync(query
            .OrderByDescending(r => r.RequestedAt)
            .Skip(input.SkipCount)
            .Take(input.MaxResultCount));

        return new PagedResultDto<InvoiceRequestDto>(total, await MapAsync(rows));
    }

    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<InvoiceRequestStatsDto> GetStatsAsync(GetInvoiceRequestStatsInput input)
    {
        var query = await ScopedAsync(input.PatientId, input.ClinicBranchId);
        var now = DateTimeOffset.UtcNow;
        var rows = await AsyncExecuter.ToListAsync(query.Select(r => new { r.Status, r.DueAt }));
        int Count(InvoiceRequestStatus status) => rows.Count(r => r.Status == status);

        return new InvoiceRequestStatsDto
        {
            Total = rows.Count,
            Open = rows.Count(r => r.Status is InvoiceRequestStatus.Pending or InvoiceRequestStatus.Cancelled),
            Pending = Count(InvoiceRequestStatus.Pending),
            Processing = Count(InvoiceRequestStatus.Processing),
            Issued = Count(InvoiceRequestStatus.Issued),
            Cancelled = Count(InvoiceRequestStatus.Cancelled),
            Withdrawn = Count(InvoiceRequestStatus.Withdrawn),
            // Hạn xử lý runs from the request until it is first sent.
            Overdue = rows.Count(r => r.Status == InvoiceRequestStatus.Pending && r.DueAt < now)
        };
    }

    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<InvoiceRequestDto> GetAsync(Guid id) => await MapAsync(await LoadAsync(id));

    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<List<InvoiceRequestPaymentOptionDto>> GetPaymentOptionsAsync(Guid patientId)
    {
        var patient = await patients.GetAsync(patientId);
        await branchAccess.CheckAsync(patient.BranchId);

        var open = await sources.OpenPaymentsAsync(patientId);
        var names = await sources.ServiceNamesAsync(open);
        return open.Select(p => new InvoiceRequestPaymentOptionDto
        {
            PatientPaymentId = p.Id,
            TreatmentPlanId = p.TreatmentPlanId,
            PaymentCode = p.Code,
            PaidAt = p.PaidAt,
            Amount = p.Amount,
            ServiceName = names.GetValueOrDefault(p.Id, string.Empty)
        }).ToList();
    }

    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<InvoiceRequestDraftDto> GetDraftAsync(Guid patientPaymentId)
    {
        var payment = await sources.EligiblePaymentAsync(patientPaymentId);
        await branchAccess.CheckAsync(payment.ClinicBranchId);
        var draft = DraftOf(await patients.GetAsync(payment.PatientId));
        draft.PatientPaymentId = payment.Id;
        draft.PaymentCode = payment.Code;
        draft.ServiceName = await sources.ServiceNameAsync(payment);
        draft.Amount = payment.Amount;
        return draft;
    }

    /// <summary>R-1379: the customer's details fill the form as soon as Khách hàng is picked.</summary>
    [Authorize(BlueDentalAbilityPermissions.Payment.Read)]
    public async Task<InvoiceRequestDraftDto> GetCustomerDraftAsync(Guid patientId)
    {
        var patient = await patients.GetAsync(patientId);
        await branchAccess.CheckAsync(patient.BranchId);
        return DraftOf(patient);
    }

    private static InvoiceRequestDraftDto DraftOf(Patient patient) => new()
    {
        FullName = patient.FullName,
        BirthYear = patient.DateOfBirth?.Year,
        Phone = patient.Contact?.PhoneNumber,
        NationalId = patient.NationalId,
        PersonalAddress = patient.Contact?.Address ?? patient.OldAddress,
        Email = patient.Contact?.Email
    };

    /// <summary>Whoever may print the PHIẾU THU may hand out the link it carries.</summary>
    [Authorize(BlueDentalAbilityPermissions.Payment.Create)]
    public async Task<InvoiceRequestLinkDto> GetLinkAsync(Guid patientPaymentId)
    {
        var payment = await sources.EligiblePaymentAsync(patientPaymentId);
        await branchAccess.CheckAsync(payment.ClinicBranchId);
        var link = await sources.EnsureLinkAsync(payment, GuidGenerator.Create());
        return new InvoiceRequestLinkDto
        {
            Url = sources.PublicUrlOf(link),
            ExpiresAt = link.ExpiresAt,
            SubmittedAt = link.SubmittedAt
        };
    }

    /// <summary>
    /// For a customer (Khách hàng), with one of their paid receipts — Dịch vụ
    /// and Số tiền are then the receipt's — or without, on the Dịch vụ and Số
    /// tiền typed in (BA 2026-12-08, R-1379). A receipt-less request belongs to
    /// the customer's branch.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Payment.Create)]
    public async Task<InvoiceRequestDto> CreateAsync(CreateInvoiceRequestDto input)
    {
        InvoiceRequest request;
        if (input.PatientPaymentId is { } paymentId)
        {
            var payment = await PaidReceiptAsync(paymentId, input.PatientId);
            var patient = await patients.GetAsync(payment.PatientId);
            request = InvoiceRequest.Create(
                GuidGenerator.Create(),
                payment.ClinicBranchId,
                payment.PatientId,
                payment.Id,
                payment.TreatmentPlanId,
                await sources.NextCodeAsync(payment.ClinicBranchId),
                InvoiceRequestSource.Staff,
                DetailsOf(input, PhoneOf(input, patient.Contact?.PhoneNumber), patient.FullName),
                await sources.ServiceNameAsync(payment),
                payment.Amount,
                DateTimeOffset.UtcNow);
        }
        else
        {
            var patientId = input.PatientId
                ?? throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.CustomerRequired);
            var patient = await patients.GetAsync(patientId);
            await branchAccess.CheckAsync(patient.BranchId);
            request = InvoiceRequest.Create(
                GuidGenerator.Create(),
                patient.BranchId,
                patient.Id,
                null,
                null,
                await sources.NextCodeAsync(patient.BranchId),
                InvoiceRequestSource.Staff,
                DetailsOf(input, PhoneOf(input, patient.Contact?.PhoneNumber), patient.FullName),
                input.ServiceName ?? string.Empty,
                input.Amount ?? 0m,
                DateTimeOffset.UtcNow);
        }

        await requests.InsertAsync(request, autoSave: true);
        return await MapAsync(request);
    }

    /// <summary>
    /// Chỉnh sửa (Mới / Đã hủy). A request without a receipt may be given one
    /// — of its customer and branch, paid, not requested yet — and then takes
    /// its Dịch vụ and Số tiền; otherwise its typed ones are corrected. A
    /// request never changes or loses its receipt.
    /// </summary>
    [Authorize(BlueDentalAbilityPermissions.Payment.Create)]
    public async Task<InvoiceRequestDto> UpdateAsync(Guid id, UpdateInvoiceRequestDto input)
    {
        var request = await LoadAsync(id);
        if (input.PatientPaymentId is { } paymentId && paymentId != request.PatientPaymentId)
        {
            request.EnsureCanAttachReceipt();
            var payment = await PaidReceiptAsync(paymentId, request.PatientId);
            if (payment.ClinicBranchId != request.ClinicBranchId)
            {
                throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.ReceiptOfOtherBranch);
            }

            request.AttachReceipt(
                payment.Id, payment.TreatmentPlanId, await sources.ServiceNameAsync(payment), payment.Amount);
        }
        else if (!request.HasReceipt)
        {
            request.UpdateCharge(input.ServiceName ?? string.Empty, input.Amount ?? 0m);
        }

        request.UpdateDetails(DetailsOf(input, PhoneOf(input, request.Phone), request.FullName));
        return await SaveAsync(request);
    }

    /// <summary>A phone hidden from this account comes back masked: keep <paramref name="onFile"/>.</summary>
    private static string? PhoneOf(InvoiceRequestFormDto input, string? onFile) =>
        PatientPhoneMask.IsMasked(input.Phone) ? onFile : input.Phone;

    /// <summary>
    /// A receipt staff may pick: invoiceable, in a branch the caller sees,
    /// confirmed paid (R-1379), of <paramref name="patientId"/> when given,
    /// and with no live request yet.
    /// </summary>
    private async Task<BlueDental.Billing.PatientPayment> PaidReceiptAsync(Guid patientPaymentId, Guid? patientId)
    {
        var payment = await sources.EligiblePaymentAsync(patientPaymentId);
        await branchAccess.CheckAsync(payment.ClinicBranchId);
        if (patientId is { } customer && customer != payment.PatientId)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.ReceiptOfOtherPatient);
        }

        if (!payment.IsCompleted)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.ReceiptNotPaid);
        }

        await sources.EnsureNoLiveRequestAsync(payment.Id);
        return payment;
    }

    [Authorize(BlueDentalAbilityPermissions.Payment.Finalize)]
    public async Task<InvoiceRequestDto> ProcessAsync(Guid id)
    {
        var request = await LoadAsync(id);
        if (!request.NeedsAction)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.InvalidTransition);
        }

        var patient = await patients.GetAsync(request.PatientId);
        var buyer = BuyerOf(request, patient);
        if (request.PatientPaymentId is { } paymentId)
        {
            await electronicInvoices.SendForRequestAsync(paymentId, buyer);
        }
        else
        {
            await electronicInvoices.SendForTypedRequestAsync(request, buyer);
        }

        // The send moved it to Chờ xử lý already (same unit of work); this
        // only covers a request the invoice row could not link to.
        if (request.NeedsAction)
        {
            request.Process(CurrentUser.GetId(), Clock.Now);
        }

        return await SaveAsync(request);
    }

    [Authorize(BlueDentalAbilityPermissions.Payment.Finalize)]
    public async Task<InvoiceRequestDto> WithdrawAsync(Guid id, InvoiceRequestReasonDto input)
    {
        var request = await LoadAsync(id);
        request.Withdraw(input.Reason);
        return await SaveAsync(request);
    }

    /// <summary>
    /// Who the invoice is made out to (P1811, BA 2026-11-18): a company under
    /// its tax code and address; a person under their CCCD as Mã số thuế, so
    /// it must be the 12-digit one, with their address — or the one on file —
    /// since EasyInvoice refuses a tax code without one.
    /// </summary>
    private static InvoiceBuyer BuyerOf(InvoiceRequest request, Patient patient)
    {
        var taxCode = request.IsCompany ? request.TaxCode : request.NationalId;
        if (request.IsCompany)
        {
            if (taxCode == null || !BuyerTaxCode.IsValid(taxCode))
            {
                throw new BusinessException(BlueDentalDomainErrorCodes.EInvoicing.InvalidBuyerTaxCode)
                    .WithData(EasyInvoiceRefusal.FieldKey, "taxCode");
            }
        }
        else if (taxCode == null || taxCode.Length != 12 || !BuyerTaxCode.IsValid(taxCode))
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.NationalIdNotTaxCode);
        }

        var address = request.IsCompany
            ? Blank(request.CompanyAddress)
            : Blank(request.PersonalAddress) ?? Blank(patient.Contact?.Address) ?? Blank(patient.OldAddress);
        if (address == null)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.InvoiceRequest.AddressRequired);
        }

        return new InvoiceBuyer(
            request.FullName,
            request.IsCompany ? request.CompanyName : null,
            taxCode,
            address,
            Blank(request.Phone),
            Blank(request.Email),
            request.NationalId);
    }

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>A Công ty request does not ask the name: it keeps <paramref name="nameOnFile"/>.</summary>
    internal static InvoiceRequestDetails DetailsOf(InvoiceRequestFormDto input, string? phone, string nameOnFile) => new(
        input.IsCompany,
        input.IsCompany ? nameOnFile : input.FullName,
        input.BirthYear, phone, input.NationalId, input.PersonalAddress,
        input.CompanyName, input.TaxCode, input.CompanyAddress, input.Email, input.WantsPaperInvoice);

    private async Task<IQueryable<InvoiceRequest>> ScopedAsync(Guid? patientId, Guid? clinicBranchId)
    {
        var branches = await branchAccess.ResolveFilterAsync(clinicBranchId);
        var query = await requests.GetQueryableAsync();
        if (branches.Count > 0)
        {
            query = query.Where(r => branches.Contains(r.ClinicBranchId));
        }

        return patientId is { } id ? query.Where(r => r.PatientId == id) : query;
    }

    private async Task<InvoiceRequest> LoadAsync(Guid id)
    {
        var request = await requests.FindAsync(id) ?? throw new EntityNotFoundException(typeof(InvoiceRequest), id);
        await branchAccess.CheckAsync(request.ClinicBranchId);
        return request;
    }

    private async Task<InvoiceRequestDto> SaveAsync(InvoiceRequest request)
    {
        await requests.UpdateAsync(request, autoSave: true);
        return await MapAsync(request);
    }

    private async Task<InvoiceRequestDto> MapAsync(InvoiceRequest request) => (await MapAsync([request]))[0];

    private async Task<List<InvoiceRequestDto>> MapAsync(IReadOnlyCollection<InvoiceRequest> rows)
    {
        var userIds = rows.SelectMany(r => new[] { r.AssigneeId, r.Source == InvoiceRequestSource.Staff ? r.CreatorId : null })
            .OfType<Guid>().Distinct().ToList();
        var names = (await users.GetListAsync(u => userIds.Contains(u.Id)))
            .ToDictionary(u => u.Id, DisplayName);

        var paymentCodes = await sources.PaymentCodesAsync(rows.Select(r => r.PatientPaymentId).OfType<Guid>().Distinct().ToList());
        var patientIds = rows.Select(r => r.PatientId).Distinct().ToList();
        var patientsById = (await patients.GetListAsync(p => patientIds.Contains(p.Id)))
            .ToDictionary(p => p.Id);

        return rows.Select(r => new InvoiceRequestDto
        {
            Id = r.Id,
            ClinicBranchId = r.ClinicBranchId,
            PatientId = r.PatientId,
            PatientPaymentId = r.PatientPaymentId,
            TreatmentPlanId = r.TreatmentPlanId,
            Code = r.Code,
            Source = r.Source,
            RequesterName = r.Source == InvoiceRequestSource.Staff && r.CreatorId is { } creator
                ? names.GetValueOrDefault(creator)
                : null,
            PatientCode = patientsById.GetValueOrDefault(r.PatientId)?.PatientCode ?? string.Empty,
            PatientName = patientsById.GetValueOrDefault(r.PatientId)?.FullName ?? string.Empty,
            PaymentCode = r.PatientPaymentId is { } paymentId ? paymentCodes.GetValueOrDefault(paymentId, string.Empty) : string.Empty,
            FullName = r.FullName,
            BirthYear = r.BirthYear,
            Phone = r.Phone,
            NationalId = r.NationalId,
            PersonalAddress = r.PersonalAddress,
            CompanyName = r.CompanyName,
            TaxCode = r.TaxCode,
            CompanyAddress = r.CompanyAddress,
            Email = r.Email,
            WantsPaperInvoice = r.WantsPaperInvoice,
            IsCompany = r.IsCompany,
            ServiceName = r.ServiceName,
            Amount = r.Amount,
            RequestedAt = r.RequestedAt,
            DueAt = r.DueAt,
            Status = r.Status,
            AssigneeId = r.AssigneeId,
            AssigneeName = r.AssigneeId is { } assignee ? names.GetValueOrDefault(assignee) : null,
            ProcessedAt = r.ProcessedAt,
            CompletedAt = r.CompletedAt,
            InvoiceNo = r.InvoiceNo,
            Reason = r.Reason
        }).ToList();
    }

    private static string DisplayName(IdentityUser user)
    {
        var fullName = string.Join(" ", new[] { user.Surname, user.Name }.Where(x => !string.IsNullOrWhiteSpace(x)));
        return string.IsNullOrWhiteSpace(fullName) ? user.UserName : fullName;
    }
}

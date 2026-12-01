using AutoMapper;
using BlueDental.Appointments;
using BlueDental.Billing;
using BlueDental.Catalogs;
using BlueDental.CustomerCare;
using BlueDental.FileManagement;
using BlueDental.Inventory;
using BlueDental.Labo;
using BlueDental.Notifications;
using BlueDental.Organizations;
using BlueDental.PatientManagement;
using BlueDental.TreatmentManagement;

namespace BlueDental;

public class BlueDentalApplicationAutoMapperProfile : Profile
{
    public BlueDentalApplicationAutoMapperProfile()
    {
        /* Organizations */
        CreateMap<ClinicBranch, ClinicBranchDto>()
            .ForMember(d => d.UsageStartTime, o => o.MapFrom(s => s.UsageStartTime.HasValue ? s.UsageStartTime.Value.ToString("HH:mm") : null))
            .ForMember(d => d.UsageEndTime, o => o.MapFrom(s => s.UsageEndTime.HasValue ? s.UsageEndTime.Value.ToString("HH:mm") : null));
        CreateMap<Department, DepartmentDto>();

        /* Catalogs */
        CreateMap<DentalProcedure, DentalProcedureDto>();
        CreateMap<InsurancePlan, InsurancePlanDto>();
        CreateMap<Medication, MedicationDto>();
        CreateMap<PatientSource, PatientSourceDto>();
        CreateMap<Occupation, OccupationDto>();
        // The QR bytes are served by the API, so the DTO carries the address
        // rather than the blob name. The version keeps a replaced QR from being
        // served out of the browser cache.
        CreateMap<PaymentAccount, PaymentAccountDto>()
            .ForMember(dto => dto.QrImageUrl, options => options.MapFrom(account =>
                account.QrImageBlobName == null
                    ? null
                    : $"/api/v1/app/payment-accounts/{account.Id}/qr-image?v=" +
                      (account.LastModificationTime ?? account.CreationTime).Ticks));
        CreateMap<PatientTag, PatientTagDto>();
        CreateMap<Diagnosis, DiagnosisDto>();
        CreateMap<MedicationType, MedicationTypeDto>();
        CreateMap<ConsultingData, ConsultingDataDto>();
        CreateMap<MedicalHistoryType, MedicalHistoryTypeDto>();
        CreateMap<PrescriptionTemplate, PrescriptionTemplateDto>();
        CreateMap<MedicalRecordTemplate, MedicalRecordTemplateDto>();

        // Labo catalogs
        CreateMap<Labo.LaboSupplier, Labo.LaboSupplierDto>();
        CreateMap<Labo.LaboMaterial, Labo.LaboMaterialDto>();

        /* Patient Management */
        CreateMap<Patient, PatientDto>()
            .ForMember(d => d.PhoneNumber, opt => opt.MapFrom(s => s.Contact.PhoneNumber))
            .ForMember(d => d.Email, opt => opt.MapFrom(s => s.Contact.Email));

        /* Appointments */
        CreateMap<Appointment, AppointmentDto>()
            .ForMember(d => d.SlotStart, opt => opt.MapFrom(s => s.Slot.Start))
            .ForMember(d => d.SlotEnd, opt => opt.MapFrom(s => s.Slot.End))
            .ForMember(d => d.PatientCode, opt => opt.Ignore())
            .ForMember(d => d.DentistName, opt => opt.Ignore())
            .ForMember(d => d.ProcedureName, opt => opt.Ignore())
            .ForMember(d => d.FollowUpAt, opt => opt.Ignore());

        CreateMap<AppointmentChangeLog, AppointmentChangeLogDto>()
            .ForMember(d => d.ChangedFields, opt => opt.Ignore())
            .ForMember(d => d.Before, opt => opt.Ignore())
            .ForMember(d => d.After, opt => opt.Ignore())
            .ForMember(d => d.Diff, opt => opt.Ignore());
        CreateMap<AppointmentSnapshot, AppointmentSnapshotDto>();

        /* Treatment Management */
        CreateMap<TreatmentPlan, TreatmentPlanDto>()
            .ForMember(d => d.PatientName, opt => opt.Ignore())
            .ForMember(d => d.DentistName, opt => opt.Ignore());

        /* Billing */
        CreateMap<Invoice, InvoiceDto>()
            .ForMember(d => d.SubTotal, opt => opt.MapFrom(s => s.SubTotal.Amount))
            .ForMember(d => d.TaxAmount, opt => opt.MapFrom(s => s.TaxAmount.Amount))
            .ForMember(d => d.DiscountAmount, opt => opt.MapFrom(s => s.DiscountAmount.Amount))
            .ForMember(d => d.TotalAmount, opt => opt.MapFrom(s => s.TotalAmount.Amount))
            .ForMember(d => d.PaidAmount, opt => opt.MapFrom(s => s.PaidAmount.Amount))
            .ForMember(d => d.BalanceDue, opt => opt.MapFrom(s => s.BalanceDue.Amount))
            .ForMember(d => d.Currency, opt => opt.MapFrom(s => s.SubTotal.Currency))
            .ForMember(d => d.PatientName, opt => opt.Ignore());

        CreateMap<InsuranceClaim, InsuranceClaimDto>()
            .ForMember(d => d.ClaimedAmount, opt => opt.MapFrom(s => s.ClaimedAmount.Amount))
            .ForMember(d => d.ApprovedAmount, opt => opt.MapFrom(s => s.ApprovedAmount != null ? s.ApprovedAmount.Amount : (decimal?)null));

        /* Inventory */
        CreateMap<InventoryItem, InventoryItemDto>();
        // MaterialAllocation is mapped by hand in its app service: the
        // department name lives on another aggregate, and each line carries the
        // name it was issued under rather than the material's name today.

        /* Notifications */
        CreateMap<Notification, NotificationDto>();
        CreateMap<Tools.MessageTemplate, SmsTemplateDto>();
        CreateMap<ClinicConfigure, ClinicConfigureDto>();

        /* Labo */
        // The due tags, Hết hạn bảo hành and the names are read by the app
        // service against today's clinic date and the other aggregates.
        CreateMap<LaboOrder, LaboOrderDto>()
            .ForMember(d => d.PatientName, opt => opt.Ignore())
            .ForMember(d => d.IsOverdue, opt => opt.Ignore())
            .ForMember(d => d.IsAwaitingReturn, opt => opt.Ignore())
            .ForMember(d => d.IsWarrantyExpired, opt => opt.Ignore())
            .ForMember(d => d.SlipWarranty, opt => opt.Ignore())
            .ForMember(d => d.Images, opt => opt.Ignore())
            .ForMember(d => d.FinishLineNames, opt => opt.Ignore());
        CreateMap<LaboOrderTooth, LaboOrderToothDto>()
            .ForMember(d => d.IsWarrantyExpired, opt => opt.Ignore())
            .ForMember(d => d.ReturnCount, opt => opt.Ignore())
            .ForMember(d => d.FinishLineName, opt => opt.Ignore())
            .ForMember(d => d.RhythmName, opt => opt.Ignore())
            .ForMember(d => d.BiteName, opt => opt.Ignore())
            .ForMember(d => d.FinishLineNames, opt => opt.Ignore());
        CreateMap<LaboShadeZones, LaboShadeZonesDto>();
        CreateMap<LaboExtraForm, LaboExtraFormDto>();
        CreateMap<LaboExtraFormEntry, LaboExtraFormEntryDto>();
        CreateMap<LaboFormBlock, LaboFormBlockDto>();
        CreateMap<LaboToothRestoration, LaboOrderToothRestorationDto>()
            .ForMember(d => d.MaterialName, opt => opt.Ignore())
            .ForMember(d => d.GroupName, opt => opt.Ignore());
        CreateMap<LaboToothSurface, LaboOrderToothSurfaceDto>()
            .ForMember(d => d.FinishLineName, opt => opt.Ignore());
        CreateMap<LaboOrderRound, LaboOrderRoundDto>()
            .ForMember(d => d.ReceiverName, opt => opt.Ignore());
        CreateMap<LaboRoundToothResult, LaboRoundToothResultDto>()
            .ForMember(d => d.FaultSurfaces, o => o.MapFrom(s => s.Faults.ToList()));

        /* Customer Care */
        CreateMap<CareRecord, CareRecordDto>()
            .ForMember(d => d.PatientName, opt => opt.Ignore());

        /* File Management */
        CreateMap<FileAttachment, FileAttachmentDto>();

        /* Queue */
        CreateMap<Queue.QueueTicket, Queue.QueueTicketDto>()
            .ForMember(d => d.PatientName, opt => opt.Ignore())
            .ForMember(d => d.DentistName, opt => opt.Ignore())
            .ForMember(d => d.CounterName, opt => opt.Ignore());
        CreateMap<Queue.QueueTicket, Queue.QueueDisplayDto>()
            .ForMember(d => d.CounterName, opt => opt.Ignore());
        CreateMap<Queue.ServiceCounter, Queue.ServiceCounterDto>()
            .ForMember(d => d.DentistName, o => o.Ignore())
            .ForMember(d => d.LastIssuedNumber, o => o.Ignore())
            .ForMember(d => d.InQueueCount, o => o.Ignore());
    }
}

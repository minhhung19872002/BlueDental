using BlueDental.Appointments;
using BlueDental.Billing;
using BlueDental.Catalogs;
using BlueDental.ClinicIntegration;
using BlueDental.CustomerCare;
using BlueDental.EInvoicing;
using BlueDental.FileManagement;
using BlueDental.Imaging;
using BlueDental.Finance;
using BlueDental.Inventory;
using BlueDental.Labo;
using BlueDental.Notifications;
using BlueDental.Operations;
using BlueDental.Organizations;
using BlueDental.PatientManagement;
using BlueDental.Promotions;
using BlueDental.Timekeeping;
using BlueDental.Queue;
using BlueDental.Tools;
using BlueDental.TreatmentManagement;
using BlueDental.Zalo;
using System;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata;
using Volo.Abp.AuditLogging.EntityFrameworkCore;
using Volo.Abp.BackgroundJobs.EntityFrameworkCore;
using Volo.Abp.Data;
using Volo.Abp.DependencyInjection;
using Volo.Abp.EntityFrameworkCore;
using Volo.Abp.FeatureManagement.EntityFrameworkCore;
using Volo.Abp.Identity;
using Volo.Abp.Identity.EntityFrameworkCore;
using Volo.Abp.OpenIddict.EntityFrameworkCore;
using Volo.Abp.PermissionManagement.EntityFrameworkCore;
using Volo.Abp.SettingManagement.EntityFrameworkCore;

namespace BlueDental.EntityFrameworkCore;

[ReplaceDbContext(typeof(IIdentityDbContext))]
[ConnectionStringName("Default")]
public class BlueDentalDbContext :
    AbpDbContext<BlueDentalDbContext>,
    IIdentityDbContext
{
    // ABP Identity
    public DbSet<IdentityUser> Users { get; set; }
    public DbSet<IdentityRole> Roles { get; set; }
    public DbSet<IdentityClaimType> ClaimTypes { get; set; }
    public DbSet<OrganizationUnit> OrganizationUnits { get; set; }
    public DbSet<IdentitySecurityLog> SecurityLogs { get; set; }
    public DbSet<IdentityLinkUser> LinkUsers { get; set; }
    public DbSet<IdentityUserDelegation> UserDelegations { get; set; }
    public DbSet<IdentitySession> Sessions { get; set; }

    // Organizations
    public DbSet<ClinicBranch> ClinicBranches { get; set; }
    public DbSet<Department> Departments { get; set; }
    public DbSet<StaffBranchAssignment> StaffBranchAssignments { get; set; }
    public DbSet<BranchManagerAssignment> BranchManagerAssignments { get; set; }

    // Catalogs
    public DbSet<DentalProcedure> DentalProcedures { get; set; }
    public DbSet<InsurancePlan> InsurancePlans { get; set; }
    public DbSet<Medication> Medications { get; set; }
    public DbSet<PatientSource> PatientSources { get; set; }
    public DbSet<Occupation> Occupations { get; set; }
    public DbSet<PaymentAccount> PaymentAccounts { get; set; }
    public DbSet<PatientTag> PatientTags { get; set; }
    public DbSet<Diagnosis> Diagnoses { get; set; }
    public DbSet<MedicationType> MedicationTypes { get; set; }
    public DbSet<ConsultingData> ConsultingDataItems { get; set; }
    public DbSet<MedicalHistoryType> MedicalHistoryTypes { get; set; }
    public DbSet<PrescriptionTemplate> PrescriptionTemplates { get; set; }
    public DbSet<MedicalRecordTemplate> MedicalRecordTemplates { get; set; }
    public DbSet<Taxonomy> Taxonomies { get; set; }
    public DbSet<CatalogEntry> CatalogEntries { get; set; }
    public DbSet<CatalogServiceConfig> CatalogServiceConfigs { get; set; }
    public DbSet<CatalogServiceStage> CatalogServiceStages { get; set; }
    public DbSet<CatalogMedicine> CatalogMedicines { get; set; }
    public DbSet<CatalogRestoration> CatalogRestorations { get; set; }
    public DbSet<PrescriptionTemplateLine> PrescriptionTemplateLines { get; set; }
    public DbSet<CatalogComboItem> CatalogComboItems { get; set; }

    // Patient Management
    public DbSet<Patient> Patients { get; set; }
    public DbSet<PatientImage> PatientImages { get; set; }
    public DbSet<PatientImageFolder> PatientImageFolders { get; set; }
    public DbSet<PatientMedicalRecord> PatientMedicalRecords { get; set; }
    public DbSet<MedicalRecordSet> MedicalRecordSets { get; set; }
    public DbSet<MedicalRecordDrawingTemplate> MedicalRecordDrawingTemplates { get; set; }
    public DbSet<MedicalRecordProcedureStepTemplate> MedicalRecordProcedureStepTemplates { get; set; }

    // Appointments
    public DbSet<Appointment> Appointments { get; set; }
    public DbSet<AppointmentChangeLog> AppointmentChangeLogs { get; set; }
    public DbSet<AppointmentSeries> AppointmentSeries { get; set; }

    // Treatment Management
    public DbSet<TreatmentPlan> TreatmentPlans { get; set; }
    public DbSet<TreatmentPlanVoucher> TreatmentPlanVouchers { get; set; }
    public DbSet<ServiceWarrantyCard> ServiceWarrantyCards { get; set; }
    public DbSet<WarrantyCardSequence> WarrantyCardSequences { get; set; }
    public DbSet<TreatmentRecord> TreatmentRecords { get; set; }
    public DbSet<Prescription> Prescriptions { get; set; }
    public DbSet<DiagnosticRecord> DiagnosticRecords { get; set; }
    public DbSet<ConsultationRecord> ConsultationRecords { get; set; }
    public DbSet<PatientDiagnosis> PatientDiagnoses { get; set; }
    public DbSet<TreatmentStage> TreatmentStages { get; set; }
    public DbSet<TreatmentStageChangeLog> TreatmentStageChangeLogs { get; set; }
    public DbSet<PatientReExamination> PatientReExaminations { get; set; }
    public DbSet<PatientAdvise> PatientAdvises { get; set; }
    public DbSet<PatientQuote> PatientQuotes { get; set; }
    public DbSet<AdviseGroup> AdviseGroups { get; set; }

    // Timekeeping
    public DbSet<TimeKeepingRecord> TimeKeepingRecords { get; set; }
    public DbSet<WorkScheduleChangeLog> WorkScheduleChangeLogs { get; set; }

    // Finance
    public DbSet<SalesEntry> SalesEntries { get; set; }
    public DbSet<CashflowCategory> CashflowCategories { get; set; }
    public DbSet<CashflowEntry> CashflowEntries { get; set; }

    // Promotions
    public DbSet<Voucher> Vouchers { get; set; }

    // Mối quan hệ / Hồ sơ nhóm
    public DbSet<PatientManagement.PatientRelationship> PatientRelationships { get; set; }
    public DbSet<PatientManagement.PatientGroup> PatientGroups { get; set; }

    // Billing
    public DbSet<Invoice> Invoices { get; set; }
    public DbSet<InsuranceClaim> InsuranceClaims { get; set; }
    public DbSet<PatientPayment> PatientPayments { get; set; }

    // Inventory
    public DbSet<InventoryItem> InventoryItems { get; set; }
    public DbSet<MaterialAllocation> MaterialAllocations { get; set; }

    // Notifications
    public DbSet<Notification> Notifications { get; set; }
    public DbSet<ClinicConfigure> ClinicConfigures { get; set; }

    // File Management
    public DbSet<FileAttachment> FileAttachments { get; set; }

    // Labo
    public DbSet<LaboOrder> LaboOrders { get; set; }
    public DbSet<LaboSupplier> LaboSuppliers { get; set; }
    public DbSet<LaboMaterial> LaboMaterials { get; set; }
    public DbSet<LaboFormTemplate> LaboFormTemplates { get; set; }

    // Staff — Chế tài nhân viên
    public DbSet<Staff.StaffPenalty> StaffPenalties { get; set; }
    public DbSet<Staff.StaffViolationType> StaffViolationTypes { get; set; }

    // Marketing — Ticket (F-55)
    public DbSet<Marketing.Ticket> MarketingTickets { get; set; }
    public DbSet<Marketing.TicketActivity> MarketingTicketActivities { get; set; }
    public DbSet<Marketing.TicketTag> MarketingTicketTags { get; set; }
    public DbSet<Marketing.TicketImportFile> MarketingTicketImportFiles { get; set; }

    // Staff — Bảng lương
    public DbSet<Staff.StaffCompensation> StaffCompensations { get; set; }
    public DbSet<Staff.PayrollPeriod> PayrollPeriods { get; set; }

    // Staff — Sơ đồ tổ chức
    public DbSet<Staff.OrgUnit> OrgUnits { get; set; }
    public DbSet<Staff.OrgUnitMember> OrgUnitMembers { get; set; }
    public DbSet<Staff.OrgUnitChangeLog> OrgUnitChangeLogs { get; set; }

    // Customer Care
    public DbSet<CareRecord> CareRecords { get; set; }
    public DbSet<CareContactLog> CareContactLogs { get; set; }

    // Operations
    public DbSet<OperationCategory> OperationCategories { get; set; }
    public DbSet<OperationArticle> OperationArticles { get; set; }
    public DbSet<RichTextImage> RichTextImages { get; set; }
    public DbSet<OperationsArticle> OperationsArticles { get; set; }
    public DbSet<OperationsTask> OperationsTasks { get; set; }

    // Queue
    public DbSet<QueueTicket> QueueTickets { get; set; }
    public DbSet<ServiceCounter> ServiceCounters { get; set; }

    // Tools
    public DbSet<CallConfiguration> CallConfigurations { get; set; }
    public DbSet<CallAssignment> CallAssignments { get; set; }
    public DbSet<CallLog> CallLogs { get; set; }
    public DbSet<MessageTemplate> MessageTemplates { get; set; }
    public DbSet<MessageLog> MessageLogs { get; set; }
    public DbSet<MessageSendBatch> MessageSendBatches { get; set; }
    public DbSet<StaffNotes.StaffNote> StaffNotes { get; set; }

    // Clinic integration
    public DbSet<ClinicConnection> ClinicConnections { get; set; }
    public DbSet<ServiceCatalogSyncState> ServiceCatalogSyncStates { get; set; }
    public DbSet<IntegrationCallLog> IntegrationCallLogs { get; set; }

    // Zalo OA
    public DbSet<ZaloOaConnection> ZaloOaConnections { get; set; }
    public DbSet<ZaloInbox.ZaloConversation> ZaloConversations { get; set; }
    public DbSet<ZaloInbox.ZaloChatMessage> ZaloChatMessages { get; set; }
    public DbSet<CareNote> CareNotes { get; set; }

    // E-invoicing
    public DbSet<ElectronicInvoice> ElectronicInvoices { get; set; }
    public DbSet<EInvoiceProviderConfig> EInvoiceProviderConfigs { get; set; }
    public DbSet<InvoiceRequest> InvoiceRequests { get; set; }
    public DbSet<InvoiceRequestLink> InvoiceRequestLinks { get; set; }
    public DbSet<ReceiptSigningSession> ReceiptSigningSessions { get; set; }
    public DbSet<SigningDevice> SigningDevices { get; set; }
    public DbSet<XrayDevice> XrayDevices { get; set; }
    public DbSet<XrayInboxItem> XrayInboxItems { get; set; }
    public DbSet<AccountantSignature> AccountantSignatures { get; set; }
    public DbSet<AccountantSignatureChange> AccountantSignatureChanges { get; set; }
    public DbSet<PaymentReceiptLog> PaymentReceiptLogs { get; set; }
    public DbSet<Chat.ChatConversation> ChatConversations { get; set; }
    public DbSet<Chat.ChatMember> ChatMembers { get; set; }
    public DbSet<Chat.ChatMessage> ChatMessages { get; set; }
    public DbSet<Chat.ChatAttachment> ChatAttachments { get; set; }
    public DbSet<Chat.ChatMessageRevision> ChatMessageRevisions { get; set; }

    public BlueDentalDbContext(DbContextOptions<BlueDentalDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.ConfigurePermissionManagement();
        builder.ConfigureSettingManagement();
        builder.ConfigureBackgroundJobs();
        builder.ConfigureAuditLogging();
        builder.ConfigureIdentity();
        builder.ConfigureOpenIddict();
        builder.ConfigureFeatureManagement();

        builder.ConfigureBlueDental();
    }

    /// <summary>On unless a caller turns it off: see <see cref="ISettleable"/>.</summary>
    protected bool IsSettleableFilterEnabled => DataFilter?.IsEnabled<ISettleable>() ?? false;

    protected override bool ShouldFilterEntity<TEntity>(IMutableEntityType entityType)
    {
        return typeof(ISettleable).IsAssignableFrom(typeof(TEntity))
            || base.ShouldFilterEntity<TEntity>(entityType);
    }

    protected override Expression<Func<TEntity, bool>>? CreateFilterExpression<TEntity>(ModelBuilder modelBuilder)
    {
        var expression = base.CreateFilterExpression<TEntity>(modelBuilder);
        if (!typeof(ISettleable).IsAssignableFrom(typeof(TEntity)))
        {
            return expression;
        }

        Expression<Func<TEntity, bool>> settled = e =>
            !IsSettleableFilterEnabled
            || EF.Property<PatientPaymentStatus>(e, nameof(ISettleable.Status)) == PatientPaymentStatus.Completed;

        return expression == null ? settled : QueryFilterExpressionHelper.CombineExpressions(expression, settled);
    }

    /// <summary>
    /// Set by the old-system import (F-61) while it adds tens of thousands of
    /// rows. ABP queues one "created" event per added entity and, when the unit
    /// of work completes, folds every queued event against all earlier ones
    /// (<c>UnitOfWork.GetEventsRecords</c>, O(n²)): 5 000 patients spent minutes
    /// there. Nothing listens to those events for imported rows, so the import
    /// skips queuing them; audit concepts (creator, creation time) still apply.
    /// </summary>
    public bool SkipEntityCreatedEvents { get; set; }

    protected override void PublishEventsForTrackedEntity(EntityEntry entry)
    {
        if (SkipEntityCreatedEvents && entry.State == EntityState.Added)
        {
            ApplyAbpConceptsForAddedEntity(entry);
            return;
        }

        base.PublishEventsForTrackedEntity(entry);
    }
}

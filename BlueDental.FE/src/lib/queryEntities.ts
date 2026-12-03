import { partialMatchKey, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { branchInfoKeys } from "@/hooks/useBranchInfo";
import { catalogOptionKeys } from "@/hooks/useCatalogOptions";
import { laboPickerKeys } from "@/hooks/useLaboPickers";
import { patientDesignatedDentistKeys } from "@/hooks/usePatientDesignatedDentist";
import { patientRelationKeys } from "@/hooks/usePatientFamily";
import { patientOptionKeys } from "@/hooks/usePatientOptions";
import { patientTagOptionKeys } from "@/hooks/usePatientTagOptions";
import { paymentAccountOptionKeys } from "@/hooks/usePaymentAccountOptions";
import { serviceGroupOptionKeys } from "@/hooks/useServiceGroupOptions";
import { staffOptionKeys } from "@/hooks/useStaffOptions";
import type { appointmentHistoryKeys } from "@/features/appointments/api/appointmentHistoryQueries";
import type { appointmentKeys } from "@/features/appointments/api/appointmentQueries";
import type { paymentLedgerKeys } from "@/features/billing/api/paymentLedgerApi";
import type { paymentReceiptKeys } from "@/features/billing/api/paymentReceiptApi";
import type { careKeys } from "@/features/cskh/api/careApi";
import type { laboMaterialKeys, laboSupplierKeys } from "@/features/labo/api/laboCatalogApi";
import type { laboCatalogKeys } from "@/features/labo/api/laboCatalogListApi";
import type { laboFormTemplateKeys } from "@/features/labo/api/laboFormTemplateApi";
import type { branchManagerKeys } from "@/features/organizations/api/branchManagerQueries";
import type { invoiceRequestKeys } from "@/features/patient-management/api/invoiceRequestApi";
import type { patientImageKeys } from "@/features/patient-management/api/patientImageApi";
import type { recordSetKeys } from "@/features/patient-management/api/medicalRecordSetApi";
import type { patientKeys } from "@/features/patient-management/api/patientQueries";
import type { arrivalCallKeys } from "@/features/reception/api/arrivalCallQueries";
import type { clinicReportKeys } from "@/features/report/api/clinicReportApi";
import type { financeKeys } from "@/features/report/api/financeApi";
import type { staffKeys } from "@/features/staff/api/staffQueries";
import type { patientTagKeys } from "@/features/taxonomy/api/patientTagApi";
import type { paymentAccountKeys } from "@/features/taxonomy/api/paymentAccountApi";
import type { taxonomyKeys } from "@/features/taxonomy/api/taxonomyApi";
import type { consultingKeys } from "@/features/treatment-management/api/consultingQueries";
import type { eInvoiceKeys } from "@/features/treatment-management/api/eInvoiceApi";
import type { stageKeys } from "@/features/treatment-management/api/stageApi";
import type { treatmentKeys } from "@/features/treatment-management/api/treatmentPlanApi";
import type { voucherKeys } from "@/features/voucher/api/voucherApi";

/**
 * Which cached queries read which backend data.
 *
 * The client keeps data for five minutes, and one record is often read by
 * several screens under different keys. A write names the entities it changed
 * (`meta.invalidates`) and every reader listed here is invalidated, rather than
 * each writer remembering every other screen's key.
 *
 * Shared hooks' roots are imported. A feature's root is written out and checked
 * against its key factory at compile time only: a runtime import would pull
 * every feature's API into the entry chunk and loop back through the features
 * that import this file.
 */

/** A feature factory's `all`, so a key renamed there fails to compile here. */
type RootOf<Factory extends { all: QueryKey }> = Factory["all"];

const PATIENT_TREATMENTS = ["patient-treatments"] satisfies RootOf<typeof treatmentKeys>;
/** The patient list's rows carry a rollup of treatments, money and visits. */
const PATIENT_LISTS = ["patients", "list"] satisfies ReturnType<(typeof patientKeys)["lists"]>;
const CLINIC_REPORTS = ["clinic-reports"] satisfies RootOf<typeof clinicReportKeys>;
const LABO_CATALOG = ["labo-catalog"] satisfies RootOf<typeof laboCatalogKeys>;
const LABO_MATERIALS = ["labo-materials"] satisfies RootOf<typeof laboMaterialKeys>;
const CURRENT_USER = ["auth", "current-user"];
const INVOICE_REQUESTS = ["invoice-requests"] satisfies RootOf<typeof invoiceRequestKeys>;
/**
 * Bộ hồ sơ bệnh án lists the patient's slips with their status: whether a slip
 * is still "chưa điều trị" decides if it may leave or change set.
 */
const RECORD_SETS = ["medical-record-sets"] satisfies RootOf<typeof recordSetKeys>;

export const ENTITY_QUERY_ROOTS = {
  catalog: [
    ["taxonomy"] satisfies RootOf<typeof taxonomyKeys>,
    catalogOptionKeys.all,
    serviceGroupOptionKeys.all,
  ],
  paymentAccount: [
    ["payment-accounts"] satisfies RootOf<typeof paymentAccountKeys>,
    paymentAccountOptionKeys.all,
  ],
  patientTag: [
    ["patient-tags"] satisfies RootOf<typeof patientTagKeys>,
    patientTagOptionKeys.all,
  ],
  patient: [
    ["patients"] satisfies RootOf<typeof patientKeys>,
    patientOptionKeys.all,
    // Tiếp nhận cards print the patient's name, birth year and tags.
    ["receptions"],
    // A save on a shared number writes its "Là … của …" link (P2710_02).
    patientRelationKeys.all,
    // Bác sĩ chỉ định — the appointment editor's default doctor (F-99).
    patientDesignatedDentistKeys.all,
  ],
  appointment: [
    ["appointments"] satisfies RootOf<typeof appointmentKeys>,
    // Tiếp nhận reads the same appointments under keys of its own.
    ["receptions"],
    ["receptionMetrics"],
    // The floating "Đã đến" panel lists the arrived visits.
    ["arrival-calls"] satisfies RootOf<typeof arrivalCallKeys>,
    // Next appointment and last visit.
    PATIENT_LISTS,
    // Every status change is logged.
    ["appointment-history"] satisfies RootOf<typeof appointmentHistoryKeys>,
    // Nhắc lịch hẹn / Đặt lịch không đến / Lịch hẹn hủy read the booking's status;
    // "Hẹn lại - Chưa chốt ngày" files a task there.
    ["care-records"] satisfies RootOf<typeof careKeys>,
  ],
  treatment: [
    PATIENT_TREATMENTS,
    ["treatment-stages"] satisfies RootOf<typeof stageKeys>,
    ["consulting"] satisfies RootOf<typeof consultingKeys>,
    PATIENT_LISTS,
    // Báo cáo lists the service lines themselves.
    CLINIC_REPORTS,
    RECORD_SETS,
  ],
  // Opening a slip burns a use on each voucher it carries (BA item 24), so the
  // voucher list's "Lượt dùng" and the consulting sheet's picker both re-read.
  voucher: [["vouchers"] satisfies RootOf<typeof voucherKeys>],
  treatmentStage: [
    ["treatment-stages"] satisfies RootOf<typeof stageKeys>,
    // The treatment table reads a line's stage count and note off the slip.
    PATIENT_TREATMENTS,
    PATIENT_LISTS,
    // "Tiếp tục công đoạn" opens the day's Sau điều trị CSKH task.
    ["care-records"] satisfies RootOf<typeof careKeys>,
    // Starting a stage starts the slip: it reads "Đang điều trị" from then on.
    RECORD_SETS,
  ],
  payment: [
    PATIENT_TREATMENTS,
    PATIENT_LISTS,
    // Also the dashboard's revenue bars.
    CLINIC_REPORTS,
    ["finance"] satisfies RootOf<typeof financeKeys>,
    ["care-records"] satisfies RootOf<typeof careKeys>,
    // A receipt change may affect the e-invoice state for that receipt.
    ["e-invoices"] satisfies RootOf<typeof eInvoiceKeys>,
    // Tài chính → Thanh toán lists every receipt of the branch.
    ["payment-ledger"] satisfies RootOf<typeof paymentLedgerKeys>,
    // The receipt page: ✓ and Hủy move its status and step bar.
    ["payment-receipts"] satisfies RootOf<typeof paymentReceiptKeys>,
    // "Tạo yêu cầu xuất HĐ" picks from the patient's receipts.
    INVOICE_REQUESTS,
  ],
  eInvoice: [
    ["e-invoices"] satisfies RootOf<typeof eInvoiceKeys>,
    // Signed / cancelled on EasyInvoice's portal closes or reopens the YC-HD,
    // and the receipt + report rows show the invoice number.
    INVOICE_REQUESTS,
    ["payment-ledger"] satisfies RootOf<typeof paymentLedgerKeys>,
    ["operation-report"],
  ],
  invoiceRequest: [INVOICE_REQUESTS],
  // A mẫu 5 copy picking a service of a slip outside its set puts the slip in (R-1346).
  recordSet: [RECORD_SETS],
  laboOrder: [
    ["labo-orders"],
    // The slip counts a line's open orders, which gates Chuyển đổi dịch vụ,
    // and its Phiếu Labo column reads the order's status.
    PATIENT_TREATMENTS,
    // LỊCH SỬ ĐIỀU TRỊ: the order chip, the Hoàn thành lock and Kích hoạt bảo hành.
    ["treatment-stages"] satisfies RootOf<typeof stageKeys>,
    // Pictures sent with an order are filed into Hình ảnh.
    ["patient-images"] satisfies RootOf<typeof patientImageKeys>,
  ],
  laboSupplier: [
    ["labo-suppliers"] satisfies RootOf<typeof laboSupplierKeys>,
    laboPickerKeys.suppliers,
  ],
  laboMaterial: [
    LABO_MATERIALS,
    // Each group shows how many materials it holds.
    LABO_CATALOG,
    laboPickerKeys.materials,
  ],
  // Mẫu phiếu (F-93): its tab and the Phiếu yêu cầu picker share one root.
  laboFormTemplate: [["labo-form-templates"] satisfies RootOf<typeof laboFormTemplateKeys>],
  laboTaxonomy: [
    LABO_CATALOG,
    laboPickerKeys.taxonomies,
    // Materials are listed and picked under their group's name.
    LABO_MATERIALS,
    laboPickerKeys.materials,
  ],
  staff: [
    ["staff"] satisfies RootOf<typeof staffKeys>,
    staffOptionKeys.all,
    ["receptionDoctors"],
    // Staff are identity users; managers and the signed-in account are staff.
    ["identity-users"],
    ["branch-managers"] satisfies RootOf<typeof branchManagerKeys>,
    ["my-profile"],
    // Its roles, and so its permissions, may be the ones that changed.
    CURRENT_USER,
  ],
  role: [["identity-roles"], ["role-permissions"], CURRENT_USER],
  branch: [["clinic-branches"], branchInfoKeys.all, ["clinic-info"]],
} as const satisfies Record<string, readonly QueryKey[]>;

export type QueryEntity = keyof typeof ENTITY_QUERY_ROOTS;

/** Invalidates every cached query that reads one of `entities`. */
export function invalidateEntities(
  queryClient: QueryClient,
  entities: readonly QueryEntity[],
): void {
  if (entities.length === 0) return;

  const roots = entities.flatMap((entity): readonly QueryKey[] => ENTITY_QUERY_ROOTS[entity]);
  // One pass, so a query two entities share is refetched once rather than
  // started, cancelled and started again.
  void queryClient.invalidateQueries({
    predicate: (query) => roots.some((root) => partialMatchKey(query.queryKey, root)),
  });
}

/** What a mutation may declare about itself; read by the MutationCache in `queryClient.ts`. */
export type AppMutationMeta = {
  /** The entities this write changes; their readers are invalidated once it succeeds. */
  invalidates?: readonly QueryEntity[];
  /** The mutation reports its own failure, so the global error toast stays quiet. */
  skipGlobalErrorToast?: boolean;
  /**
   * Error codes the screen turns into its own prompt (the dentist-overlap
   * warning), so the global toast stays quiet for those and only those.
   */
  quietErrorCodes?: readonly string[];
};

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: AppMutationMeta;
  }
}

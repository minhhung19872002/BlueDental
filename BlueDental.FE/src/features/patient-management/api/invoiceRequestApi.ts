import { keepPreviousData, useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { QueryEntity } from "@/lib/queryEntities";

// ── DTO mirror (BlueDental.Application.Contracts/EInvoicing) ────────────────

/**
 * Where a "Yêu cầu xuất HĐ" stands (P1811): Mới until Xử lý sends it, Chờ xử lý
 * while EasyInvoice holds it, then Đã xuất HĐ or Đã hủy as EasyInvoice says;
 * Đã hủy yêu cầu closes it for good.
 */
export const INVOICE_REQUEST_STATUS = {
  Pending: 1,
  Processing: 2,
  Issued: 4,
  Cancelled: 5,
  Withdrawn: 6,
} as const;

export type InvoiceRequestStatus =
  (typeof INVOICE_REQUEST_STATUS)[keyof typeof INVOICE_REQUEST_STATUS];

/** Who filled the request in: the customer by QR or on the counter iPad, or staff. */
export const INVOICE_REQUEST_SOURCE = { CustomerQr: 1, Staff: 2, SigningDevice: 3 } as const;

export type InvoiceRequestSource =
  (typeof INVOICE_REQUEST_SOURCE)[keyof typeof INVOICE_REQUEST_SOURCE];

export interface InvoiceRequestDto {
  id: string;
  clinicBranchId: string;
  patientId: string;
  /** Null when the request was keyed in without a receipt (R-1379). */
  patientPaymentId: string | null;
  treatmentPlanId: string | null;
  code: string;
  patientCode: string;
  patientName: string;
  source: InvoiceRequestSource;
  requesterName: string | null;
  /** Empty when there is no receipt. */
  paymentCode: string;
  fullName: string;
  birthYear: number | null;
  phone: string;
  nationalId: string | null;
  personalAddress: string | null;
  companyName: string | null;
  taxCode: string | null;
  companyAddress: string | null;
  email: string;
  wantsPaperInvoice: boolean | null;
  isCompany: boolean;
  serviceName: string;
  amount: number;
  requestedAt: string;
  dueAt: string;
  status: InvoiceRequestStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  processedAt: string | null;
  completedAt: string | null;
  invoiceNo: string | null;
  reason: string | null;
}

export interface InvoiceRequestStatsDto {
  total: number;
  open: number;
  pending: number;
  processing: number;
  issued: number;
  cancelled: number;
  withdrawn: number;
  overdue: number;
}

export interface InvoiceRequestPaymentOptionDto {
  patientPaymentId: string;
  treatmentPlanId: string | null;
  paymentCode: string;
  paidAt: string;
  amount: number;
  serviceName: string;
}

/** What the clinic already knows of the customer, to prefill the form. */
export interface InvoiceRequestCustomerDraftDto {
  fullName: string;
  birthYear: number | null;
  phone: string | null;
  nationalId: string | null;
  personalAddress: string | null;
  email: string | null;
}

export interface InvoiceRequestLinkDto {
  url: string;
  expiresAt: string;
  submittedAt: string | null;
}

/** The THÔNG TIN XUẤT HÓA ĐƠN fields; the server checks them again. */
export interface InvoiceRequestFormValues {
  /** Loại hóa đơn: Công ty (true) or Cá nhân. */
  isCompany: boolean;
  /** Cá nhân only; Công ty keeps the patient's name. */
  fullName: string | null;
  birthYear: number | null;
  phone: string | null;
  nationalId: string | null;
  personalAddress: string | null;
  companyName: string | null;
  taxCode: string | null;
  companyAddress: string | null;
  email: string | null;
  wantsPaperInvoice: boolean | null;
}

/**
 * What the invoice is for (R-1379): a paid receipt — Dịch vụ / Số tiền then come
 * from it and the typed pair is ignored — or, with no receipt, the Dịch vụ and
 * Số tiền the user typed. Chỉnh sửa may attach a receipt, never change or drop one.
 */
export interface InvoiceRequestCharge {
  patientPaymentId: string | null;
  serviceName: string | null;
  amount: number | null;
}

/**
 * One patient's requests (Hóa đơn tab), or every customer's in one branch
 * (Tài chính › Hóa đơn đỏ).
 */
export type InvoiceRequestScope = { patientId: string } | { clinicBranchId: string };

export type InvoiceRequestListParams = InvoiceRequestScope & {
  status?: InvoiceRequestStatus;
  openOnly?: boolean;
  skipCount: number;
  maxResultCount: number;
};

interface PagedResult<T> {
  items: T[];
  totalCount: number;
}

// ── HTTP ────────────────────────────────────────────────────────────────────

const BASE = "/v1/app/invoice-requests";

const invoiceRequestHttp = {
  list: (params: InvoiceRequestListParams) =>
    api.get<PagedResult<InvoiceRequestDto>>(BASE, { params }).then((r) => r.data),
  stats: (scope: InvoiceRequestScope) =>
    api.get<InvoiceRequestStatsDto>(`${BASE}/stats`, { params: scope }).then((r) => r.data),
  paymentOptions: (patientId: string) =>
    api
      .get<InvoiceRequestPaymentOptionDto[]>(`${BASE}/payment-options/${patientId}`)
      .then((r) => r.data),
  customerDraft: (patientId: string) =>
    api.get<InvoiceRequestCustomerDraftDto>(`${BASE}/draft/customer/${patientId}`).then((r) => r.data),
  link: (patientPaymentId: string) =>
    api.post<InvoiceRequestLinkDto>(`${BASE}/links/${patientPaymentId}`).then((r) => r.data),
  create: (body: InvoiceRequestFormValues & InvoiceRequestCharge & { patientId: string }) =>
    api.post<InvoiceRequestDto>(BASE, body).then((r) => r.data),
  update: ({ id, ...body }: InvoiceRequestFormValues & InvoiceRequestCharge & { id: string }) =>
    api.put<InvoiceRequestDto>(`${BASE}/${id}`, body).then((r) => r.data),
  process: (id: string) => api.post<InvoiceRequestDto>(`${BASE}/${id}/process`).then((r) => r.data),
  withdraw: ({ id, reason }: { id: string; reason: string }) =>
    api.post<InvoiceRequestDto>(`${BASE}/${id}/withdraw`, { reason }).then((r) => r.data),
};

// ── Queries ─────────────────────────────────────────────────────────────────

function hasScope(scope: InvoiceRequestScope): boolean {
  return "patientId" in scope ? Boolean(scope.patientId) : Boolean(scope.clinicBranchId);
}

export const invoiceRequestKeys = {
  all: ["invoice-requests"] as const,
  list: (params: InvoiceRequestListParams) => [...invoiceRequestKeys.all, "list", params] as const,
  stats: (scope: InvoiceRequestScope) => [...invoiceRequestKeys.all, "stats", scope] as const,
  paymentOptions: (patientId: string) =>
    [...invoiceRequestKeys.all, "payment-options", patientId] as const,
  customerDraft: (patientId: string) => [...invoiceRequestKeys.all, "customer-draft", patientId] as const,
};

export function useInvoiceRequests(params: InvoiceRequestListParams) {
  return useQuery({
    queryKey: invoiceRequestKeys.list(params),
    queryFn: () => invoiceRequestHttp.list(params),
    enabled: hasScope(params),
    // A chip or a page turn narrows the table in place rather than blanking it.
    placeholderData: keepPreviousData,
  });
}

/** Counts behind the chips, the banner and the badge on the Hóa đơn tab. */
export function useInvoiceRequestStats(scope: InvoiceRequestScope, enabled = true) {
  return useQuery({
    queryKey: invoiceRequestKeys.stats(scope),
    queryFn: () => invoiceRequestHttp.stats(scope),
    enabled: enabled && hasScope(scope),
  });
}

/**
 * Làm mới on Tài chính › Hóa đơn đỏ: reads the list and the counts again (the
 * sync worker moves requests to Đã xuất HĐ / Đã hủy behind the page's back).
 */
export function useRefreshInvoiceRequests() {
  const queryClient = useQueryClient();
  const refreshing = useIsFetching({ queryKey: invoiceRequestKeys.all }) > 0;
  const refresh = () => queryClient.invalidateQueries({ queryKey: invoiceRequestKeys.all });
  return { refresh, refreshing };
}

/** Receipts the dialog may pick: paid ones (Đã thanh toán) with no live request. */
export function useInvoiceRequestPaymentOptions(patientId: string, enabled: boolean) {
  return useQuery({
    queryKey: invoiceRequestKeys.paymentOptions(patientId),
    queryFn: () => invoiceRequestHttp.paymentOptions(patientId),
    enabled: enabled && Boolean(patientId),
    staleTime: 0,
  });
}

/** The customer's name, birth year, SĐT, CCCD, address and Email, once they are picked. */
export function useInvoiceRequestCustomerDraft(patientId: string | null) {
  return useQuery({
    queryKey: invoiceRequestKeys.customerDraft(patientId ?? ""),
    queryFn: () => invoiceRequestHttp.customerDraft(patientId ?? ""),
    enabled: Boolean(patientId),
    staleTime: 0,
  });
}

// ── Mutations ───────────────────────────────────────────────────────────────

const INVALIDATES: readonly QueryEntity[] = ["invoiceRequest"];
// Xử lý makes an e-invoice on the receipt: its Hóa đơn tab and the ledger follow.
const PROCESS_INVALIDATES: readonly QueryEntity[] = ["invoiceRequest", "eInvoice"];

export function useCreateInvoiceRequest() {
  return useMutation({ mutationFn: invoiceRequestHttp.create, meta: { invalidates: INVALIDATES } });
}

export function useUpdateInvoiceRequest() {
  return useMutation({ mutationFn: invoiceRequestHttp.update, meta: { invalidates: INVALIDATES } });
}

/** Xử lý / Xử lý lại: sends the e-invoice to EasyInvoice. */
export function useProcessInvoiceRequest() {
  return useMutation({ mutationFn: invoiceRequestHttp.process, meta: { invalidates: PROCESS_INVALIDATES } });
}

/** Hủy yêu cầu, with a reason. */
export function useWithdrawInvoiceRequest() {
  return useMutation({ mutationFn: invoiceRequestHttp.withdraw, meta: { invalidates: INVALIDATES } });
}

/** The receipt's QR address, for staff to hand over; made on first ask. */
export function useInvoiceRequestLink() {
  return useMutation({ mutationFn: invoiceRequestHttp.link });
}

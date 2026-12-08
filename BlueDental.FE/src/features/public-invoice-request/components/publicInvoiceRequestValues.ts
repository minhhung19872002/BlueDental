import type { Rule } from "antd/es/form";
import { t } from "@/lib/i18n";
import { invoiceCompanyRules } from "@/utils/invoiceCompanyRules";
import type {
  PublicInvoiceRequestFormDto,
  PublicInvoiceRequestSubmitDto,
} from "../api/publicInvoiceRequestApi";

/** Only the lines of the chosen Loại hóa đơn are on screen, so any other may be missing. */
export interface PublicInvoiceRequestValues {
  isCompany: boolean;
  fullName?: string;
  birthYear?: number | null;
  phone?: string;
  nationalId?: string;
  personalAddress?: string;
  companyName?: string;
  taxCode?: string;
  companyAddress?: string;
  email?: string;
  wantsPaperInvoice: boolean;
}

/**
 * Cá nhân is ticked first (BA, R-916). Over a Mới request (R-1380) the form
 * opens on what it holds: Loại hóa đơn, the company lines and Hóa đơn giấy;
 * phone, CCCD, email and address stay blank (masked) and are kept when left so.
 */
export function initialValues(form: PublicInvoiceRequestFormDto): PublicInvoiceRequestValues {
  return {
    isCompany: form.isCompany,
    fullName: form.fullName,
    birthYear: form.birthYear,
    companyName: form.companyName ?? undefined,
    taxCode: form.taxCode ?? undefined,
    companyAddress: form.companyAddress ?? undefined,
    wantsPaperInvoice: form.wantsPaperInvoice ?? false,
  };
}

/** The form goes over the receipt's Mới request instead of making one (R-1380). */
export const isEditing = (form: PublicInvoiceRequestFormDto) => form.requestCode != null;

/**
 * Built per render so the messages follow the language. Cá nhân needs name
 * and CCCD; Công ty needs company name, MST and address (P1811); SĐT and Email
 * are checked only when given. A CCCD the clinic already holds (it has a hint)
 * may be left blank; the server keeps it. So may the address of a Mới request
 * being edited (R-1380).
 */
export function publicRules(form: PublicInvoiceRequestFormDto) {
  const company = invoiceCompanyRules();
  return {
    fullName: [{ required: true, whitespace: true, message: t("BlueDental:InvoiceRequest:0001") }],
    birthYear: [
      { type: "number", min: 1900, max: new Date().getFullYear(), message: t("BlueDental:InvoiceRequest:0007") },
    ],
    phone: [
      { pattern: /^\d{8,15}$/, message: t("BlueDental:InvoiceRequest:0002") },
    ],
    nationalId: [
      { required: !form.nationalIdHint, whitespace: true, message: t("BlueDental:InvoiceRequest:0016") },
      { pattern: /^(\d{9}|\d{12})$/, message: t("BlueDental:InvoiceRequest:0006") },
    ],
    email: [
      { type: "email", message: t("BlueDental:InvoiceRequest:0003") },
    ],
    ...company,
    personalAddress: keepsAddress(form) ? [] : company.personalAddress,
  } satisfies Record<string, Rule[]>;
}

/** An edited Mới request that already holds an address keeps it when the line is left blank. */
export const keepsAddress = (form: PublicInvoiceRequestFormDto) => isEditing(form) && Boolean(form.addressHint);

const blankToNull = (value: string | undefined) => (value?.trim() ? value.trim() : null);

/** Only the chosen kind's lines go out; a blank contact keeps the one on file. */
export function toSubmitBody(values: PublicInvoiceRequestValues): PublicInvoiceRequestSubmitDto {
  const company = values.isCompany;
  return {
    isCompany: company,
    fullName: company ? null : blankToNull(values.fullName),
    birthYear: company ? null : (values.birthYear ?? null),
    phone: company ? null : blankToNull(values.phone),
    nationalId: company ? null : blankToNull(values.nationalId),
    personalAddress: company ? null : blankToNull(values.personalAddress),
    companyName: company ? blankToNull(values.companyName) : null,
    taxCode: company ? blankToNull(values.taxCode) : null,
    companyAddress: company ? blankToNull(values.companyAddress) : null,
    email: company ? blankToNull(values.email) : null,
    wantsPaperInvoice: values.wantsPaperInvoice,
  };
}

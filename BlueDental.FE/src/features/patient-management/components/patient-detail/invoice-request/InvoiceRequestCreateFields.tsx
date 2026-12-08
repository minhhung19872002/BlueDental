import { Select } from "antd";
import { FloatingField } from "@/components/FloatingField";
import { PatientSearchSelect } from "@/components/SearchSelect";
import { SelectLoading } from "@/components/SelectLoading";
import { t } from "@/lib/i18n";
import { formRules } from "./invoiceRequestForm";

export interface ReceiptOption {
  value: string;
  label: string;
}

interface Props {
  /** The patient's own tab, or Chỉnh sửa: the customer is set and cannot change. */
  customerLocked: boolean;
  customerPicked: boolean;
  /** A request that has its receipt keeps it (Chỉnh sửa only). */
  receiptLocked: boolean;
  receipts: ReceiptOption[];
  loadingReceipts: boolean;
  onCustomerChange: (patientId: string | undefined) => void;
  onReceiptChange: (patientPaymentId: string | undefined) => void;
}

/**
 * Khách hàng (required) and Phiếu thu (optional) side by side (BA 2026-12-08, R-1379):
 * only paid receipts with no live request are offered; with none picked, Dịch vụ and
 * Số tiền are typed on the sheet below.
 */
export function InvoiceRequestCreateFields({
  customerLocked,
  customerPicked,
  receiptLocked,
  receipts,
  loadingReceipts,
  onCustomerChange,
  onReceiptChange,
}: Props) {
  const rules = formRules();
  return (
    <div className="ir-pick-row">
      <FloatingField label={t("Patient:InvoiceRequest:Col:Customer")} name="patientId" required rules={rules.patientId}>
        <PatientSearchSelect disabled={customerLocked} onChange={onCustomerChange} />
      </FloatingField>
      <FloatingField label={t("Patient:InvoiceRequest:Field:Receipt")} name="patientPaymentId">
        <Select
          allowClear
          disabled={!customerPicked || receiptLocked}
          loading={loadingReceipts}
          notFoundContent={loadingReceipts ? <SelectLoading /> : t("Patient:InvoiceRequest:NoReceipt")}
          onChange={onReceiptChange}
          options={receipts}
        />
      </FloatingField>
    </div>
  );
}

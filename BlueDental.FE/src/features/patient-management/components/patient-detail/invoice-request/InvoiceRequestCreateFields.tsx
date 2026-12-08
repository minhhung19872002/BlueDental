import { Select } from "antd";
import { FloatingField } from "@/components/FloatingField";
import { PatientSearchSelect } from "@/components/SearchSelect";
import { SelectLoading } from "@/components/SelectLoading";
import { t } from "@/lib/i18n";
import { formatDate, formatMoneyUnit } from "@/utils/format";
import type { InvoiceRequestPaymentOptionDto } from "../../../api/invoiceRequestApi";
import { formRules } from "./invoiceRequestForm";

interface Props {
  /** Tài chính › Hóa đơn đỏ has no patient open, so the customer is picked first. */
  pickCustomer: boolean;
  customerPicked: boolean;
  receipts: InvoiceRequestPaymentOptionDto[] | undefined;
  loadingReceipts: boolean;
  onCustomerChange: (patientId: string | undefined) => void;
  onReceiptChange: (patientPaymentId: string) => void;
}

/** Khách hàng (Hóa đơn đỏ only), then the receipt the invoice is for. */
export function InvoiceRequestCreateFields({
  pickCustomer,
  customerPicked,
  receipts,
  loadingReceipts,
  onCustomerChange,
  onReceiptChange,
}: Props) {
  const rules = formRules();
  return (
    <>
      {pickCustomer && (
        <FloatingField label={t("Patient:InvoiceRequest:Col:Customer")} name="patientId" required rules={rules.patientId}>
          <PatientSearchSelect onChange={onCustomerChange} />
        </FloatingField>
      )}
      <FloatingField label={t("Patient:InvoiceRequest:Field:Receipt")} name="patientPaymentId" required rules={rules.patientPaymentId}>
        <Select
          disabled={!customerPicked}
          loading={loadingReceipts}
          notFoundContent={loadingReceipts ? <SelectLoading /> : t("Patient:InvoiceRequest:NoReceipt")}
          onChange={onReceiptChange}
          options={(receipts ?? []).map((option) => ({
            value: option.patientPaymentId,
            label: `${option.paymentCode} · ${formatDate(option.paidAt)} · ${formatMoneyUnit(option.amount)}`,
          }))}
        />
      </FloatingField>
    </>
  );
}

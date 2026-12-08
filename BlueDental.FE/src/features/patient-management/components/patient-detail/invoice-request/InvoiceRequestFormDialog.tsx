import { useEffect, useState } from "react";
import { Form } from "antd";
import { toast } from "sonner";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";
import { formatDate, formatMoneyUnit } from "@/utils/format";
import {
  useCreateInvoiceRequest,
  useInvoiceRequestCustomerDraft,
  useInvoiceRequestPaymentOptions,
  useUpdateInvoiceRequest,
  type InvoiceRequestDto,
  type InvoiceRequestPaymentOptionDto,
} from "../../../api/invoiceRequestApi";
import { InvoiceRequestCreateFields, type ReceiptOption } from "./InvoiceRequestCreateFields";
import { InvoiceRequestFormFields, type InvoiceRequestSummary } from "./InvoiceRequestFormFields";
import {
  EMPTY_FORM,
  fromDraft,
  fromRequest,
  toCharge,
  toRequestBody,
  type InvoiceRequestFormState,
} from "./invoiceRequestForm";
import "./invoice-request.css";

/**
 * "+ Tạo yêu cầu" for the open patient (customer locked) or — patientId null, Tài
 * chính › Hóa đơn đỏ — for a customer picked in the dialog; or Chỉnh sửa on a request filed.
 */
export type InvoiceRequestFormTarget =
  | { kind: "create"; patientId: string | null }
  | { kind: "edit"; request: InvoiceRequestDto };

interface Props {
  target: InvoiceRequestFormTarget | null;
  onClose: () => void;
}

const patientOf = (target: InvoiceRequestFormTarget | null) =>
  target?.kind === "create" ? target.patientId : (target?.request.patientId ?? null);

const receiptOf = (target: InvoiceRequestFormTarget | null) =>
  target?.kind === "edit" ? target.request.patientPaymentId : null;

const optionOf = (receipt: InvoiceRequestPaymentOptionDto): ReceiptOption => ({
  value: receipt.patientPaymentId,
  label: `${receipt.paymentCode} · ${formatDate(receipt.paidAt)} · ${formatMoneyUnit(receipt.amount)}`,
});

/** The request's own receipt, the one choice while it is locked on Chỉnh sửa. */
const ownReceiptOption = (request: InvoiceRequestDto): ReceiptOption[] =>
  request.patientPaymentId
    ? [{ value: request.patientPaymentId, label: `${request.paymentCode} · ${formatMoneyUnit(request.amount)}` }]
    : [];

export function InvoiceRequestFormDialog({ target, onClose }: Props) {
  const [form] = Form.useForm<InvoiceRequestFormState>();
  const [patientId, setPatientId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [openedFor, setOpenedFor] = useState<InvoiceRequestFormTarget | null>(null);
  // Set while rendering, not in an effect: an effect runs after the first render of the
  // reopened dialog, which would still read the last customer's cached draft into the
  // emptied form (R-1378).
  if (target !== openedFor) {
    setOpenedFor(target);
    setPatientId(patientOf(target));
    setPaymentId(receiptOf(target));
  }
  const creating = target?.kind === "create";
  const edited = target?.kind === "edit" ? target.request : null;
  const receiptLocked = Boolean(edited?.patientPaymentId);
  const options = useInvoiceRequestPaymentOptions(patientId ?? "", Boolean(target) && !receiptLocked);
  const draft = useInvoiceRequestCustomerDraft(creating ? patientId : null);
  const create = useCreateInvoiceRequest();
  const update = useUpdateInvoiceRequest();

  useEffect(() => {
    if (!target) return;
    form.resetFields();
    form.setFieldsValue(
      target.kind === "edit" ? fromRequest(target.request) : { ...EMPTY_FORM, patientId: target.patientId ?? undefined },
    );
  }, [target, form]);

  // Picking the customer fills in what the clinic knows of them — into the blanks only.
  // Runs after the reset above, so a reopen of the same customer is filled again.
  useEffect(() => {
    if (target?.kind === "create" && draft.data) form.setFieldsValue(fromDraft(draft.data, form.getFieldsValue(true)));
  }, [draft.data, target, form]);

  // Another customer: their receipts, and nothing of the one picked before.
  const handleCustomerChange = (next: string | undefined) => {
    setPatientId(next ?? null);
    setPaymentId(null);
    form.resetFields();
    form.setFieldsValue({ ...EMPTY_FORM, patientId: next });
  };

  const handleReceiptChange = (next: string | undefined) => setPaymentId(next ?? null);

  const picked = options.data?.find((option) => option.patientPaymentId === paymentId);
  const receipt: InvoiceRequestSummary | null = receiptLocked ? (edited ?? null) : (picked ?? null);
  const receipts = edited && receiptLocked ? ownReceiptOption(edited) : (options.data ?? []).map(optionOf);

  // A refusal is toasted by the global MutationCache; the dialog stays open.
  const handleFinish = (values: InvoiceRequestFormState) => {
    if (!target) return;
    const body = { ...toRequestBody(values), ...toCharge(values, paymentId) };
    const saved = (message: string) => () => {
      toast.success(message);
      onClose();
    };
    if (target.kind === "edit") {
      update.mutate({ id: target.request.id, ...body }, { onSuccess: saved(t("Common:Updated")) });
    } else {
      create.mutate({ patientId: patientId ?? "", ...body }, { onSuccess: saved(t("Patient:InvoiceRequest:Created")) });
    }
  };

  return (
    <AppDialog
      open={Boolean(target)}
      width={900}
      className="ir-dialog"
      title={t(creating ? "Patient:InvoiceRequest:Create" : "Patient:InvoiceRequest:Edit")}
      subtitle={t("Patient:InvoiceRequest:FormHint")}
      canSave={Boolean(patientId)}
      saving={create.isPending || update.isPending}
      cancelLabel={t("Common:CancelAlt")}
      onSave={() => form.submit()}
      onClose={onClose}
    >
      <Form form={form} layout="vertical" requiredMark={false} onFinish={handleFinish}>
        <InvoiceRequestCreateFields
          customerLocked={!creating || target.patientId !== null}
          customerPicked={Boolean(patientId)}
          receiptLocked={receiptLocked}
          receipts={receipts}
          loadingReceipts={options.isLoading && Boolean(patientId)}
          onCustomerChange={handleCustomerChange}
          onReceiptChange={handleReceiptChange}
        />
        <InvoiceRequestFormFields receipt={receipt} />
      </Form>
    </AppDialog>
  );
}

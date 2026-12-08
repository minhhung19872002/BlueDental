import { useEffect, useState } from "react";
import { Form } from "antd";
import { toast } from "sonner";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";
import {
  useCreateInvoiceRequest,
  useInvoiceRequestDraft,
  useInvoiceRequestPaymentOptions,
  useUpdateInvoiceRequest,
  type InvoiceRequestDto,
} from "../../../api/invoiceRequestApi";
import { InvoiceRequestCreateFields } from "./InvoiceRequestCreateFields";
import { InvoiceRequestFormFields } from "./InvoiceRequestFormFields";
import {
  EMPTY_FORM,
  fromDraft,
  fromRequest,
  toRequestBody,
  type InvoiceRequestFormState,
} from "./invoiceRequestForm";

/**
 * "+ Tạo yêu cầu" for a receipt — of the open patient, or (patientId null, Tài
 * chính › Hóa đơn đỏ) of a customer picked in the dialog — or Chỉnh sửa on a request filed.
 */
export type InvoiceRequestFormTarget =
  | { kind: "create"; patientId: string | null }
  | { kind: "edit"; request: InvoiceRequestDto };

interface Props {
  target: InvoiceRequestFormTarget | null;
  onClose: () => void;
}

export function InvoiceRequestFormDialog({ target, onClose }: Props) {
  const [form] = Form.useForm<InvoiceRequestFormState>();
  const [patientId, setPatientId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [openedFor, setOpenedFor] = useState<InvoiceRequestFormTarget | null>(null);
  // Cleared while rendering, not in an effect: an effect runs after the first render of the
  // reopened dialog, which would still ask for the last receipt's cached draft and fill the
  // emptied form with the previous customer's name and phone.
  if (target !== openedFor) {
    setOpenedFor(target);
    setPatientId(target?.kind === "create" ? target.patientId : null);
    setPaymentId(null);
  }
  const creating = target?.kind === "create";
  const options = useInvoiceRequestPaymentOptions(creating ? (patientId ?? "") : "", creating);
  const draft = useInvoiceRequestDraft(creating ? paymentId : null);
  const create = useCreateInvoiceRequest();
  const update = useUpdateInvoiceRequest();

  useEffect(() => {
    if (!target) return;
    form.resetFields();
    form.setFieldsValue(target.kind === "edit" ? fromRequest(target.request) : EMPTY_FORM);
  }, [target, form]);

  // Picking a receipt fills in what the clinic already knows of the customer — into the
  // blanks only, so what the user typed before picking it is kept.
  useEffect(() => {
    if (draft.data) form.setFieldsValue(fromDraft(draft.data, form.getFieldsValue(true)));
  }, [draft.data, form]);

  // Another customer: their receipts, and nothing of the one picked before.
  const handleCustomerChange = (next: string | undefined) => {
    setPatientId(next ?? null);
    setPaymentId(null);
    form.resetFields();
    form.setFieldsValue({ ...EMPTY_FORM, patientId: next });
  };

  const picked = options.data?.find((option) => option.patientPaymentId === paymentId);
  const summary = target?.kind === "edit" ? target.request : picked;

  // A refusal is toasted by the global MutationCache; the dialog stays open.
  const handleFinish = (values: InvoiceRequestFormState) => {
    if (!target) return;
    const body = toRequestBody(values);
    const saved = (message: string) => () => {
      toast.success(message);
      onClose();
    };
    if (target.kind === "edit") {
      update.mutate({ id: target.request.id, ...body }, { onSuccess: saved(t("Common:Updated")) });
    } else {
      create.mutate(
        { patientPaymentId: values.patientPaymentId ?? "", ...body },
        { onSuccess: saved(t("Patient:InvoiceRequest:Created")) },
      );
    }
  };

  return (
    <AppDialog
      open={Boolean(target)}
      width={900}
      className="ir-dialog"
      title={t(creating ? "Patient:InvoiceRequest:Create" : "Patient:InvoiceRequest:Edit")}
      subtitle={t("Patient:InvoiceRequest:FormHint")}
      canSave={!creating || Boolean(paymentId)}
      saving={create.isPending || update.isPending}
      cancelLabel={t("Common:CancelAlt")}
      onSave={() => form.submit()}
      onClose={onClose}
    >
      <Form form={form} layout="vertical" requiredMark={false} onFinish={handleFinish}>
        {creating && (
          <InvoiceRequestCreateFields
            pickCustomer={target.patientId === null}
            customerPicked={Boolean(patientId)}
            receipts={options.data}
            loadingReceipts={options.isLoading && Boolean(patientId)}
            onCustomerChange={handleCustomerChange}
            onReceiptChange={setPaymentId}
          />
        )}
        <InvoiceRequestFormFields summary={summary} />
      </Form>
    </AppDialog>
  );
}

import { useState, type ReactNode } from "react";
import { Alert, Spin } from "antd";
import { ClockCircleOutlined, CloseCircleOutlined, DisconnectOutlined, FileDoneOutlined } from "@ant-design/icons";
import { useParams } from "react-router-dom";
import { describeApiError } from "@/lib/apiError";
import { t } from "@/lib/i18n";
import { formatDateTime } from "@/utils/format";
import {
  usePublicInvoiceRequestForm,
  useSubmitPublicInvoiceRequest,
  type PublicInvoiceRequestResultDto,
} from "../api/publicInvoiceRequestApi";
import { PublicInvoiceRequestForm } from "../components/PublicInvoiceRequestForm";
import { QrNotice } from "../components/QrNotice";
import { CheckIcon } from "../components/qrNoticeIcons";
import { toSubmitBody, type PublicInvoiceRequestValues } from "../components/publicInvoiceRequestValues";
import "../components/public-invoice-request.css";

/** The receipt behind the QR was "Hủy phiếu": the link is void for good. */
const RECEIPT_CANCELLED = "BlueDental:InvoiceRequest:0015";

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="pir-page">
      <div className="pir-card">{children}</div>
    </main>
  );
}

/**
 * The page the QR on a PHIẾU THU opens. No sign-in: the token is the key.
 * While the receipt's request is Mới the form edits it; once Xử lý was
 * pressed the page only says so, in the BA's notice frame (BA 2026-12-08, R-1380).
 */
export function PublicInvoiceRequestPage() {
  const { token = "" } = useParams<{ token: string }>();
  const query = usePublicInvoiceRequestForm(token);
  const submit = useSubmitPublicInvoiceRequest();
  const [result, setResult] = useState<PublicInvoiceRequestResultDto | null>(null);

  // A refusal is read again from the server: Xử lý may have landed meanwhile,
  // and the page then shows the notice instead of the form.
  const handleSubmit = (values: PublicInvoiceRequestValues) =>
    submit.mutate({ token, body: toSubmitBody(values) }, { onSuccess: setResult, onError: () => void query.refetch() });

  if (query.isLoading) {
    return (
      <Shell>
        <div className="pir-loading">
          <Spin />
        </div>
      </Shell>
    );
  }
  const form = query.data;
  if (result) {
    return (
      <QrNotice
        icon={<CheckIcon />}
        contacts={form}
        title={t(result.updated ? "PublicInvoiceRequest:UpdatedTitle" : "PublicInvoiceRequest:SuccessTitle")}
        text={t("PublicInvoiceRequest:SuccessText", result.code, formatDateTime(result.dueAt))}
      />
    );
  }
  if (query.isError && describeApiError(query.error).code === RECEIPT_CANCELLED) {
    return <QrNotice icon={<CloseCircleOutlined />} title={t("PublicInvoiceRequest:CancelledTitle")} text={t(RECEIPT_CANCELLED)} />;
  }
  if (!form) {
    return <QrNotice icon={<DisconnectOutlined />} title={t("PublicInvoiceRequest:InvalidTitle")} text={t("PublicInvoiceRequest:InvalidText")} />;
  }
  if (form.processed) {
    return <QrNotice icon={<CheckIcon />} title={t("PublicInvoiceRequest:ProcessedTitle")} text={t("PublicInvoiceRequest:ProcessedText")} contacts={form} />;
  }
  if (form.submitted) {
    return <QrNotice icon={<FileDoneOutlined />} title={t("PublicInvoiceRequest:SubmittedTitle")} text={t("BlueDental:InvoiceRequest:0013")} contacts={form} />;
  }
  if (form.expired) {
    return <QrNotice icon={<ClockCircleOutlined />} title={t("PublicInvoiceRequest:ExpiredTitle")} text={t("BlueDental:InvoiceRequest:0012")} contacts={form} />;
  }

  return (
    <Shell>
      <header className="pir-head">
        <p className="pir-head__clinic">{form.clinicName}</p>
        <p className="pir-head__receipt">
          {t("Patient:InvoiceRequest:Field:Receipt")}: <b>{form.paymentCode}</b>
        </p>
        <p className="pir-head__intro">
          {form.requestCode ? t("PublicInvoiceRequest:EditIntro", form.requestCode) : t("PublicInvoiceRequest:Intro")}
        </p>
      </header>
      {submit.isError && (
        <Alert type="error" showIcon className="pir-error" message={describeApiError(submit.error).message} />
      )}
      <PublicInvoiceRequestForm form={form} submitting={submit.isPending} onSubmit={handleSubmit} />
    </Shell>
  );
}

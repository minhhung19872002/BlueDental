import { useState } from "react";
import { Button, Tooltip } from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { PageHeader } from "@/components/PageHeader";
import { useAbility } from "@/hooks/useAbility";
import { useCurrentBranchId } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";
import { useRefreshInvoiceRequests } from "../api/invoiceRequestApi";
import {
  InvoiceRequestFormDialog,
  type InvoiceRequestFormTarget,
} from "../components/patient-detail/invoice-request/InvoiceRequestFormDialog";
import { InvoiceRequestPanel } from "../components/patient-detail/invoice-request/InvoiceRequestPanel";

/** Opened from the page, the dialog asks for the customer before the receipt. */
const CREATE_ANY_CUSTOMER: InvoiceRequestFormTarget = { kind: "create", patientId: null };

/**
 * Tài chính › Hóa đơn đỏ (P1811): every customer's Yêu cầu xuất HĐ of the
 * branch in the header, worked here (Xử lý / Xử lý lại / Hủy yêu cầu). "+ Tạo
 * yêu cầu" keys one in for any customer; Làm mới is an icon only (BA 2026-12-08).
 */
export function InvoiceRequestsPage() {
  const clinicBranchId = useCurrentBranchId();
  const canCreate = useAbility("payment").canCreate;
  const { refresh, refreshing } = useRefreshInvoiceRequests();
  const [form, setForm] = useState<InvoiceRequestFormTarget | null>(null);

  const actions = (
    <>
      {canCreate && (
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setForm(CREATE_ANY_CUSTOMER)}>
          {t("Patient:InvoiceRequest:Create")}
        </Button>
      )}
      <Tooltip title={t("Common:Refresh")}>
        <Button icon={<ReloadOutlined />} aria-label={t("Common:Refresh")} loading={refreshing} onClick={refresh} />
      </Tooltip>
    </>
  );
  return (
    <div className="page-container">
      <PageHeader title={t("Menu:InvoiceRequests")} actions={actions} />
      <InvoiceRequestPanel scope={{ clinicBranchId }} />
      <InvoiceRequestFormDialog target={form} onClose={() => setForm(null)} />
    </div>
  );
}

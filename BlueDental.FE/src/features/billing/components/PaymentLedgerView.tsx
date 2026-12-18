import { useMemo, useState, type ReactNode } from "react";
import { Button, Empty, Input, Spin, Table } from "antd";
import { ExportOutlined, SearchOutlined } from "@ant-design/icons";
import { PeriodPicker, periodRange, type Period } from "@/components/PeriodPicker";
import { useAbility } from "@/hooks/useAbility";
import { useTablePagination } from "@/hooks/useTablePagination";
import { useDebounce } from "@/hooks/useDebounce";
import { useCurrentBranchId } from "@/lib/clinicBranch";
import { downloadFile } from "@/lib/download";
import { extractApiError } from "@/lib/apiError";
import { notifyError } from "@/lib/notify";
import { t } from "@/lib/i18n";
import {
  PAYMENT_LEDGER_EXCEL_URL,
  usePaymentLedger,
  type LedgerMethod,
  type PaymentLedgerItemDto,
} from "../api/paymentLedgerApi";
import { LedgerMethodSelect } from "./LedgerMethodSelect";
import { PaymentLedgerKpis } from "./PaymentLedgerKpis";
import { buildPaymentLedgerColumns } from "./paymentLedgerColumns";
import "./billing.css";

/**
 * The receipt sheet and the e-invoice dialog belong to treatment-management,
 * which billing may not import; whoever shows the list hands them in.
 */
export interface LedgerRowDialogs {
  /** "Chi tiết phiếu" with its print button. */
  renderReceipt: (row: PaymentLedgerItemDto, onClose: () => void) => ReactNode;
  /** "Xuất hoá đơn điện tử" for this one receipt. */
  renderEInvoice: (row: PaymentLedgerItemDto, onClose: () => void) => ReactNode;
}

interface Props {
  dialogs: LedgerRowDialogs;
  /** Only this patient's receipts — the patient record's "Phiếu thanh toán" tab (F-101). */
  patientId?: string;
  /**
   * The window the list opens on. Tài chính opens on today; the patient tab on
   * every receipt (no mode), where a second click on a mode clears it again.
   */
  initialPeriod: Period;
  /** A button at the toolbar's end, before the export ("Tạo phiếu thanh toán"). */
  action?: ReactNode;
}

/**
 * Tài chính → Thanh toán's tiles, toolbar and table (BA, 2026-10-06), shared
 * with the patient record's "Phiếu thanh toán" tab, which is the same list cut
 * to one patient (BA 2026-12-17, F-101).
 */
export function PaymentLedgerView({ dialogs, patientId, initialPeriod, action }: Props) {
  const ability = useAbility("payment");
  const canFinalize = ability.can("finalize");
  // The receipt sheet reads the patient and the plan's slip.
  const canReadPatient = useAbility("patient").canRead;
  const canReadSlip = useAbility("treatmentConsultation").canRead;
  const canViewReceipt = canReadPatient && canReadSlip;
  const branchId = useCurrentBranchId();
  const pagination = useTablePagination(20);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const range = periodRange(period);
  const [method, setMethod] = useState<LedgerMethod | undefined>();

  const filters = {
    filter: debouncedSearch.trim() || undefined,
    fromDate: range?.from,
    toDate: range?.to,
    method,
    patientId,
  };
  const { data, isLoading } = usePaymentLedger(branchId, {
    ...filters,
    skipCount: pagination.skipCount,
    maxResultCount: pagination.maxResultCount,
  });
  const [viewing, setViewing] = useState<PaymentLedgerItemDto | null>(null);
  const [invoicing, setInvoicing] = useState<PaymentLedgerItemDto | null>(null);
  const columns = useMemo(
    () =>
      buildPaymentLedgerColumns(branchId, {
        onView: canViewReceipt ? setViewing : undefined,
        onIssueEInvoice: canFinalize ? setInvoicing : undefined,
      }),
    [branchId, canViewReceipt, canFinalize],
  );

  const handlePeriodChange = (next: Period) => {
    setPeriod(next);
    pagination.resetToFirstPage();
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(event.target.value);
    pagination.resetToFirstPage();
  };

  const handleMethodChange = (next: LedgerMethod | undefined) => {
    setMethod(next);
    pagination.resetToFirstPage();
  };

  const handleExport = async () => {
    try {
      await downloadFile(PAYMENT_LEDGER_EXCEL_URL, "thanh-toan.xlsx", filters);
    } catch (error) {
      notifyError(extractApiError(error));
    }
  };

  return (
    <>
      <PaymentLedgerKpis totalAmount={data?.totalAmount ?? 0} totalCount={data?.totalCount ?? 0} />

      {/* The export sits at the toolbar's end since the title row went (BA, R-994). */}
      <div className="page-card billing-toolbar">
        <Input
          allowClear
          className="billing-search"
          prefix={<SearchOutlined className="billing-search-icon" />}
          placeholder={t("Billing:Ledger:Search")}
          value={search}
          onChange={handleSearchChange}
        />
        <LedgerMethodSelect value={method} onChange={handleMethodChange} />
        <PeriodPicker
          value={period}
          onChange={handlePeriodChange}
          clearableMode={initialPeriod.mode === null}
        />
        {(action || ability.canExport) && (
          <div className="filter-toolbar-actions">
            {action}
            {ability.canExport && (
              <Button icon={<ExportOutlined />} onClick={() => void handleExport()}>
                {t("Billing:ExportExcel")}
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="page-card billing-table-card">
        {isLoading ? (
          <div className="billing-loading">
            <Spin />
          </div>
        ) : (
          <Table<PaymentLedgerItemDto>
            size="small"
            rowKey="id"
            columns={columns}
            dataSource={data?.items ?? []}
            scroll={{ x: 1582 }}
            pagination={pagination.buildConfig(data?.totalCount)}
            locale={{
              emptyText: (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("Billing:Ledger:Empty")} />
              ),
            }}
          />
        )}
      </div>

      {viewing && dialogs.renderReceipt(viewing, () => setViewing(null))}
      {invoicing && dialogs.renderEInvoice(invoicing, () => setInvoicing(null))}
    </>
  );
}

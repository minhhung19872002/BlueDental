import { useMemo, useState } from "react";
import { Checkbox, Input, Segmented } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import type { TreatmentPlanSlipDto } from "@/features/treatment-management/api/treatmentPlanApi";
import { t } from "@/lib/i18n";
import { formatDate, formatMoneyUnit } from "@/utils/format";
import { matchesSearch } from "@/utils/foldForSearch";
import { SelectLoading } from "@/components/SelectLoading";
import type { SlipOption } from "./paymentDialogModel";

interface Props {
  options: SlipOption[];
  value: string[];
  loading: boolean;
  /** A reopened receipt stays on its own slips. */
  locked: boolean;
  onToggle: (slips: TreatmentPlanSlipDto[], on: boolean) => void;
}

type SlipFilter = "owing" | "all";

/** Code, day and the services' names: what "Tìm mã phiếu, ngày, dịch vụ" looks through. */
function haystackOf({ slip }: SlipOption): string {
  return [
    slip.code,
    formatDate(slip.creationTime),
    ...slip.services.map((line) => line.serviceName ?? line.code),
  ].join(" ");
}

function SlipItem({
  option,
  on,
  locked,
  onToggle,
}: {
  option: SlipOption;
  on: boolean;
  locked: boolean;
  onToggle: Props["onToggle"];
}) {
  const { slip, payable, debt } = option;
  return (
    <Checkbox
      className={["pd-newpay-slipitem", on && "pd-newpay-slipitem--on"].filter(Boolean).join(" ")}
      checked={on}
      disabled={locked || (!payable && !on)}
      onChange={(event) => onToggle([slip], event.target.checked)}
    >
      <b className="pd-newpay-slipitem-code">{slip.code}</b>
      <span className="pd-newpay-slipitem-meta">
        {t("Patient:Payment:SlipMeta", formatDate(slip.creationTime), slip.services.length)}
      </span>
      <span className={`pd-newpay-slipbadge pd-newpay-slipbadge--${payable ? "owing" : "paid"}`}>
        {payable
          ? t("Patient:Payment:SlipOwes", formatMoneyUnit(debt))
          : t("Patient:Payment:SlipPaidFull")}
      </span>
    </Checkbox>
  );
}

/**
 * "1. Chọn phiếu điều trị" (F-101): every slip of the patient, a checkbox
 * each — one receipt may pay several. "Còn nợ" lists those still owing,
 * "Tất cả" the paid ones too, which cannot be ticked. Searched by code, day
 * or service name.
 */
export function PaymentSlipChecklist({ options, value, loading, locked, onToggle }: Props) {
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<SlipFilter>("owing");
  const visible = useMemo(
    () =>
      options
        .filter((option) => filter === "all" || option.payable || value.includes(option.slip.id))
        .filter((option) => matchesSearch(haystackOf(option), keyword)),
    [filter, keyword, options, value],
  );
  const tickable = visible.filter((option) => option.payable);
  const tickedCount = tickable.filter((option) => value.includes(option.slip.id)).length;
  const filters = [
    { value: "owing" as const, label: t("Patient:Payment:SlipFilterOwing") },
    { value: "all" as const, label: t("Patient:Payment:SlipFilterAll") },
  ];

  return (
    <div className="pd-newpay-slips">
      <div className="pd-newpay-slips-bar">
        <Input
          allowClear
          value={keyword}
          prefix={<SearchOutlined />}
          aria-label={t("Patient:Payment:SlipSearch")}
          placeholder={t("Patient:Payment:SlipSearch")}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <Segmented<SlipFilter> options={filters} value={filter} onChange={setFilter} />
      </div>
      <div className="pd-newpay-slips-head">
        <Checkbox
          checked={tickable.length > 0 && tickedCount === tickable.length}
          indeterminate={tickedCount > 0 && tickedCount < tickable.length}
          disabled={locked || tickable.length === 0}
          onChange={(event) =>
            onToggle(
              tickable.map((option) => option.slip),
              event.target.checked,
            )
          }
        >
          {t("Patient:Payment:SlipSelectVisible", tickable.length)}
        </Checkbox>
        <span>{t("Patient:Payment:SlipShown", visible.length, options.length)}</span>
      </div>
      <div className="pd-newpay-slips-list">
        {loading && options.length === 0 ? <SelectLoading rows={3} rowHeight={44} /> : null}
        {!loading && visible.length === 0 ? (
          <p className="pd-newpay-empty">{t("Patient:Payment:NoSlipMatch")}</p>
        ) : null}
        {visible.map((option) => (
          <SlipItem
            key={option.slip.id}
            option={option}
            on={value.includes(option.slip.id)}
            locked={locked}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}

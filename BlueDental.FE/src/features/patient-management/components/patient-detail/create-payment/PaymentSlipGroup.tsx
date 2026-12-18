import { Checkbox } from "antd";
import { DownOutlined } from "@ant-design/icons";
import type { TreatmentServiceDto } from "@/features/treatment-management/api/treatmentPlanApi";
import { t } from "@/lib/i18n";
import { formatMoneyUnit } from "@/utils/format";
import { ServiceCard } from "./ServiceCard";
import type { PaymentForm, SlipGroup } from "./usePaymentForm";

interface Props {
  payment: PaymentForm;
  group: SlipGroup;
  /** The group's services the search leaves in view. */
  visible: TreatmentServiceDto[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function GroupLines({
  payment,
  lines,
  visible,
}: Pick<Props, "payment" | "visible"> & { lines: TreatmentServiceDto[] }) {
  if (lines.length === 0) {
    return (
      <p className="pd-newpay-empty pd-newpay-group-empty">{t("Patient:Payment:NoServices")}</p>
    );
  }
  return (
    <ul className="pd-newpay-lines pd-newpay-group-lines">
      {visible.map((line) => (
        <ServiceCard key={line.id} payment={payment} line={line} />
      ))}
    </ul>
  );
}

/**
 * One chosen slip in "2. Dịch vụ theo từng phiếu" (F-101): a head that ticks
 * all its services and folds the group, "n/m dịch vụ đã chọn · thu tối đa",
 * then its service cards.
 */
export function PaymentSlipGroup({ payment, group, visible, open, onOpenChange }: Props) {
  const { slip, lines } = group;
  const picked = lines.filter((line) => payment.form.picked.includes(line.id));
  const lineIds = new Set(lines.map((line) => line.id));
  const most = payment.money.figures
    .filter((item) => lineIds.has(item.line.id))
    .reduce((sum, item) => sum + item.cap, 0);

  return (
    <div className="pd-newpay-group">
      <div className="pd-newpay-group-head">
        <Checkbox
          aria-label={t("Patient:Payment:SlipSelectServices", slip.code)}
          checked={lines.length > 0 && picked.length === lines.length}
          indeterminate={picked.length > 0 && picked.length < lines.length}
          disabled={lines.length === 0}
          onChange={(event) => payment.toggleAll(event.target.checked, lines)}
        />
        <button
          type="button"
          className="pd-newpay-group-toggle"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          <b>{slip.code}</b>
          <span>
            {t("Patient:Payment:SlipGroupMeta", picked.length, lines.length, formatMoneyUnit(most))}
          </span>
          <DownOutlined
            className={
              open ? "pd-newpay-group-chev pd-newpay-group-chev--open" : "pd-newpay-group-chev"
            }
          />
        </button>
      </div>
      {open ? <GroupLines payment={payment} lines={lines} visible={visible} /> : null}
    </div>
  );
}

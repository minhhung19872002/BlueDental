import { t } from "@/lib/i18n";
import type { PaymentSummaryDto } from "../../api/treatmentPlanApi";
import { moneyText } from "../plan/planTypes";

interface Stat {
  key: keyof PaymentSummaryDto;
  label: string;
  tone: "ink" | "green" | "red" | "orange";
}

/**
 * The five figures of the slip (P0111_02, R-1104): Tạm ứng and Dư nợ are
 * gone, and Khuyến mãi — the TN giảm and vouchers of confirmed receipts,
 * before VAT — sits between Đã thanh toán and Công nợ.
 */
const STATS: Stat[] = [
  { key: "totalPrice", label: "Treatment:PlanDetail:Stat:ExpectedRevenue", tone: "ink" },
  { key: "totalPaid", label: "Treatment:PlanDetail:Stat:Paid", tone: "ink" },
  { key: "promotion", label: "Treatment:PlanDetail:Stat:Promotion", tone: "orange" },
  { key: "debt", label: "Treatment:PlanDetail:Stat:Debt", tone: "green" },
  { key: "totalRefund", label: "Treatment:PlanDetail:Stat:Refunded", tone: "red" },
];

/**
 * The money summary, a white strip of its own under the breadcrumb row once
 * the tabs moved up into it (R-1369). Only the money tabs (Thanh toán, Hoàn
 * tiền, Dư nợ) show it (owner 2026-10-15, mock P3110).
 */
export function PlanDetailStats({ payment }: { payment: PaymentSummaryDto }) {
  return (
    <dl className="pdt-stats">
      {STATS.map((stat) => (
        <div key={stat.key} className={`pdt-stat pdt-stat--${stat.tone}`}>
          <dd>{moneyText(payment[stat.key])}</dd>
          <dt>{t(stat.label)}</dt>
        </div>
      ))}
    </dl>
  );
}

import { t } from "@/lib/i18n";
import { PLAN_TAB, PLAN_TAB_LABELS, type PlanTabKey } from "./planDetailTypes";

/** Bảo hành's count and its orange "k chờ" (P3110 REQ-B1); absent until read. */
export interface WarrantyTabCounts {
  count: number;
  pending: number;
}

interface Props {
  tab: PlanTabKey;
  /** The tabs this user may open — the money tabs need payment.read. */
  tabs: readonly PlanTabKey[];
  warranty?: WarrantyTabCounts;
  onTabChange: (tab: PlanTabKey) => void;
}

/** "Bảo hành 6 · 2 chờ": the count always (0 included, m348), the badge only when something waits. */
function WarrantyCounts({ counts }: { counts: WarrantyTabCounts }) {
  return (
    <>
      <span className="pdt-tab-count">{counts.count}</span>
      {counts.pending > 0 && (
        <span className="pdt-tab-pending">{t("Treatment:Warranty:TabPending", counts.pending)}</span>
      )}
    </>
  );
}

/**
 * The slip's tabs, at the right end of the breadcrumb row (owner 2026-12-04,
 * R-1369) — no longer a white strip of their own under it.
 */
export function PlanDetailTabs({ tab, tabs, warranty, onTabChange }: Props) {
  return (
    <div className="pill-tabs pdt-tabs" role="tablist" aria-label={t("Treatment:Plan:TreatmentPlan")}>
      {tabs.map((key) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={key === tab}
          className={["pill-tab", key === tab && "pill-tab--active"].filter(Boolean).join(" ")}
          onClick={() => onTabChange(key)}
        >
          {t(PLAN_TAB_LABELS[key])}
          {key === PLAN_TAB.warranty && warranty && <WarrantyCounts counts={warranty} />}
        </button>
      ))}
    </div>
  );
}

import type { CSSProperties } from "react";
import { t } from "@/lib/i18n";

/** "Đủ thông tin · r/s răng" and its green bar, under 1. Chọn răng kích hoạt (BA mock BaoHanhV2). */
export function LaboWarrantyReadyMeter({
  ready,
  total,
  wording = "Labo:Warranty:ReadyOf",
}: {
  ready: number;
  total: number;
  /** "{0}/{1} răng", or "{0}/{1} phiếu" on a slip with no tooth (R-1358). */
  wording?: string;
}) {
  const share = { "--pd-ready-share": `${total > 0 ? Math.round((ready / total) * 100) : 0}%` } as CSSProperties;
  return (
    <div className="pd-labo-wready">
      <span className="pd-labo-wready-label">
        <span>{t("Labo:Warranty:Ready")}</span>
        <strong>{t(wording, ready, total)}</strong>
      </span>
      <span className="pd-labo-wready-bar" style={share} />
    </div>
  );
}

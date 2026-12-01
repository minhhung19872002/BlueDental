import type { ReactNode } from "react";
import { Button } from "antd";
import { CaretRightOutlined, LockOutlined } from "@ant-design/icons";
import { t } from "@/lib/i18n";
import { LaboTeethHead } from "./LaboTeethHead";

interface Props {
  toothCount: number;
  editable: boolean;
  busy: boolean;
  onStart: () => void;
  /** The slip's Yêu cầu, under the head (R-1357). */
  children?: ReactNode;
}

/**
 * B. before the delivery is in (P3110 m279): a locked card, and «Kiểm tra
 * Labo» saves A. so the order turns Chờ kiểm tra and the teeth open (REQ-D4).
 */
export function LaboCheckStartCard({ toothCount, editable, busy, onStart, children }: Props) {
  return (
    <section className="pd-labo-check-section">
      {/* No tally and no tooth hint on a slip with no tooth (R-1357). */}
      <LaboTeethHead status={toothCount > 0 ? t("Labo:Check:AwaitStart") : undefined} tone="muted" />
      {children}
      <div className="pd-labo-start-card">
        <span className="pd-labo-start-lock" aria-hidden>
          <LockOutlined />
        </span>
        {/* A slip with no tooth is checked against its Yêu cầu (R-1357). */}
        <strong>{toothCount > 0 ? t("Labo:Check:StartTitle", toothCount) : t("Labo:Check:StartTitleNoTeeth")}</strong>
        <p>{t(toothCount > 0 ? "Labo:Check:StartHint" : "Labo:Check:StartHintNoTeeth")}</p>
        {editable && (
          <Button type="primary" icon={<CaretRightOutlined />} loading={busy} disabled={busy} onClick={onStart}>
            {t("Labo:Check:Start")}
          </Button>
        )}
      </div>
    </section>
  );
}

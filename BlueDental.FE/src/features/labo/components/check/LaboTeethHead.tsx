import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { LaboTone } from "./laboCheckRules";

interface Props {
  /** Unset on a slip with no tooth (R-1357): no tally, no tooth hint. */
  status?: string;
  tone?: LaboTone;
  /** «Đạt tất cả» while the check is open (Labo 2 v2, R-1151). */
  children?: ReactNode;
}

/** B. Kiểm tra & kết luận từng răng, with where the check stands on the right (P3110 m238, m279). */
export function LaboTeethHead({ status, tone, children }: Props) {
  return (
    <header className="pd-labo-check-head">
      <span className="pd-labo-check-badge">B</span>
      <h3>{t("Labo:Check:TeethTitle")}</h3>
      {status !== undefined && (
        <>
          <span className="pd-labo-check-hint">{t("Labo:Check:TeethHint")}</span>
          <span className={`pd-labo-check-tally pd-labo-check-tally--${tone ?? "muted"}`}>{status}</span>
        </>
      )}
      {children}
    </header>
  );
}

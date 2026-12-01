import dayjs from "dayjs";
import { t } from "@/lib/i18n";
import { formatDate } from "@/utils/format";
import {
  LABO_ROUND_OUTCOME,
  type LaboOrderRoundDto,
  type LaboRoundOutcome,
} from "@/features/labo/api/laboApi";
import type { LaboTone } from "./laboCheckRules";

const OUTCOME: Record<LaboRoundOutcome, { label: string; tone: LaboTone }> = {
  [LABO_ROUND_OUTCOME.Pending]: { label: "Labo:Check:Outcome:Pending", tone: "muted" },
  [LABO_ROUND_OUTCOME.Passed]: { label: "Labo:Check:Outcome:Passed", tone: "pass" },
  [LABO_ROUND_OUTCOME.ReturnedAll]: { label: "Labo:Check:Outcome:ReturnedGoods", tone: "fail" },
  [LABO_ROUND_OUTCOME.ReturnedDefective]: { label: "Labo:Check:Outcome:ReturnedGoods", tone: "fail" },
};

/** "Trả Labo 01/12/2026 · hẹn 08/12/2026", "Xác nhận đạt 01/12/2026", or nothing while unchecked. */
function roundLine(round: LaboOrderRoundDto): string | null {
  if (round.outcome === LABO_ROUND_OUTCOME.Passed) return t("Labo:Check:History:PassedOn", formatDate(round.checkedAt));
  if (round.outcome === LABO_ROUND_OUTCOME.Pending) return null;
  const dueOn = formatDate(round.redeliveryDueAt);
  return [
    t("Labo:Check:History:ReturnedOn", formatDate(round.returnedAt ?? round.checkedAt)),
    dueOn && t("Labo:Check:History:Due", dueOn),
  ]
    .filter(Boolean)
    .join(" · ");
}

interface Props {
  rounds: LaboOrderRoundDto[];
  /** The open round is being checked on screen. */
  live: boolean;
}

/**
 * The history of a slip with no tooth (BA 2026-12-01, R-1357): no tooth lines,
 * one card per delivery, newest first — Lần · ngày, Đạt or Trả hàng, and the
 * day it went back with Hẹn giao lại. This is the Trả hàng log the BA asked for.
 */
export function LaboSlipRoundHistory({ rounds, live }: Props) {
  return (
    <>
      {[...rounds].reverse().map((round) => {
        const open = live && round.outcome === LABO_ROUND_OUTCOME.Pending;
        const outcome = OUTCOME[round.outcome];
        const label = open ? t("Labo:Check:History:Live", t(outcome.label)) : t(outcome.label);
        const line = roundLine(round);
        return (
          <article
            key={round.roundNo}
            className={["pd-labo-history-round", open && "pd-labo-history-live"].filter(Boolean).join(" ")}
          >
            <header className={`pd-labo-history-round-head pd-labo-history-round-head--${outcome.tone}`}>
              <b>{t("Labo:Check:History:RoundOn", round.roundNo, dayjs(round.receivedAt).format("DD/MM"))}</b>
              <span className={`pd-labo-history-sub pd-labo-tone pd-labo-tone--${outcome.tone}`}>{label}</span>
            </header>
            {line && <p className="pd-labo-history-slip-line">{line}</p>}
          </article>
        );
      })}
    </>
  );
}

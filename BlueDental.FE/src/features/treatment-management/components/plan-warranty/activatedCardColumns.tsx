import type { CSSProperties } from "react";
import type { TableColumnsType } from "antd";
import { getLocale, t } from "@/lib/i18n";
import { formatCardDate } from "@/features/labo/components/warranty/laboWarrantyRules";
import { WARRANTY_CARD_KIND, type WarrantyCardRowDto } from "../../api/planWarrantyApi";
import { CARD_KIND_LABEL, cardLife } from "./planWarrantyView";
import { cardDurationText } from "./warrantyEventText";

/** "R36 · BS. Nguyễn Lan Chi" on a dental card, "R11 · Labo Kim Long" on a Labo one. */
function cardSubline(card: WarrantyCardRowDto): string {
  const who =
    card.kind === WARRANTY_CARD_KIND.Labo
      ? card.supplierName
      : card.dentistName && t("Treatment:Warranty:Dentist", card.dentistName);
  return [toothText(card), who].filter(Boolean).join(" · ");
}

/** `R11`; a Labo card with no tooth is a slip's whole-slip card (R-1358). */
function toothText(card: WarrantyCardRowDto): string | null {
  if (card.toothNumber != null) return `R${card.toothNumber}`;
  return card.kind === WARRANTY_CARD_KIND.Labo ? t("Labo:Warranty:Slip:Scope") : null;
}

function LifeCell({ card, today }: { card: WarrantyCardRowDto; today: string }) {
  const life = cardLife(card, today);
  const bar = { "--pwt-elapsed": `${Math.round(life.elapsed * 100)}%` } as CSSProperties;
  return (
    <div className="pwt-life">
      <strong>
        {life.expired ? t("Treatment:Warranty:Expired") : t("Treatment:Warranty:DaysLeft", life.daysLeft.toLocaleString(getLocale()))}
      </strong>
      <span className="pwt-life-bar" style={bar} aria-hidden="true" />
    </div>
  );
}

/** What the Thao tác column offers on each card. */
export interface CardActions {
  /** Xem chi tiết (R-1120): the card's warranty dialog, view only. */
  onView: (card: WarrantyCardRowDto) => void;
  /** Lịch sử ↓: the history narrowed to this card. */
  onHistory: (code: string) => void;
}

export function activatedCardColumns(today: string, { onView, onHistory }: CardActions): TableColumnsType<WarrantyCardRowDto> {
  return [
    {
      key: "code",
      title: t("Treatment:Warranty:Col:Code"),
      width: 200,
      render: (_, card) => (
        <div className="pwt-stack">
          <strong className="pwt-code">{card.code}</strong>
          {card.laboOrderCode && <span className="pwt-sub">{card.laboOrderCode}</span>}
        </div>
      ),
    },
    {
      key: "kind",
      title: t("Treatment:Warranty:Col:Kind"),
      width: 110,
      render: (_, card) => (
        <span className={`pwt-pill pwt-pill--${card.kind === WARRANTY_CARD_KIND.Labo ? "labo" : "active"}`}>
          {t(CARD_KIND_LABEL[card.kind])}
        </span>
      ),
    },
    {
      key: "service",
      title: t("Treatment:Warranty:Col:Service"),
      width: 240,
      render: (_, card) => (
        <div className="pwt-stack">
          <span>{card.serviceName}</span>
          <span className="pwt-sub">{cardSubline(card)}</span>
        </div>
      ),
    },
    {
      key: "period",
      title: t("Treatment:Warranty:Col:Period"),
      width: 210,
      render: (_, card) => (
        <div className="pwt-stack">
          <span>
            {formatCardDate(card.startDate)} → <strong>{formatCardDate(card.endDate)}</strong>
          </span>
          <span className="pwt-sub">{cardDurationText(card)}</span>
        </div>
      ),
    },
    { key: "life", title: t("Treatment:Warranty:Col:Left"), width: 260, render: (_, card) => <LifeCell card={card} today={today} /> },
    {
      key: "state",
      title: t("Treatment:Warranty:Col:State"),
      width: 110,
      render: (_, card) =>
        cardLife(card, today).expired ? (
          <span className="pwt-pill pwt-pill--expired">{t("Treatment:Warranty:Expired")}</span>
        ) : (
          <span className="pwt-pill pwt-pill--active">{t("Treatment:Warranty:Valid")}</span>
        ),
    },
    {
      key: "actions",
      title: t("Common:Actions"),
      width: 120,
      align: "right",
      render: (_, card) => (
        <div className="pwt-actions pwt-actions--end">
          <button type="button" className="pwt-link" onClick={() => onView(card)}>
            {t("Treatment:Warranty:ViewDetail")}
          </button>
          <button type="button" className="pwt-link" onClick={() => onHistory(card.code)}>
            {t("Treatment:Warranty:History")}
          </button>
        </div>
      ),
    },
  ];
}

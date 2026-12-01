import { FileTextOutlined } from "@ant-design/icons";
import { t } from "@/lib/i18n";
import { RichTextView } from "@/components/RichTextView";
import { asRichText } from "@/utils/sanitizeHtml";
import { hasRequestText } from "../request-slip/requestSlipModel";
import { LaboTeethHead } from "./LaboTeethHead";

/**
 * Yêu cầu of the Phiếu Labo, read-only under the head of B. (BA mock
 * 2026-12-01, R-1357): an amber note with a document tile, what the delivery is
 * checked against. Nothing shows while the slip has none.
 */
export function LaboCheckRequestNote({ notes }: { notes?: string | null }) {
  const html = asRichText(notes);
  if (!hasRequestText(html)) return null;
  return (
    <div className="pd-labo-request-note" role="note" aria-label={t("Labo:Slip:Request")}>
      <span className="pd-labo-request-note-icon" aria-hidden>
        <FileTextOutlined />
      </span>
      <div className="pd-labo-request-note-body">
        <b>{t("Labo:Slip:Request")}</b>
        <RichTextView className="pd-labo-request-note-text" html={html} />
      </div>
    </div>
  );
}

/**
 * B. with only the Yêu cầu under its head: a slip with no tooth (R-1357), or a
 * check shown read-only before every tooth has passed.
 */
export function LaboCheckRequestSection({ notes }: { notes?: string | null }) {
  if (!hasRequestText(asRichText(notes))) return null;
  return (
    <section className="pd-labo-check-section">
      <LaboTeethHead />
      <LaboCheckRequestNote notes={notes} />
    </section>
  );
}

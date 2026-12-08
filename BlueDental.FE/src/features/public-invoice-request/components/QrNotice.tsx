import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import { formatPhoneGroups } from "@/utils/phone";
import { PhoneIcon, PinIcon } from "./qrNoticeIcons";
import "./be-vietnam-pro.css";
import "./qr-notice.css";

/** The receipt branch's Địa chỉ and hotlines; any of them may be missing. */
export interface ClinicContacts {
  clinicAddress: string | null;
  clinicPhone: string | null;
  clinicPhone2: string | null;
}

interface QrNoticeProps {
  icon: ReactNode;
  title: string;
  text: string;
  /** Absent when the receipt could not be read (broken link, Hủy phiếu). */
  contacts?: ClinicContacts;
}

/** Hotline 1 is the filled gold button, Hotline 2 the outlined one. */
function Hotline({ label, phone, variant }: { label: string; phone: string; variant: "primary" | "secondary" }) {
  return (
    <a className={`pir-qn__hotline pir-qn__hotline--${variant}`} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
      <PhoneIcon />
      <span className="pir-qn__hotline-body">
        <span className="pir-qn__hotline-label">{label}</span>
        <span className="pir-qn__hotline-number">{formatPhoneGroups(phone)}</span>
      </span>
    </a>
  );
}

function Contacts({ contacts }: { contacts: ClinicContacts }) {
  const { clinicAddress, clinicPhone, clinicPhone2 } = contacts;
  if (!clinicAddress && !clinicPhone && !clinicPhone2) return null;
  return (
    <div className="pir-qn__contacts">
      {clinicAddress && (
        <div className="pir-qn__address">
          <PinIcon />
          <div>
            <div className="pir-qn__address-label">{t("PublicInvoiceRequest:Address")}</div>
            <div className="pir-qn__address-value">{clinicAddress}</div>
          </div>
        </div>
      )}
      {clinicPhone && <Hotline label={t("PublicInvoiceRequest:Hotline1")} phone={clinicPhone} variant="primary" />}
      {clinicPhone2 && <Hotline label={t("PublicInvoiceRequest:Hotline2")} phone={clinicPhone2} variant="secondary" />}
    </div>
  );
}

/**
 * Every closed door of the QR page — processed, expired, already sent, just
 * sent, receipt cancelled, broken link — in the BA's frame: colour logo, the
 * message, then how to reach the branch (BA 2026-12-08, R-1380). Phone first;
 * from 1100px the card turns into two columns, message left and contacts right.
 */
export function QrNotice({ icon, title, text, contacts }: QrNoticeProps) {
  return (
    <main className="pir-qn">
      <section className="pir-qn__card">
        <div className="pir-qn__message">
          <img className="pir-qn__logo" src="/logo-full.png" alt={t("PublicInvoiceRequest:LogoAlt")} />
          <hr className="pir-qn__divider" />
          <span className="pir-qn__icon">{icon}</span>
          <h1 className="pir-qn__title">{title}</h1>
          <p className="pir-qn__text">{text}</p>
        </div>
        {contacts && <Contacts contacts={contacts} />}
        <p className="pir-qn__thanks">{t("PublicInvoiceRequest:Thanks")}</p>
      </section>
    </main>
  );
}

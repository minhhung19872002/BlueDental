import { Link } from "react-router-dom";
import { Popover } from "antd";
import { planPaymentPath } from "@/lib/receiptTab";
import { t } from "@/lib/i18n";

interface SlipRef {
  id: string;
  code: string;
}

interface Props {
  patientId: string;
  branchId: string;
  slips: SlipRef[];
}

/** A cell never grows past three lines (BA 2026-12-18). */
const MAX_LINES = 3;
/** Past that, two slips stay and the third line reads "+N phiếu". */
const SHOWN_WHEN_FOLDED = MAX_LINES - 1;

/** DT2 before DT10: slips read in the order they were opened. */
const bySlipCode = (left: SlipRef, right: SlipRef) =>
  left.code.localeCompare(right.code, undefined, { numeric: true });

function SlipList({ patientId, branchId, slips }: Props) {
  return (
    <ul className="receipt-slip-links">
      {slips.map((slip) => (
        <li key={slip.id}>
          <Link to={planPaymentPath(patientId, slip.id, branchId)}>{slip.code}</Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Every treatment slip a receipt pays, one per line, each opening that slip's
 * Thanh toán tab (F-101) — the "Số phiếu điều trị" / "Kế hoạch điều trị" cell
 * of the receipt tables. More than three fold into "+N phiếu", which lists the
 * rest, still as links.
 */
export function ReceiptSlipLinks({ patientId, branchId, slips: unsorted }: Props) {
  if (unsorted.length === 0) return "—";
  const slips = [...unsorted].sort(bySlipCode);
  if (slips.length <= MAX_LINES) {
    return <SlipList patientId={patientId} branchId={branchId} slips={slips} />;
  }

  const hidden = slips.slice(SHOWN_WHEN_FOLDED);
  return (
    <div>
      <SlipList patientId={patientId} branchId={branchId} slips={slips.slice(0, SHOWN_WHEN_FOLDED)} />
      <Popover
        trigger="click"
        placement="bottomLeft"
        content={<SlipList patientId={patientId} branchId={branchId} slips={hidden} />}
      >
        <button type="button" className="receipt-slip-links-more">
          {t("Treatment:Payment:MoreSlips", hidden.length)}
        </button>
      </Popover>
    </div>
  );
}

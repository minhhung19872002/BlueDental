import { Tooltip } from "antd";

interface TreatmentContentCellProps {
  lines: string[];
}

function ContentList({ lines, className }: { lines: string[]; className: string }) {
  return (
    <ul className={className}>
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}

/**
 * Nội dung điều trị (R-1388) — the công đoạn lines read-only, "- " bullets as
 * LỊCH SỬ ĐIỀU TRỊ shows them. The cell keeps three lines; hovering shows all.
 */
export function TreatmentContentCell({ lines }: TreatmentContentCellProps) {
  if (lines.length === 0) return <>—</>;
  return (
    <Tooltip
      placement="topLeft"
      title={<ContentList lines={lines} className="cskh-treatment-content" />}
    >
      <div className="cskh-treatment-content-clip" data-testid="cskh-treatment-content">
        <ContentList lines={lines} className="cskh-treatment-content" />
      </div>
    </Tooltip>
  );
}

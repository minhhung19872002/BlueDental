import { createContext, useContext, useMemo, type HTMLAttributes } from "react";
import { Button, Tooltip } from "antd";
import { CopyOutlined, DeleteOutlined, EditOutlined, HolderOutlined } from "@ant-design/icons";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ColumnsType } from "antd/es/table";
import type { CatalogEntryDto } from "../api/taxonomyApi";
import { DataTable } from "@/components/DataTable";
import { LetterAvatar } from "@/components/LetterAvatar";
import { useDragReorder, type DragReorder } from "@/hooks/useDragReorder";
import { t } from "@/lib/i18n";
import { formatDateTime } from "@/utils/format";
import { ComboExpandedRow, ComboNameCell, ComboPriceCell } from "./ComboEntryParts";
import { ServicePriceCell } from "./ServicePriceCell";

interface Props {
  entries: CatalogEntryDto[];
  /** Header of the name column, e.g. "Tên dịch vụ". */
  entityLabel: string;
  priced: boolean;
  /** Flat catalogs have no groups, so the group badge column is dropped. */
  showGroupColumn: boolean;
  /** Vật liệu nha khoa: the brand, origin and warranty columns (the group column gives the kind). */
  restoration?: boolean;
  /** Dịch vụ: the server-made code is not shown under the name (R-1341). */
  hideCode?: boolean;
  isLoading: boolean;
  emptyText?: string;
  canReorder: boolean;
  onEdit?: (entry: CatalogEntryDto) => void;
  onDelete?: (entry: CatalogEntryDto) => void;
  /** "Sao chép" — offered on combo rows only. */
  onCopy?: (entry: CatalogEntryDto) => void;
  onReorder: (fromIndex: number, toIndex: number) => void | Promise<void>;
  pagination: NonNullable<Parameters<typeof DataTable>[0]["pagination"]>;
}

/**
 * The drag state has to reach the row component antd builds for us, and antd
 * gives no way to pass props down to it — hence a context rather than a closure.
 */
const DragContext = createContext<DragReorder<CatalogEntryDto> | null>(null);

/**
 * One table row, wired for dragging.
 *
 * antd hands the row its key through `data-row-key`, which is what lets a row
 * component that antd constructed find its own entry in the drag state.
 */
function DraggableRow({ children, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  const drag = useContext(DragContext);
  const key = (rest as { "data-row-key"?: string })["data-row-key"];

  if (!drag || !key) {
    return <tr {...rest}>{children}</tr>;
  }

  return (
    <tr
      {...rest}
      ref={drag.registerRow(key)}
      className={[rest.className, drag.draggingKey === key && "bd-cat-row--dragging"]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </tr>
  );
}

/**
 * Entry table of a catalog group.
 *
 * The grip is a real button, not a decoration: rows swap under the pointer as
 * it drags, and the same move is available from the keyboard once the grip has
 * focus, so the order is not reachable by pointer alone.
 */
export function CatalogEntryTable({
  entries,
  entityLabel,
  priced,
  showGroupColumn,
  restoration = false,
  hideCode = false,
  isLoading,
  emptyText,
  canReorder,
  onEdit,
  onDelete,
  onCopy,
  onReorder,
  pagination,
}: Props) {
  const drag = useDragReorder({
    items: entries,
    getKey: (entry) => entry.id,
    enabled: canReorder,
    onCommit: onReorder,
  });

  const rows = drag.items;

  const columns = useMemo<ColumnsType<CatalogEntryDto>>(() => {
    const list: ColumnsType<CatalogEntryDto> = [
      {
        key: "grip",
        title: <span className="bd-sr-only">{t("Taxonomy:Table:SortHandle")}</span>,
        width: 40,
        align: "center",
        render: (_, entry, index) => (
          <button
            type="button"
            disabled={!canReorder}
            title={t("Taxonomy:Table:SortHandleDrag")}
            aria-label={t("Taxonomy:Table:SortAriaLabel", entry.name)}
            {...drag.handleProps(entry.id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" && index > 0) {
                event.preventDefault();
                void onReorder(index, index - 1);
              }
              if (event.key === "ArrowDown" && index < rows.length - 1) {
                event.preventDefault();
                void onReorder(index, index + 1);
              }
            }}
            className={["bd-grip", !canReorder && "bd-grip--off"].filter(Boolean).join(" ")}
          >
            <HolderOutlined aria-hidden="true" />
          </button>
        ),
      },
      {
        key: "name",
        title: entityLabel,
        render: (_, entry) => entry.isCombo ? <ComboNameCell entry={entry} hideCode={hideCode} /> : (
          <div className="bd-cat-inline3">
            <LetterAvatar name={entry.name} />
            <div className="bd-min0">
              <p className={entry.isDeleted ? "bd-cat-name bd-cat-name--deleted" : "bd-cat-name"}>
                {entry.name}
              </p>
              {entry.code && !hideCode && <p className="bd-cat-subtle">{entry.code}</p>}
            </div>
          </div>
        ),
      },
    ];

    if (showGroupColumn) {
      list.push({
        key: "taxonomyName",
        title: t("Taxonomy:Table:ClassificationGroup"),
        width: 150,
        render: (_, entry) =>
          entry.taxonomyName ? (
            <span className="bd-cat-chip">{entry.taxonomyName}</span>
          ) : (
            <span className="bd-muted-text">—</span>
          ),
      });
    }

    if (restoration) {
      const text = (value: string | null | undefined) =>
        value ? <span>{value}</span> : <span className="bd-muted-text">—</span>;
      list.push(
        { key: "brand", title: t("Taxonomy:Restoration:Brand"), width: 130, render: (_, entry) => text(entry.restoration?.brand) },
        { key: "origin", title: t("Taxonomy:Restoration:Origin"), width: 110, render: (_, entry) => text(entry.restoration?.origin) },
        { key: "warranty", title: t("Taxonomy:Restoration:Warranty"), width: 100, render: (_, entry) => text(entry.restoration?.warranty) },
      );
    }

    if (priced) {
      list.push({
        key: "price",
        title: t("Taxonomy:Table:Price"),
        width: 144,
        align: "right",
        render: (_, entry) => entry.isCombo ? <ComboPriceCell entry={entry} /> : <ServicePriceCell entry={entry} />,
      });
    }

    list.push(
      {
        key: "lastModificationTime",
        title: t("Taxonomy:Table:LastUpdated"),
        width: 144,
        render: (_, entry) => (
          <span className="bd-cat-num">
            {formatDateTime(entry.lastModificationTime ?? entry.creationTime)}
          </span>
        ),
      },
      ...((onEdit || onDelete) ? [{
        key: "actions" as const,
        title: t("Common:Actions"),
        width: onCopy ? 100 : 84,
        align: "center" as const,
        fixed: "right" as const,
        render: (_: unknown, entry: CatalogEntryDto) => (
          <div className="bd-cat-rowactions">
            {onCopy && entry.isCombo && (
              <Tooltip title={t("Taxonomy:Combo:Copy")}>
                <Button
                  type="text"
                  size="small"
                  icon={<CopyOutlined />}
                  aria-label={t("Taxonomy:Combo:CopyAriaLabel", entry.name)}
                  onClick={() => onCopy(entry)}
                />
              </Tooltip>
            )}
            {onEdit && (
              <Tooltip title={t("Common:Edit")}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  aria-label={t("Common:EditAriaLabel", entry.name)}
                  onClick={() => onEdit(entry)}
                />
              </Tooltip>
            )}
            {onDelete && !entry.isDeleted && (
              <Tooltip title={t("Common:Delete")}>
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("Common:DeleteAriaLabel", entry.name)}
                  onClick={() => onDelete(entry)}
                />
              </Tooltip>
            )}
          </div>
        ),
      }] : []),
    );

    return list;
  }, [canReorder, drag, entityLabel, hideCode, onCopy, onDelete, onEdit, onReorder, priced, restoration, rows.length, showGroupColumn]);

  // Only combos open; a single service has nothing under it.
  const hasCombos = rows.some((entry) => entry.isCombo);

  return (
    <DragContext.Provider value={drag}>
      <DataTable<CatalogEntryDto>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={isLoading}
        pagination={pagination}
        locale={{ emptyText: emptyText ?? t("Common:NoData") }}
        components={{ body: { row: DraggableRow } }}
        expandable={
          hasCombos
            ? {
                columnWidth: 36,
                rowExpandable: (entry) => entry.isCombo,
                expandedRowRender: (entry) => <ComboExpandedRow entry={entry} />,
                expandIcon: ({ expanded, expandable, record, onExpand }) =>
                  expandable ? (
                    <button
                      type="button"
                      className="bd-combo-expand"
                      aria-expanded={expanded}
                      aria-label={t(expanded ? "Taxonomy:Combo:Collapse" : "Taxonomy:Combo:Expand", record.name)}
                      onClick={(event) => onExpand(record, event)}
                    >
                      {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                  ) : null,
              }
            : undefined
        }
      />
    </DragContext.Provider>
  );
}

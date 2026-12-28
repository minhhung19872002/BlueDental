import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { useAbility } from "@/hooks/useAbility";
import { t } from "@/lib/i18n";
import { notifyApiError, notifyError } from "@/lib/notify";
import {
  useCreateProcedureStepTemplate,
  useDeleteProcedureStepTemplate,
  useProcedureStepTemplates,
  useUpdateProcedureStepTemplate,
  type ProcedureStepTemplateDto,
} from "../../../../api/procedureStepTemplateApi";
import { anchorUnder } from "../suggestions/sheetCaret";
import { readStepLines, showStepsButton, stepsButtonAt, stepsCellOf, writeStepLines } from "./procedureStepsCell";

/** Where the list hangs: under the button, its right edge on the button's, in the page's pixels. */
export interface StepsAnchor {
  right: number;
  top: number | null;
  bottom: number | null;
  room: number;
}

export type StepsNaming = { mode: "create" } | { mode: "update"; template: ProcedureStepTemplateDto };

/** Writes on the sheet as one step for Ctrl+Z, and reports it as an edit. */
export type SheetEdit = (action: () => void) => void;

/** The open sheet the button is on, and what writes on it. */
interface Sheet {
  doc: Document;
  cell: HTMLTableCellElement;
  edit: SheetEdit;
}

const NO_DETACH = () => undefined;

/**
 * "Trình tự phẫu thuật/ thủ thuật" đã lưu on mẫu 7 (BA 2026-12-28, R-1397).
 *
 * The button on the TRÌNH TỰ cell opens the list under it: "Tự điền" first,
 * which empties the cell, then the saved ones, each filling the cell with its
 * lines. Either is a step Ctrl+Z takes back, and an edit like typing: the
 * sheet keeps it once its own Lưu is pressed.
 *
 * Under the list, for "Quản lý" of the records alone (admin by default, as for
 * "Mẫu lược đồ"): "Lưu" keeps the cell's lines under a new name; once one is
 * picked, "Xoá" deletes it and "Cập nhật" asks its name again and keeps the
 * cell's lines as they are now. The server refuses anyone else, and the
 * buttons are not offered to them.
 *
 * The list lives on the page, not in the sheet's own document — printing
 * copies that document, and the list must never reach paper.
 */
export function useSheetProcedureSteps(frame: RefObject<HTMLIFrameElement | null>, enabled: boolean) {
  const canManage = useAbility("patientMedicalRecord").can("manage");
  const list = useProcedureStepTemplates(enabled);
  const create = useCreateProcedureStepTemplate();
  const update = useUpdateProcedureStepTemplate();
  const remove = useDeleteProcedureStepTemplate();

  const [anchor, setAnchor] = useState<StepsAnchor | null>(null);
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [naming, setNaming] = useState<StepsNaming | null>(null);
  const [deleting, setDeleting] = useState<ProcedureStepTemplateDto | null>(null);
  const sheet = useRef<Sheet | null>(null);

  const templates = useMemo(() => list.data ?? [], [list.data]);
  // Gone from the list — deleted here or elsewhere — and the cell is no longer tied to it.
  const picked = templates.find((template) => template.id === pickedId) ?? null;

  const close = useCallback(() => setAnchor(null), []);

  const openAt = useCallback(
    (button: Element) => {
      const iframe = frame.current;
      const doc = sheet.current?.doc;
      if (!iframe || !doc) return;
      const box = iframe.getBoundingClientRect();
      const scale = box.width / (doc.documentElement.clientWidth || box.width);
      const under = anchorUnder(iframe, doc, button);
      setAnchor({
        right: Math.max(8, window.innerWidth - (box.left + button.getBoundingClientRect().right * scale)),
        top: under.top,
        bottom: under.bottom,
        room: under.room,
      });
    },
    [frame],
  );

  const attach = useCallback(
    (doc: Document, edit: SheetEdit) => {
      const cell = stepsCellOf(doc);
      if (!cell) return NO_DETACH;
      const hide = showStepsButton(cell);
      sheet.current = { doc, cell, edit };
      // A sheet opened anew is tied to no saved sequence.
      setPickedId(null);

      const onClick = (event: MouseEvent) => {
        const button = stepsButtonAt(event.target);
        if (!button) return;
        event.preventDefault();
        if (anchorRef.current) setAnchor(null);
        else openAt(button);
      };
      // A press anywhere else on the sheet closes the list.
      const onMouseDown = (event: MouseEvent) => {
        if (!stepsButtonAt(event.target)) setAnchor(null);
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") setAnchor(null);
      };

      doc.addEventListener("click", onClick);
      doc.addEventListener("mousedown", onMouseDown);
      doc.addEventListener("keydown", onKeyDown);
      return () => {
        doc.removeEventListener("click", onClick);
        doc.removeEventListener("mousedown", onMouseDown);
        doc.removeEventListener("keydown", onKeyDown);
        hide();
        if (sheet.current?.doc === doc) sheet.current = null;
        setAnchor(null);
      };
    },
    [openAt],
  );

  /** Writes the cell anew, as one step for Ctrl+Z. */
  const fill = useCallback((lines: readonly string[]) => {
    const open = sheet.current;
    open?.edit(() => writeStepLines(open.cell, lines));
  }, []);

  /** Whoever cannot save or delete has nothing left to do in the list once a choice is made. */
  const afterPick = useCallback(() => {
    if (!canManage) setAnchor(null);
  }, [canManage]);

  const pickManual = useCallback(() => {
    fill([]);
    setPickedId(null);
    afterPick();
  }, [fill, afterPick]);

  const pickTemplate = useCallback(
    (template: ProcedureStepTemplateDto) => {
      fill(template.lines);
      setPickedId(template.id);
      afterPick();
    },
    [fill, afterPick],
  );

  /** The cell's lines, or null — told why — when there is nothing written to keep. */
  const linesToKeep = useCallback((): string[] | null => {
    const lines = sheet.current ? readStepLines(sheet.current.cell) : [];
    if (lines.length > 0) return lines;
    notifyError(t("Patient:MedRecord:ProcedureStepsNothingToSave"));
    return null;
  }, []);

  const askName = useCallback(
    (next: StepsNaming) => {
      if (!linesToKeep()) return;
      setAnchor(null);
      setNaming(next);
    },
    [linesToKeep],
  );

  const submitName = useCallback(
    async (name: string) => {
      if (!naming) return;
      const lines = linesToKeep();
      if (!lines) return;
      try {
        if (naming.mode === "create") {
          const saved = await create.mutateAsync({ name, lines });
          setPickedId(saved.id);
          toast.success(t("Patient:MedRecord:ProcedureStepsSaved", saved.name));
        } else {
          const saved = await update.mutateAsync({ id: naming.template.id, name, lines });
          toast.success(t("Patient:MedRecord:ProcedureStepsUpdated", saved.name));
        }
        setNaming(null);
      } catch (error) {
        // The dialog stays open, so a name already used can be changed.
        notifyApiError(error);
      }
    },
    [naming, linesToKeep, create, update],
  );

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      if (pickedId === deleting.id) setPickedId(null);
      toast.success(t("Patient:MedRecord:ProcedureStepsDeleted", deleting.name));
      setDeleting(null);
    } catch (error) {
      notifyApiError(error);
    }
  }, [deleting, pickedId, remove]);

  return {
    attach,
    popup: anchor && {
      anchor,
      templates,
      loading: list.isLoading,
      failed: list.isError,
      pickedId: picked?.id ?? null,
      canManage,
      onManual: pickManual,
      onPick: pickTemplate,
      onSave: () => askName({ mode: "create" }),
      onUpdate: () => picked && askName({ mode: "update", template: picked }),
      onDelete: () => {
        if (!picked) return;
        setAnchor(null);
        setDeleting(picked);
      },
      onRetry: () => void list.refetch(),
      onClose: close,
    },
    naming: naming && {
      naming,
      saving: create.isPending || update.isPending,
      onSubmit: (name: string) => void submitName(name),
      onClose: () => setNaming(null),
    },
    deleting: deleting && {
      template: deleting,
      pending: remove.isPending,
      onConfirm: () => void confirmDelete(),
      onClose: () => setDeleting(null),
    },
  };
}

export type SheetProcedureSteps = ReturnType<typeof useSheetProcedureSteps>;
export type StepsPopup = NonNullable<SheetProcedureSteps["popup"]>;
export type StepsNamingDialog = NonNullable<SheetProcedureSteps["naming"]>;
export type StepsDeleting = NonNullable<SheetProcedureSteps["deleting"]>;

import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAbility } from "@/hooks/useAbility";
import { t } from "@/lib/i18n";
import { notifyApiError, notifyError } from "@/lib/notify";
import {
  DRAWING_TEMPLATE_SIDE,
  type DrawingTemplateSide,
  useCreateDrawingTemplate,
  useDeleteDrawingTemplate,
  useDrawingTemplates,
  useRenameDrawingTemplate,
  useReplaceDrawingTemplateImage,
} from "../../../../api/drawingTemplateApi";
import type { Scene } from "./sketch";
import type { SketchTemplate, SketchTemplateActions, SketchTemplateListState } from "./SketchTemplateList";
import type { TemplateNaming } from "./SketchTemplateNameDialog";
import { pictureOfFile, pictureOfUrl, pngBlobOf } from "./sketchPicture";
import { tabOfSide, templateSideLabel } from "./sketchTemplateSides";
import type { SketchPad } from "./useSketchCanvas";
import { useSketchTemplateTabs } from "./useSketchTemplateTabs";

/** The template the page came from or was last saved as, and the page as it was then. */
interface Link {
  id: string;
  baseline: Scene;
}

/** A template ready to go on a page already drawn on, once "Thay bản vẽ hiện tại?" is answered. */
interface Replacing {
  picture: CanvasImageSource;
  templateId: string;
}

/**
 * "Tải ảnh lên" and the saved templates of the drawing pad (R-1395).
 *
 * An image from the computer goes on the page as a picture to size, turn and
 * flip, over what is there. A template takes the place of the page — straight
 * away on a bare page, after "Thay bản vẽ hiện tại?" on one drawn on.
 *
 * The page remembers the template it came from, or was last saved as: the list
 * picks it out, and whoever manages templates is told when the page has moved
 * on from it and can put the page back into it ("Cập nhật mẫu") or save it as
 * another one. Saving, renaming, updating and deleting are for "Quản lý mẫu
 * lược đồ" alone; the server refuses anyone else, and the buttons are not
 * offered to them.
 *
 * R-1398: the list shows one tab at a time, Trái or Phải. A new template is
 * saved into the tab picked in the naming dialog (the open one to start with),
 * on top, and that tab is shown; the pencil also moves a template to the other
 * tab, on top there.
 */
export function useSketchTemplates(pad: SketchPad) {
  const canManage = useAbility("patientMedicalRecord").can("manage");
  const list = useDrawingTemplates();
  const create = useCreateDrawingTemplate();
  const rename = useRenameDrawingTemplate();
  const replaceImage = useReplaceDrawingTemplateImage();
  const remove = useDeleteDrawingTemplate();

  const [reading, setReading] = useState(false);
  const [replacing, setReplacing] = useState<Replacing | null>(null);
  const [naming, setNaming] = useState<TemplateNaming | null>(null);
  const [deleting, setDeleting] = useState<SketchTemplate | null>(null);
  const [link, setLink] = useState<Link | null>(null);

  // The page as it is when a picture has been read, not when it was asked for.
  const live = useRef(pad);
  live.current = pad;
  const latest = useRef(0);

  const templates = useMemo(() => list.data ?? [], [list.data]);
  const tabs = useSketchTemplateTabs(templates);
  const showTab = tabs.setSide;
  // Gone from the list — deleted here or elsewhere — and the page is no longer tied to it.
  const linked = (link && templates.find((template) => template.id === link.id)) ?? null;
  const edited = Boolean(linked && link && pad.scene !== link.baseline);

  const read = useCallback(
    async (load: () => Promise<HTMLCanvasElement>, unreadable: string, place: (picture: HTMLCanvasElement) => void) => {
      const ticket = ++latest.current;
      setReading(true);
      try {
        const picture = await load();
        if (ticket === latest.current) place(picture);
      } catch {
        if (ticket === latest.current) notifyError(unreadable);
      } finally {
        if (ticket === latest.current) setReading(false);
      }
    },
    [],
  );

  const applyTemplate = useCallback((picture: CanvasImageSource, templateId: string) => {
    setLink({ id: templateId, baseline: live.current.replaceBackdrop(picture) });
  }, []);

  const [updating, setUpdating] = useState(false);
  const updateLinked = async () => {
    if (!linked) return;
    // Words still being typed are put down first, and the page taken once they are on it.
    if (live.current.typing) live.current.commitText();
    setUpdating(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const { scene, toFlatPng } = live.current;
    const png = toFlatPng();
    try {
      if (!png) return notifyError(t("Patient:MedRecord:TemplateEmpty"));
      await replaceImage.mutateAsync({ id: linked.id, png: pngBlobOf(png) });
      setLink({ id: linked.id, baseline: scene });
      toast.success(t("Patient:MedRecord:TemplateUpdated", linked.name));
    } catch (error) {
      notifyApiError(error);
    } finally {
      setUpdating(false);
    }
  };

  const actions: SketchTemplateActions = {
    onUpload: (file) =>
      void read(() => pictureOfFile(file), t("Patient:MedRecord:ImageUnreadable"), (picture) =>
        live.current.addPicture(picture),
      ),
    onUse: (template) =>
      void read(() => pictureOfUrl(template.imageUrl), t("Patient:MedRecord:TemplateLoadFailed"), (picture) => {
        if (live.current.blank) applyTemplate(picture, template.id);
        else setReplacing({ picture, templateId: template.id });
      }),
    onSave: () => {
      // Words still being typed are put down first, so the picture taken has them.
      if (live.current.typing) live.current.commitText();
      setNaming({ mode: "create", side: tabs.side });
    },
    onUpdate: () => void updateLinked(),
    onUnlink: () => setLink(null),
    onRename: (template) =>
      setNaming({ mode: "rename", id: template.id, name: template.name, side: template.side }),
    onDelete: setDeleting,
    onTabChange: (tab) => tabs.setSide(DRAWING_TEMPLATE_SIDE[tab]),
    onReorder: tabs.moveTemplate,
  };

  const confirmReplace = useCallback(() => {
    if (replacing) applyTemplate(replacing.picture, replacing.templateId);
    setReplacing(null);
  }, [replacing, applyTemplate]);

  const submitName = useCallback(
    async (name: string, side: DrawingTemplateSide) => {
      if (!naming) return;
      try {
        if (naming.mode === "rename") {
          await rename.mutateAsync({ id: naming.id, name, side });
          toast.success(
            side === naming.side
              ? t("Patient:MedRecord:TemplateRenamed")
              : t("Patient:MedRecord:TemplateMoved", name, templateSideLabel(side)),
          );
        } else {
          const { scene, toFlatPng } = live.current;
          const png = toFlatPng();
          if (!png) {
            setNaming(null);
            notifyError(t("Patient:MedRecord:TemplateEmpty"));
            return;
          }
          const saved = await create.mutateAsync({ name, side, png: pngBlobOf(png) });
          // The new template is shown where it went: on top of its tab.
          showTab(saved.side);
          // What is drawn from here on is a change to the template just saved.
          setLink({ id: saved.id, baseline: scene });
          toast.success(t("Patient:MedRecord:TemplateSaved"));
        }
        setNaming(null);
      } catch (error) {
        notifyApiError(error);
      }
    },
    [naming, rename, create, showTab],
  );

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
      toast.success(t("Patient:MedRecord:TemplateDeleted"));
    } catch (error) {
      notifyApiError(error);
    }
  }, [deleting, remove]);

  const state: SketchTemplateListState = {
    tab: tabOfSide(tabs.side),
    templates: tabs.tabTemplates,
    loading: list.isLoading,
    failed: list.isError,
    busy: reading || updating || pad.loading,
    editing: linked && { template: linked, edited: canManage && edited, updating },
  };

  return {
    canManage,
    state,
    actions,
    replace: {
      open: replacing !== null,
      /** Changes to the template the page came from would go with the page. */
      unsavedTemplate: canManage && edited && linked ? linked.name : null,
      onConfirm: confirmReplace,
      onClose: () => setReplacing(null),
    },
    naming: naming && {
      naming,
      saving: create.isPending || rename.isPending,
      onSubmit: (name: string, side: DrawingTemplateSide) => void submitName(name, side),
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

export type SketchTemplatesWorkflow = ReturnType<typeof useSketchTemplates>;

import { t } from "@/lib/i18n";
import { DRAWING_TEMPLATE_SIDE, type DrawingTemplateSide } from "../../../../api/drawingTemplateApi";

/** The two tabs of saved templates (R-1398), Trái first — every template from before the tabs is there. */
export type TemplateTab = keyof typeof DRAWING_TEMPLATE_SIDE;

export const TEMPLATE_TABS: readonly TemplateTab[] = ["left", "right"];

const TAB_LABEL_KEYS: Record<TemplateTab, string> = {
  left: "Patient:MedRecord:TemplateSideLeft",
  right: "Patient:MedRecord:TemplateSideRight",
};

export function tabOfSide(side: DrawingTemplateSide): TemplateTab {
  return side === DRAWING_TEMPLATE_SIDE.right ? "right" : "left";
}

export function templateTabLabel(tab: TemplateTab): string {
  return t(TAB_LABEL_KEYS[tab]);
}

export function templateSideLabel(side: DrawingTemplateSide): string {
  return templateTabLabel(tabOfSide(side));
}

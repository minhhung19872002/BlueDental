import { useEffect, useState } from "react";
import { Form, type FormInstance } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useAbility } from "@/hooks/useAbility";
import { useAuthStore } from "@/features/auth/store/authStore";
import {
  LABO_CHECK_CONCLUSION,
  LABO_TOOTH_RESULT,
  type LaboCheckConclusion,
  type LaboOrderDto,
  type LaboOrderToothDto,
} from "@/features/labo/api/laboApi";
import { useCheckLaboOrder, useReceiveLaboOrder } from "@/features/labo/api/laboMutations";
import { useLaboPictureTiles, type LaboPictureTiles } from "../order-dialogs/useLaboPictureTiles";
import type { LaboLiveCheck } from "./laboCheckHistory";
import {
  checkVerdict,
  dueTeeth,
  failedTeeth,
  isCheckOpen,
  latestReturnNote,
  openRound,
  receiveRoundNo,
  toothKey,
  type LaboCheckVerdict,
  type LaboToothPicks,
} from "./laboCheckRules";
import { orderedFaces } from "./laboToothFaces";

export interface LaboCheckValues {
  receivedAt?: Dayjs;
  receivedQuantity?: number;
  teeth?: LaboToothPicks;
  returnedAt?: Dayjs;
  redeliveryDueAt?: Dayjs;
}

export interface LaboCheckForm {
  form: FormInstance<LaboCheckValues>;
  editable: boolean;
  /** «Kiểm tra Labo» was pressed: the delivery is in and B. lists the teeth (P3110 REQ-D4). */
  started: boolean;
  busy: boolean;
  roundNo: number;
  receiverName: string;
  /** The teeth B. lists for a result; the passed ones stay passed. */
  teeth: LaboOrderToothDto[];
  picks: LaboToothPicks | undefined;
  verdict: LaboCheckVerdict;
  /** The Lỗi teeth now: what Trả hàng bị lỗi sends back. */
  failed: number[];
  /** One set per tooth: a Lỗi tooth's Hình ảnh lỗi, a Đạt tooth's own (R-1110). */
  tiles: LaboPictureTiles;
  /** A Lỗi tooth left without Hình ảnh lỗi after a refused Trả hàng bị lỗi (REQ-D6, R-1093). */
  picturesMissing: (tooth: number) => boolean;
  /** The Lỗi groups folded with «Thu gọn». */
  collapsed: ReadonlySet<number>;
  toggleCollapsed: (tooth: number) => void;
  /** The check on screen, for the history's "đang nhập" round. */
  live: LaboLiveCheck | null;
  start: () => Promise<void>;
  /** «Đạt tất cả» (Labo 2 v2, R-1151): every due tooth Đạt at once. */
  passAll: () => void;
  conclude: (conclusion: LaboCheckConclusion) => Promise<void>;
}

const RECEIVE_FIELDS = ["receivedAt", "receivedQuantity"];
const RETURN_FIELDS = ["returnedAt", "redeliveryDueAt"];

/**
 * Tab 2 "Nhận hàng & kiểm tra": A. records the delivery, «Kiểm tra Labo»
 * saves it and opens B., where each tooth is Đạt or Lỗi with its own Mô tả
 * gửi Labo and Hình ảnh lỗi (P3110 REQ-D4–D6). A conclusion first saves the
 * delivery again — the server amends an open round, so that is harmless.
 * `readOnly` (R-1120) shows the check as it stands, whatever the right.
 */
export function useLaboCheckForm(order: LaboOrderDto, onDone: () => void, readOnly = false): LaboCheckForm {
  const ability = useAbility("treatmentLabo");
  const userName = useAuthStore((s) => s.user?.name) ?? "";
  const receive = useReceiveLaboOrder();
  const check = useCheckLaboOrder();
  const tiles = useLaboPictureTiles();
  const [form] = Form.useForm<LaboCheckValues>();
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [picturesChecked, setPicturesChecked] = useState(false);

  const round = openRound(order);
  const teeth = dueTeeth(order);
  const numbers = teeth.map((tooth) => tooth.toothNumber);
  const picks = Form.useWatch("teeth", form);
  const redeliveryDueAt = Form.useWatch("redeliveryDueAt", form);
  const failed = failedTeeth(numbers, picks);

  useEffect(() => {
    form.setFieldsValue({
      receivedAt: round ? dayjs(round.receivedAt) : dayjs(),
      receivedQuantity: round?.receivedQuantity ?? order.quantity,
      returnedAt: dayjs(),
    });
  }, [form, round?.receivedAt, round?.receivedQuantity, order.quantity]);

  // A tooth that went back starts from the note it went back with (REQ-D6).
  // The order is refetched often; only a new round prefills again.
  const roundNo = round?.roundNo;
  useEffect(() => {
    if (roundNo === undefined) return;
    for (const tooth of order.teeth) {
      const note = latestReturnNote(order, tooth.toothNumber);
      const path: ["teeth", string, "note"] = ["teeth", toothKey(tooth.toothNumber), "note"];
      if (note && !form.getFieldValue(path)) form.setFieldValue(path, note);
    }
  }, [form, roundNo]);

  const receiveBody = (values: LaboCheckValues) => ({
    id: order.id,
    receivedAt: (values.receivedAt ?? dayjs()).toISOString(),
    receivedQuantity: values.receivedQuantity ?? order.quantity,
  });

  const validate = async (names: (string | string[])[]) => {
    try {
      await form.validateFields(names);
      return true;
    } catch {
      setCollapsed(new Set());
      form.scrollToField(form.getFieldsError().find((field) => field.errors.length)?.name ?? []);
      return false;
    }
  };

  const start = async () => {
    if (!(await validate(RECEIVE_FIELDS))) return;
    try {
      await receive.mutateAsync(receiveBody(form.getFieldsValue(true)));
      toast.success(t("Labo:Check:Started"));
    } catch {
      // The global MutationCache toasts the server's message.
    }
  };

  const conclude = async (conclusion: LaboCheckConclusion) => {
    const returning = conclusion !== LABO_CHECK_CONCLUSION.Pass;
    const toothFields = numbers.map((tooth) => ["teeth", toothKey(tooth), "result"]);
    const noteFields = failed.map((tooth) => ["teeth", toothKey(tooth), "note"]);
    // A Lỗi tooth ordered on Mặt răng names the faulty ones (R-1151); an older order has none to pick.
    const faultFields = teeth
      .filter((tooth) => failed.includes(tooth.toothNumber) && orderedFaces(tooth).length > 0)
      .map((tooth) => ["teeth", toothKey(tooth.toothNumber), "faults"]);
    // A slip with no tooth has no C. (R-1357): it goes back today with no Hẹn giao lại.
    const datesAsked = returning && order.teeth.length > 0;
    const returnFields = returning ? [...noteFields, ...faultFields, ...(datesAsked ? RETURN_FIELDS : [])] : [];
    if (!(await validate([...RECEIVE_FIELDS, ...toothFields, ...returnFields]))) return;
    const values: LaboCheckValues = form.getFieldsValue(true);
    // Every checked tooth sends its pictures, Đạt ones too (P0111_02, R-1110).
    const checked = numbers.filter((tooth) => values.teeth?.[toothKey(tooth)]?.result != null);
    const toothPictures = tiles.upload(checked).toothPictures;
    // P3110 REQ-D6: every Lỗi tooth carries its own Hình ảnh lỗi.
    const unpictured = returning
      ? failed.find((tooth) => !toothPictures.some((picture) => picture.tooth === tooth))
      : undefined;
    if (unpictured !== undefined) {
      setPicturesChecked(true);
      setCollapsed(new Set());
      toast.error(t("Labo:Check:PicturesRequired", unpictured));
      return;
    }
    try {
      await receive.mutateAsync(receiveBody(values));
      await check.mutateAsync({
        id: order.id,
        conclusion,
        teeth: numbers.map((tooth) => {
          const pick = values.teeth?.[toothKey(tooth)];
          const result = pick?.result ?? LABO_TOOTH_RESULT.Passed;
          if (result !== LABO_TOOTH_RESULT.Failed) return { toothNumber: tooth, result };
          return {
            toothNumber: tooth,
            result,
            note: pick?.note?.trim(),
            faultSurfaces: pick?.faults,
          };
        }),
        // Days only (R-1092): the server's "after" check then compares days too.
        returnedAt: datesAsked ? values.returnedAt?.startOf("day").toISOString() : undefined,
        redeliveryDueAt: datesAsked ? values.redeliveryDueAt?.startOf("day").toISOString() : undefined,
        toothPictures,
      });
      toast.success(t(returning ? "Labo:Check:Returned" : "Labo:Check:Passed"));
      tiles.reset([]);
      setPicturesChecked(false);
      onDone();
    } catch {
      // The global MutationCache toasts the server's message; the tab stays for the fix.
    }
  };

  const passAll = () =>
    form.setFields(
      numbers.map((tooth) => ({
        name: ["teeth", toothKey(tooth), "result"],
        value: LABO_TOOTH_RESULT.Passed,
        errors: [],
      })),
    );

  const toggleCollapsed = (tooth: number) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(tooth)) next.add(tooth);
      return next;
    });

  return {
    form,
    editable: !readOnly && ability.canUpdate && isCheckOpen(order),
    started: round !== undefined,
    busy: receive.isPending || check.isPending,
    roundNo: receiveRoundNo(order),
    receiverName: round?.receiverName ?? userName,
    teeth,
    picks,
    verdict: checkVerdict(numbers, picks),
    failed,
    tiles,
    picturesMissing: (tooth) => picturesChecked && tiles.tilesOf(tooth).length === 0,
    collapsed,
    toggleCollapsed,
    live: round ? { teeth: numbers, picks, redeliveryDueAt: redeliveryDueAt?.toISOString() } : null,
    start,
    passAll,
    conclude,
  };
}

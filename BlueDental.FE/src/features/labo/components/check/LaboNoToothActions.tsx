import { useState } from "react";
import { Button } from "antd";
import { CheckCircleOutlined, RollbackOutlined } from "@ant-design/icons";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { t } from "@/lib/i18n";
import { LABO_CHECK_CONCLUSION } from "@/features/labo/api/laboApi";
import type { LaboCheckForm } from "./useLaboCheckForm";

/**
 * The conclusion of a slip with no tooth (BA 2026-12-01, R-1357): «Trả hàng»
 * behind a confirm and «Xác nhận đạt», both live as soon as the check is open —
 * there is no tooth to judge first.
 */
export function LaboNoToothActions({ check }: { check: LaboCheckForm }) {
  const [asking, setAsking] = useState(false);

  const handleReturn = async () => {
    await check.conclude(LABO_CHECK_CONCLUSION.ReturnAll);
    setAsking(false);
  };

  return (
    <>
      <Button
        danger
        icon={<RollbackOutlined />}
        disabled={check.busy}
        onClick={() => setAsking(true)}
      >
        {t("Labo:Check:ReturnGoods")}
      </Button>
      <Button
        type="primary"
        className="pd-labo-btn-purple"
        icon={<CheckCircleOutlined />}
        loading={check.busy && !asking}
        disabled={check.busy}
        onClick={() => void check.conclude(LABO_CHECK_CONCLUSION.Pass)}
      >
        {t("Labo:Check:ConfirmPassed")}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t("Labo:Check:ReturnGoods")}
        message={t("Labo:Check:ReturnGoodsConfirm")}
        confirmLabel={t("Labo:Check:ReturnGoods")}
        pending={check.busy}
        onConfirm={() => void handleReturn()}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

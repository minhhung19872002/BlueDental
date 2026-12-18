import { useState } from "react";
import { Button, Checkbox, Input } from "antd";
import { FileSearchOutlined, FileTextOutlined, SearchOutlined } from "@ant-design/icons";
import { t } from "@/lib/i18n";
import { matchesSearch } from "@/utils/foldForSearch";
import { PaymentSlipGroup } from "./PaymentSlipGroup";
import type { PaymentForm } from "./usePaymentForm";

/**
 * "2. Dịch vụ theo từng phiếu" (F-101): each chosen slip's services that still
 * owe money, a folding group per slip. A newly ticked slip opens its group.
 */
export function PaymentServiceList({ payment }: { payment: PaymentForm }) {
  const { groups, lines, form } = payment;
  const [searching, setSearching] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const pickedCount = lines.filter((line) => form.picked.includes(line.id)).length;
  const anySlip = groups.length > 0;

  const setOpen = (slipId: string, open: boolean) =>
    setFolded((current) => {
      const next = new Set(current);
      if (open) next.delete(slipId);
      else next.add(slipId);
      return next;
    });

  return (
    <section>
      <h4 className="pd-newpay-head pd-newpay-head--split">
        <span>
          <FileTextOutlined /> {t("Patient:Payment:ServiceHeader")}
          <Button
            type="text"
            className="pd-newpay-search"
            icon={<SearchOutlined />}
            aria-label={t("Patient:Payment:SearchService")}
            aria-expanded={searching}
            disabled={!anySlip}
            onClick={() => setSearching((on) => !on)}
          />
        </span>
        {anySlip ? (
          <Checkbox
            checked={lines.length > 0 && pickedCount === lines.length}
            indeterminate={pickedCount > 0 && pickedCount < lines.length}
            disabled={lines.length === 0}
            onChange={(event) => payment.toggleAll(event.target.checked)}
          >
            {t("Patient:Payment:SelectAll")}
          </Checkbox>
        ) : null}
      </h4>

      {searching && anySlip ? (
        <Input
          autoFocus
          allowClear
          value={keyword}
          prefix={<SearchOutlined />}
          className="pd-newpay-searchbox"
          placeholder={t("Patient:Payment:SearchService")}
          onChange={(event) => setKeyword(event.target.value)}
        />
      ) : null}

      {anySlip ? (
        <div className="pd-newpay-groups">
          {groups.map((group) => (
            <PaymentSlipGroup
              key={group.slip.id}
              payment={payment}
              group={group}
              visible={group.lines.filter((line) =>
                matchesSearch(line.serviceName ?? line.code, keyword),
              )}
              open={!folded.has(group.slip.id)}
              onOpenChange={(open) => setOpen(group.slip.id, open)}
            />
          ))}
        </div>
      ) : (
        <div className="pd-newpay-noslip">
          <FileSearchOutlined />
          <b>{t("Patient:Payment:NoSlipTitle")}</b>
          <span>{t("Patient:Payment:NoSlipHint")}</span>
        </div>
      )}
      {anySlip && pickedCount === 0 ? (
        <p className="pd-newpay-error">{t("Patient:Payment:SelectMinOne")}</p>
      ) : null}
    </section>
  );
}

import { useCallback } from "react";
import { DatePicker, Form, Input, Radio, Segmented, Switch, Tooltip } from "antd";
import { Info } from "lucide-react";
import type { FormInstance } from "antd";
import { t } from "@/lib/i18n";
import { CurrencyInput } from "@/components/CurrencyInput";
import { FloatingField } from "@/components/FloatingField";
import { DISCOUNT_BASIS_CONFIG, type VoucherDiscountBasis } from "../api/voucherApi";
import type { VoucherFormValues } from "../types/voucherForm";
import { VoucherServicePicker } from "./VoucherServicePicker";
import { UnlimitedCheckbox } from "./UnlimitedCheckbox";
import { DATE_INPUT_FORMAT } from "@/utils/dateInput";

const DAY_LABEL_KEYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const DAY_VALUES = [1, 2, 3, 4, 5, 6, 7];

interface DayChipsProps {
  value?: number[];
  onChange?: (value: number[]) => void;
  disabled: boolean;
}

/* Controlled by Form.Item, so a toggle re-renders through onChange. */
function DayChipsInput({ value, onChange, disabled }: DayChipsProps) {
  const selected = value ?? [];

  const handleToggle = useCallback(
    (day: number) => {
      const next = selected.includes(day)
        ? selected.filter((d) => d !== day)
        : [...selected, day].sort((a, b) => a - b);
      onChange?.(next);
    },
    [selected, onChange],
  );

  return (
    <div className="voucher-days-row">
      {DAY_VALUES.map((day, i) => {
        const isSelected = !disabled && selected.includes(day);
        return (
          <button
            key={day}
            type="button"
            className={`voucher-day-chip${isSelected ? " voucher-day-chip--active" : ""}`}
            disabled={disabled}
            onClick={() => handleToggle(day)}
          >
            {t(DAY_LABEL_KEYS[i])}
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  form: FormInstance<VoucherFormValues>;
}

const BASIS_OPTIONS: VoucherDiscountBasis[] = ["total_value", "remaining"];

export function VoucherFormFields({ form }: Props) {
  const discountType = Form.useWatch("discountType", form) ?? "percentage";
  const scopeTarget = Form.useWatch("scopeTarget", form) ?? "service";
  const isDaysLimited = Form.useWatch("isDaysOfWeekLimited", form) ?? false;
  const noEndDate = Form.useWatch("noEndDate", form) === true;

  return (
    <>
      {/* ── Dates ── */}
      <div className="voucher-field-row">
        <FloatingField
          name="startDate"
          label={t("Voucher:StartDate")}
          required
          rules={[{ required: true, message: t("Voucher:DateRequired") }]}
        >
          <DatePicker format={DATE_INPUT_FORMAT} />
        </FloatingField>
        <div className="voucher-unlimited-field">
          <FloatingField
            name="endDate"
            label={t("Voucher:EndDateLabel")}
            required={!noEndDate}
            rules={noEndDate ? [] : [{ required: true, message: t("Voucher:DateRequired") }]}
          >
            <DatePicker format={DATE_INPUT_FORMAT} disabled={noEndDate} />
          </FloatingField>
          <UnlimitedCheckbox name="noEndDate" />
        </div>
      </div>

      {/* ── Discount: %/VNĐ toggle + value + max discount ── */}
      <div className="voucher-discount-row">
        <Form.Item name="discountType" noStyle>
          <Segmented
            options={[
              { label: "%", value: "percentage" },
              { label: t("Voucher:CurrencyLabel"), value: "fixed_amount" },
            ]}
          />
        </Form.Item>
        <FloatingField
          name="discountValue"
          label={t("Voucher:DiscountLabel")}
          required
          className="voucher-discount-value"
          rules={[
            { required: true, message: t("Voucher:DiscountRequired") },
            { type: "number", min: 1, message: t("Voucher:DiscountMin") },
            ...(discountType === "percentage"
              ? [{ type: "number" as const, max: 100, message: t("Voucher:DiscountMax100") }]
              : []),
          ]}
        >
          <CurrencyInput />
        </FloatingField>
        {discountType === "percentage" && (
          <FloatingField
            name="maxDiscountAmount"
            label={t("Voucher:MaxDiscountLabel")}
            className="voucher-discount-max"
          >
            <CurrencyInput />
          </FloatingField>
        )}
      </div>

      {/* ── Scope + discount basis (F-101) ── */}
      <div className="voucher-scope-row">
        <div className="voucher-scope-card">
          <div className="voucher-scope-label">
            {t("Voucher:ScopeLabel")} <span className="voucher-required-star">*</span>
          </div>
          <Form.Item name="scopeTarget" noStyle>
            <Radio.Group className="voucher-scope-options">
              <Radio value="service">{t("Voucher:ScopeService")}</Radio>
              <Radio value="treatment">{t("Voucher:ScopeTreatment")}</Radio>
            </Radio.Group>
          </Form.Item>
        </div>
        <div className="voucher-scope-card">
          <div className="voucher-scope-label">
            {t("Voucher:Basis")} <span className="voucher-required-star">*</span>
            <Tooltip title={t("Voucher:BasisHint")}>
              <Info className="voucher-scope-info" aria-label={t("Voucher:BasisHint")} />
            </Tooltip>
          </div>
          <Form.Item name="discountBasis" noStyle>
            <Radio.Group className="voucher-scope-options">
              {BASIS_OPTIONS.map((basis) => (
                <Radio key={basis} value={basis}>
                  {DISCOUNT_BASIS_CONFIG[basis].label()}
                </Radio>
              ))}
            </Radio.Group>
          </Form.Item>
        </div>
      </div>

      {scopeTarget === "service" && <VoucherServicePicker form={form} />}

      {scopeTarget === "treatment" && (
        <div className="voucher-min-order">
          <FloatingField
            name="minOrderValue"
            label={t("Voucher:MinOrderLabel2")}
            required
            rules={[{ required: true, message: t("Voucher:MinOrderRequired") }]}
          >
            <CurrencyInput />
          </FloatingField>
          <div className="voucher-form-hint">
            {t("Voucher:MinOrderHint")}
          </div>
        </div>
      )}

      {/* ── Days of week ── */}
      <div className="voucher-days-section">
        <div className="voucher-days-header">
          <span>{t("Voucher:DayLimit")}</span>
          <Form.Item name="isDaysOfWeekLimited" valuePropName="checked" noStyle>
            <Switch />
          </Form.Item>
        </div>
        <Form.Item name="daysOfWeek" noStyle>
          <DayChipsInput disabled={!isDaysLimited} />
        </Form.Item>
      </div>

      {/* ── Exclusivity card ── */}
      <div className="voucher-exclusive-card">
        <div className="voucher-exclusive-row">
          <div>
            <div className="voucher-exclusive-title">{t("Voucher:ExclusiveToggle")}</div>
            <div className="voucher-exclusive-desc">
              {t("Voucher:ExclusiveHint")}
            </div>
          </div>
          {/* The switch means "cho phép kết hợp" — ON stores isExclusive: false. */}
          <Form.Item
            name="isExclusive"
            noStyle
            getValueProps={(value: boolean) => ({ checked: !value })}
            getValueFromEvent={(checked: boolean) => !checked}
          >
            <Switch />
          </Form.Item>
        </div>
      </div>

      {/* ── Description ── */}
      <Form.Item name="description">
        <Input.TextArea rows={4} placeholder={t("Voucher:DescriptionPlaceholder")} />
      </Form.Item>
    </>
  );
}


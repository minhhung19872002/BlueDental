import { AutoComplete, Col, DatePicker, Input, Row, Select } from "antd";
import { FloatingField } from "@/components/FloatingField";
import { t } from "@/lib/i18n";
import { matchesSearch } from "@/utils/foldForSearch";
import { useStaffPositions, useStaffProfessionalTitles } from "../api/staffQueries";
import { CONTRACT_TYPES } from "../api/staffApi";

const DATE_FORMAT = "DD/MM/YYYY";

interface Suggestion {
  value: string;
}

const toSuggestions = (values: readonly string[]): Suggestion[] => values.map((value) => ({ value }));

const filterSuggestion = (input: string, option?: Suggestion) => matchesSearch(option?.value, input);

/**
 * Cụm 11 mục 1 — "Hồ sơ công việc" on the staff dialog: chức vụ, chức danh,
 * danh xưng, chứng chỉ hành nghề and hợp đồng. Chức vụ and Chức danh are typed
 * freely and suggest the ones the clinic already uses; the server checks the
 * dates hold together. Danh xưng (e.g. "BS.CKII. Bùi Văn Tới") is how the
 * medical records print the doctor; Chức danh (e.g. "Bs phụ trách chuyên môn")
 * goes beside "Chức danh:" on mẫu 6 (BA 2026-12-21, R-1393).
 */
export function StaffEmploymentFields() {
  const { data: positions = [] } = useStaffPositions();
  const { data: professionalTitles = [] } = useStaffProfessionalTitles();

  return (
    <div className="staff-employment">
      <div className="staff-employment__title">{t("Staff:Section:Employment")}</div>
      <Row gutter={[16, { xs: 20, sm: 12 }]}>
        <Col xs={24} sm={8}>
          <FloatingField name="position" label={t("Staff:Position")}>
            <AutoComplete options={toSuggestions(positions)} filterOption={filterSuggestion}>
              <Input maxLength={100} />
            </AutoComplete>
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="professionalTitle" label={t("Staff:ProfessionalTitle")}>
            <AutoComplete options={toSuggestions(professionalTitles)} filterOption={filterSuggestion}>
              <Input maxLength={100} />
            </AutoComplete>
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="jobTitle" label={t("Staff:JobTitle")}>
            <Input maxLength={100} />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="contractType" label={t("Staff:ContractType")}>
            <Select
              allowClear
              options={CONTRACT_TYPES.map((value) => ({ value, label: t(`Staff:ContractType:${value}`) }))}
            />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="contractStartDate" label={t("Staff:ContractStartDate")}>
            <DatePicker format={DATE_FORMAT} className="staff-employment__date" />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField
            name="contractEndDate"
            label={t("Staff:ContractEndDate")}
            dependencies={["contractStartDate"]}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value) {
                  const start = getFieldValue("contractStartDate");
                  return !value || !start || !value.isBefore(start, "day")
                    ? Promise.resolve()
                    : Promise.reject(new Error(t("Staff:ContractEndBeforeStart")));
                },
              }),
            ]}
          >
            <DatePicker format={DATE_FORMAT} className="staff-employment__date" />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="practiceCertificateNumber" label={t("Staff:PracticeCertificateNumber")}>
            <Input maxLength={50} />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="practiceCertificateIssuedOn" label={t("Staff:PracticeCertificateIssuedOn")}>
            <DatePicker
              format={DATE_FORMAT}
              className="staff-employment__date"
              disabledDate={(day) => day.isAfter(new Date(), "day")}
            />
          </FloatingField>
        </Col>
        <Col xs={24} sm={8}>
          <FloatingField name="practiceCertificateIssuedPlace" label={t("Staff:PracticeCertificateIssuedPlace")}>
            <Input maxLength={200} />
          </FloatingField>
        </Col>
      </Row>
    </div>
  );
}

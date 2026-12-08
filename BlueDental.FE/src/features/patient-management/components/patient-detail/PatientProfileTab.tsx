import { useMemo, useState, type ReactNode } from "react";
import { Button } from "antd";
import { useNavigate } from "react-router-dom";
import {
  CalendarOutlined,
  CompassOutlined,
  CreditCardOutlined,
  DollarOutlined,
  EditOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  IdcardOutlined,
  MailOutlined,
  MedicineBoxOutlined,
  MoneyCollectOutlined,
  PhoneOutlined,
  PlusOutlined,
  UserOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useAppointmentList } from "@/features/appointments/api/appointmentQueries";
import { AppointmentEditorModal } from "@/features/appointments/components/AppointmentEditorModal";
import { DataTable } from "@/components/DataTable";
import { PatientTagChip, PatientTagPicker } from "@/components/PatientTagPicker";
import {
  SERVICE_LINE_STATUS,
  usePatientAccount,
  useTreatmentPlans,
} from "@/features/treatment-management/api/treatmentPlanApi";
import { useReExaminations, useTreatmentStages } from "@/features/treatment-management/api/stageApi";
import { usePatientDiagnoses } from "@/features/treatment-management/api/consultingQueries";
import { planDetailPath } from "@/features/treatment-management/components/plan/planTypes";
import { PLAN_TAB } from "@/features/treatment-management/components/plan-detail/planDetailTypes";
import { CATALOG_GROUP, useCatalogOptions } from "@/hooks/useCatalogOptions";
import { usePatientTagOptions } from "@/hooks/usePatientTagOptions";
import { useAbility } from "@/hooks/useAbility";
import { useTablePagination } from "@/hooks/useTablePagination";
import { countedTotal } from "@/utils/countedTotal";
import { useCurrentBranchId } from "@/lib/clinicBranch";
import { getLocale, t } from "@/lib/i18n";
import { formatDate, formatMoneyUnit } from "@/utils/format";
import type { PatientDto } from "../../types/patient";
import { GENDER, GUARDIAN_LIMITS, type GenderCode } from "../../types/patient";
import { ageByYear, RELATION_LABEL, requiresGuardian } from "../../utils/guardian";
import { PatientEditorDialog } from "../PatientEditorDialog";
import { PatientGuardianSection } from "./PatientGuardianSection";
import { PatientSharedPhoneSection } from "./PatientSharedPhoneSection";
import { AppointmentDoctorPicker } from "./AppointmentDoctorPicker";
import { DesignatedDoctorPicker } from "./DesignatedDoctorPicker";
import { ReceptionSteps } from "./ReceptionSteps";
import { CreatePaymentDialog } from "./CreatePaymentDialog";
import { TreatmentStageDialog } from "./TreatmentStageDialog";
import { StageFollowUpDialog } from "./stage/StageFollowUpDialog";
import { ExaminationReasonDialog, PatientPaymentDialog } from "./PatientProfileDialogs";
import { RecallDialog } from "./stage/RecallDialog";
import { ServiceDetailDialog } from "./stage/ServiceDetailDialog";
import { treatmentColumns } from "./treatmentColumns";
import { buildTreatmentRows, regroupByDay, type TreatmentRow } from "./treatmentRows";

interface Props {
  patient: PatientDto;
}

const genderLabels: Record<GenderCode, string> = {
  [GENDER.Male]: "Common:Gender:Male",
  [GENDER.Female]: "Common:Gender:Female",
  [GENDER.Other]: "Common:Gender:Other",
  [GENDER.PreferNotToSay]: "Common:Gender:PreferNotToSay",
};

function ageOf(date: string | null) {
  if (!date) return null;
  const birth = new Date(date);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
  return age;
}

/**
 * "SĐT của Mẹ - Trần Thị Hoa" under Số điện thoại, when the number on the
 * record is a guardian's own (BA mock 2026-10-07) — a child often has none.
 */
function phoneOwnerOf(patient: PatientDto): string | null {
  const digits = (value: string | null) => (value ?? "").replace(/\D/g, "");
  const phone = digits(patient.phoneNumber);
  if (!phone) return null;
  const owner = (patient.guardians ?? []).find((guardian) => digits(guardian.phone) === phone);
  return owner ? t("Patient:Guardian:PhoneOf", t(RELATION_LABEL[owner.relation]), owner.fullName) : null;
}

function InfoItem({
  icon,
  label,
  value,
  wide,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "pd-info pd-info--wide" : "pd-info"}>
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value || "—"}</strong>
      </div>
    </div>
  );
}


/**
 * A fact stated on one line — "Tiểu sử bệnh: Chưa có dữ liệu" — which is how
 * the reference writes the three notes beside the visit reason. The stacked
 * label/value of {@link InfoItem} is for the identity card beside it.
 */
function FactItem({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="pd-fact">
      <span>{icon}</span>
      <p>
        <b>{label}:</b> {value || "—"}
      </p>
    </div>
  );
}

/** "Thứ năm, 20-08-2026", as the appointment card names the day. */
function formatWeekday(value: string) {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "—";
  const weekday = at.toLocaleDateString(getLocale(), { weekday: "long" });
  const day = String(at.getDate()).padStart(2, "0");
  const month = String(at.getMonth() + 1).padStart(2, "0");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${day}-${month}-${at.getFullYear()}`;
}

function formatClock(value: string) {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "--:--";
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

function minutesBetween(from: string, to: string | null | undefined) {
  if (!to) return 0;
  const minutes = (new Date(to).getTime() - new Date(from).getTime()) / 60000;
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0;
}

export function PatientProfileTab({ patient }: Props) {
  const branchId = useCurrentBranchId();
  const navigate = useNavigate();
  const patientAbility = useAbility("patient");
  const appointmentAbility = useAbility("appointment");
  const stageAbility = useAbility("treatmentStage");
  // The "Các chẩn đoán" chip reads the phiếu chẩn đoán — treatmentDiagnosis.read.
  const diagnosisAbility = useAbility("treatmentDiagnosis");
  const paymentAbility = useAbility("payment");
  const [editing, setEditing] = useState(false);
  const [creatingAppointment, setCreatingAppointment] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payingRow, setPayingRow] = useState<TreatmentRow | null>(null);
  const [stageRow, setStageRow] = useState<TreatmentRow | null>(null);
  /** The finished công đoạn a "Tạo tái khám" row is acting on. */
  const [recallStageId, setRecallStageId] = useState<string | null>(null);
  const [detailStageId, setDetailStageId] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const pagination = useTablePagination(20);
  /*
   * The slips come from the treatment list (treatmentConsultation.read), not
   * from patient-account: that one is money and needs payment.read, and a
   * dentist without it must still see the treatment history — only the
   * payment buttons go.
   */
  const plansQuery = useTreatmentPlans(patient.id, branchId);
  const plans = plansQuery.data?.items;
  const { data: account } = usePatientAccount(patient.id, branchId, paymentAbility.canRead);
  /*
   * The whole history in one request, because the table paginates and groups by
   * day in the browser: the công đoạn and the tái khám rows are two collections
   * merged into one ordering, which cannot be paged server-side independently.
   *
   * 1000 is ABP's own MaxMaxResultCount, so this is as much as one request can
   * ask for. It was 200, and because the server orders stages by
   * (TreatmentServiceId, SequenceNumber) rather than by date, the cap dropped
   * whole service lines — a newly added công đoạn simply never appeared in the
   * table, on any page (R-273). Past 1000 rows the same truncation returns; the
   * real fix is the reference's own server-paged timeline endpoint, recorded in
   * docs/clone/unknowns.md.
   */
  const patientStages = useTreatmentStages(
    { patientId: patient.id, clinicBranchId: branchId, maxResultCount: 1000 },
    stageAbility.canRead,
  );
  /** Tái khám rows sit in the same table, beside the công đoạn. */
  // Both lists are công đoạn data — the server refuses them without treatmentStage.read.
  const reExaminations = useReExaminations(
    { patientId: patient.id, clinicBranchId: branchId, maxResultCount: 1000 },
    stageAbility.canRead,
  );
  /**
   * The phiếu chẩn đoán, for the "Các chẩn đoán" chip alone (BA item 25,
   * 2026-09-28): staging lists them in this table as rows of their own.
   */
  const diagnoses = usePatientDiagnoses(
    { patientId: patient.id, clinicBranchId: branchId ?? undefined, maxResultCount: 1000 },
    diagnosisAbility.canRead,
  );
  /** What "Tạo tái khám" can follow: a công đoạn that is actually finished. */
  const finishedStages = (patientStages.data?.items ?? []).filter(
    (stage) => stage.completedAt !== null,
  );
  const appointmentsQuery = useAppointmentList({ patientId: patient.id, maxResultCount: 50 });
  const appointments = appointmentsQuery.data;
  const sources = useCatalogOptions(CATALOG_GROUP.Source).data ?? [];
  const occupations = useCatalogOptions(CATALOG_GROUP.Occupation).data ?? [];
  const diseases = useCatalogOptions(CATALOG_GROUP.DiseaseHistory).data ?? [];

  const source = sources.find((item) => item.id === patient.sourceEntryId)?.name ?? "—";
  const occupation =
    occupations.find((item) => item.id === patient.occupationEntryId)?.name ??
    patient.occupationOther ??
    "—";
  const disease =
    diseases
      .filter((item) => patient.diseaseHistoryEntryIds.includes(item.id))
      .map((item) => item.name)
      .join(", ") || "—";
  /**
   * The tags on this record, in catalog order rather than the order they were
   * ticked — the reference lists them the same way its picker does, so a chip
   * does not move when the tag is removed and put back.
   */
  const tagOptions = usePatientTagOptions(patient.branchId).data;
  const tagsOnRecord = useMemo(
    () => (tagOptions ?? []).filter((tag) => patient.tagIds.includes(tag.value)),
    [patient.tagIds, tagOptions],
  );
  /**
   * The nearest appointment, which is what "Lịch hẹn gần nhất" means: the next
   * one if there is one, otherwise the last one that happened. The reference
   * asks its server for exactly this (`/schedules/latest`, ascending) and
   * shows it whether or not it has already passed — filtering to the future
   * only left the card empty for every patient who is between visits.
   */
  const upcoming = useMemo(() => {
    const live = (appointments?.items ?? []).filter((item) => item.status !== "cancelled");
    const now = Date.now();
    const ahead = live
      .filter((item) => new Date(item.startTime).getTime() >= now)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (ahead.length > 0) return ahead[0];

    return live.sort((a, b) => b.startTime.localeCompare(a.startTime))[0];
  }, [appointments]);
  // A table row is one công đoạn, the way the reference's timeline reads.
  const rows = useMemo(
    () =>
      buildTreatmentRows(
        plans ?? [],
        patientStages.data?.items ?? [],
        reExaminations.data?.items ?? [],
        diagnoses.data?.items ?? [],
      ),
    [plans, patientStages.data, reExaminations.data, diagnoses.data],
  );
  const visibleRows = useMemo(
    () =>
      rows.filter((row) =>
        // A diagnosis row belongs to its own chip. Whether staging's "Tất cả"
        // lists them too is unobserved (docs/clone/unknowns.md); until it is,
        // the other chips stay the treatment-only lists they were.
        row.kind === "diagnosis"
          ? filter === "diagnosis"
          : filter === "all" ||
            (filter === "done" && row.status === SERVICE_LINE_STATUS.Done) ||
            (filter === "active" && row.status === SERVICE_LINE_STATUS.InProgress) ||
            // The reference asks its timeline for `type=re_examination` and for
            // warranty công đoạn (`isGuarantee`, `onlyGuarantee`) respectively.
            (filter === "recall" && row.kind === "reExamination") ||
            (filter === "warranty" && row.isWarranty),
      ),
    [rows, filter],
  );
  /*
   * The day spans are positional, and both the filter and the page cut into
   * them, so they are worked out over exactly the rows this page renders.
   * Regrouping before the slice left page two without a date cell for its first
   * day, and let a cell near the foot of a page claim rows that sit on the next
   * one — AntD then swallowed the following day's date.
   */
  const pageRows = useMemo(
    () =>
      regroupByDay(
        visibleRows.slice(pagination.skipCount, pagination.skipCount + pagination.pageSize),
      ),
    [visibleRows, pagination.skipCount, pagination.pageSize],
  );
  const payment = account?.payment;
  const phoneOwner = phoneOwnerOf(patient);

  /*
   * The code on a row goes straight to that slip's detail screen, not the tab
   * listing every slip (BA item 24, 2026-09-28): the breadcrumb there ends with
   * the slip's code. No `planTab`, like the DT chip on the Kế hoạch điều trị
   * tab (R-274): the page falls back to Chi tiết by itself.
   */
  const openTreatmentPlan = (row: TreatmentRow) =>
    navigate(planDetailPath(patient.id, row.treatmentPlanId, branchId));
  const columns = useMemo(
    () =>
      treatmentColumns({
        onOpenPlan: openTreatmentPlan,
        onAddStage: stageAbility.canRead ? setStageRow : undefined,
        // P3110 REQ-A9: warranty work starts on the slip's Bảo hành tab.
        onWarranty: (row) =>
          navigate(planDetailPath(patient.id, row.treatmentPlanId, branchId, PLAN_TAB.warranty, row.id)),
        onPay: paymentAbility.canCreate ? setPayingRow : undefined,
      }),
    // openTreatmentPlan closes over the patient, the branch and the router's
    // navigate only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patient.id, branchId, paymentAbility.canCreate, stageAbility.canRead],
  );
  const planOf = (row: TreatmentRow | null) =>
    (plans ?? []).find((plan) => plan.id === row?.treatmentPlanId) ?? null;
  const payingPlan = planOf(payingRow);
  const stagePlan = planOf(stageRow);

  // Seven tiles, in the reference's order and colours.
  const money = [
    ["Patient:Profile:Money:ExpectedTotal", payment?.totalPrice ?? 0, <DollarOutlined />, "blue"],
    ["Patient:Profile:Money:Collected", payment?.totalPaid ?? 0, <WalletOutlined />, "green"],
    // The reference derives this tile itself rather than reading a field:
    // max(Tổng dự kiến thu − Đã thu, 0). Our TN giảm and payment-time vouchers
    // of paid receipts (P2910 `relief`) settle the price like money does, so
    // they come off too — else a 480k voucher left the tile 480k above the
    // slip's Còn nợ (R-1381). "Phải thu" is the rollup's own receivable,
    // clamped the same way its `resolveReceivable` clamps it.
    [
      "Patient:Profile:Money:ExpectedRemaining",
      Math.max((payment?.totalPrice ?? 0) - (payment?.totalPaid ?? 0) - (payment?.relief ?? 0), 0),
      <CreditCardOutlined />,
      "red",
    ],
    ["Patient:Profile:Money:OutstandingDebt", payment?.outstandingDebt ?? 0, <WalletOutlined />, "navy"],
    ["Patient:Profile:Money:Receivable", Math.max(0, payment?.receivable ?? 0), <DollarOutlined />, "red"],
    ["Patient:Profile:Money:Refunded", payment?.totalRefund ?? 0, <WalletOutlined />, "orange"],
    ["Patient:Profile:Money:Prepaid", payment?.prepaid ?? 0, <MoneyCollectOutlined />, "blue"],
  ] as const;

  return (
    <section className="pd-pane pd-profile">
      <div className="pd-profile-card">
        <div className="pd-profile-column pd-profile-main">
          <div className="pd-profile-title">
            {/* Name, pencil and the record's tags share one wrapping row, as
                the reference does: a fourth chip drops to a second line rather
                than pushing the picker button off the card. */}
            <div className="pd-profile-name">
              <strong>
                ({patient.patientCode}) - {patient.fullName}
              </strong>
              {requiresGuardian(ageByYear(patient.dateOfBirth)) && (
                <span className="pd-underage-chip">
                  {t("Patient:Guardian:UnderAge", GUARDIAN_LIMITS.requiredUnderAge)}
                </span>
              )}
              {patientAbility.canUpdate && (
                <Button
                  type="text"
                  icon={<EditOutlined />}
                  onClick={() => setEditing(true)}
                  aria-label={t("Patient:Form:EditTitle")}
                />
              )}
              {tagsOnRecord.map((tag) => (
                <PatientTagChip key={tag.value} color={tag.color} label={tag.label} />
              ))}
            </div>
            <PatientTagPicker patientId={patient.id} branchId={patient.branchId} tagIds={patient.tagIds} />
          </div>
          <div className="pd-info-grid">
            <InfoItem
              icon={<CalendarOutlined />}
              label={t("Patient:Col:DateOfBirth")}
              value={`${formatDate(patient.dateOfBirth)}${ageOf(patient.dateOfBirth) === null ? "" : ` (${ageOf(patient.dateOfBirth)} ${t("Patient:Misc:Age")})`}`}
            />
            <InfoItem
              icon={<PhoneOutlined />}
              label={t("Patient:Col:Phone")}
              value={
                patient.phoneNumber && (
                  <>
                    {patient.phoneNumber}
                    {phoneOwner && <em className="pd-phone-owner">{phoneOwner}</em>}
                  </>
                )
              }
            />
            <InfoItem icon={<MailOutlined />} label={t("Email")} value={patient.email} />
            <InfoItem
              icon={<UserOutlined />}
              label={t("Patient:Col:Gender")}
              value={t(genderLabels[patient.gender])}
            />
            <InfoItem icon={<IdcardOutlined />} label={t("CCCD")} value={patient.nationalId} />
            <InfoItem icon={<MedicineBoxOutlined />} label={t("Patient:Col:Occupation")} value={occupation} />
            <InfoItem
              wide
              icon={<EnvironmentOutlined />}
              label={t("Patient:Col:Address")}
              value={patient.address}
            />
          </div>
          <PatientGuardianSection patient={patient} canEdit={patientAbility.canUpdate} />
          <PatientSharedPhoneSection patient={patient} canCreate={patientAbility.canCreate} />
        </div>
        <div className="pd-profile-column">
          <h3>
            {t("Patient:Source:VisitReasonLabel")}{" "}
            <Button
              type="text"
              size="small"
              aria-label={t("Patient:Source:AddReason")}
              icon={<PlusOutlined />}
              onClick={() => setReasonOpen(true)}
            />
          </h3>
          {patient.examinationReasons.length === 0 ? (
            <p className="pd-reason-empty">{t("Patient:Source:NoReason")}</p>
          ) : (
            <div className="pd-reason-list">
              {patient.examinationReasons.map((reason) => (
                <div className="pd-reason" key={reason.id}>
                  <span className="pd-reason-date">{formatDate(reason.recordedAt)}</span>
                  <span className="pd-reason-text">{reason.content}</span>
                </div>
              ))}
            </div>
          )}
          <FactItem
            icon={<MedicineBoxOutlined />}
            label={t("Patient:Tab:DiseaseHistory")}
            value={
              // Red once there is something on record (BA 2026-11-26, R-1332);
              // "Chưa có dữ liệu" stays grey.
              disease === "—" ? t("Patient:Misc:EmptyData") : <span className="pd-fact-alert">{disease}</span>
            }
          />
          <FactItem
            icon={<EyeOutlined />}
            label={t("Patient:Profile:BackToCustomer")}
            value={patient.note || t("Patient:Misc:TreatmentNote")}
          />
          <FactItem icon={<CompassOutlined />} label={t("Patient:Col:PatientSource")} value={source} />
        </div>
        <div className="pd-profile-column pd-next-appointment">
          <h3>
            {t("Patient:Appt:NearestLabel")}{" "}
            {appointmentAbility.canCreate && (
              <Button
                type="primary"
                shape="circle"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setCreatingAppointment(true)}
                aria-label={t("Patient:Appt:Create")}
              />
            )}
          </h3>
          {upcoming ? (
            <>
              <dl className="pd-appt-facts">
                <dt>{t("Patient:Misc:Date")}:</dt>
                <dd>{formatWeekday(upcoming.startTime)}</dd>
                <dt>{t("Patient:Appt:Time")}:</dt>
                <dd>
                  {formatClock(upcoming.startTime)}
                  {minutesBetween(upcoming.startTime, upcoming.endTime) > 0 &&
                    ` (${minutesBetween(upcoming.startTime, upcoming.endTime)} ${t("Patient:Misc:Minutes")})`}
                </dd>
                <dt>{t("Patient:Staff:Doctor")}:</dt>
                <dd className="pd-appt-doctor">{upcoming.doctorName ?? "—"}</dd>
                <dt>{t("Patient:Library:Content")}:</dt>
                <dd>{upcoming.reason || t("Patient:Misc:GeneralExam")}</dd>
              </dl>

              <p className="pd-appt-steps-title">{t("Patient:Tab:Reception")}</p>
              <ReceptionSteps
                appointment={upcoming}
                onAdvanced={() => void appointmentsQuery.refetch()}
              />
              <AppointmentDoctorPicker
                appointment={upcoming}
                onChanged={() => void appointmentsQuery.refetch()}
              />
            </>
          ) : (
            <div className="pd-empty-compact">
              <CalendarOutlined />
              <span>{t("Patient:Appt:NoUpcoming")}</span>
            </div>
          )}
          {/* Bác sĩ chỉ định (F-99) — shown with or without a booking ahead. */}
          <DesignatedDoctorPicker patientId={patient.id} editable={patientAbility.canUpdate} />
        </div>
      </div>

      <div className="pd-money-grid">
        {money.map(([label, value, icon, tone]) => (
          <div className={`pd-money pd-money--${tone}`} key={label}>
            <span>{icon}</span>
            <div>
              <strong>{formatMoneyUnit(value)}</strong>
              <small>{t(label)}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="bd-cat-card">
        <div className="pd-table-toolbar">
          <div className="pd-filter-pills">
            {[
              ["all", "Patient:Profile:Filter:All"],
              ["done", "Patient:Profile:Filter:Done"],
              ["active", "Patient:Profile:Filter:Active"],
              ["diagnosis", "Patient:Profile:Filter:Diagnosis"],
              ["recall", "Patient:Profile:Filter:Recall"],
              ["warranty", "Patient:Profile:Filter:Warranty"],
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                className={filter === key ? "active" : ""}
                onClick={() => setFilter(key)}
              >
                {t(label)}
              </button>
            ))}
          </div>
          {/*
           * One button: "Tạo lịch hẹn", the same booking dialog as "Lịch hẹn
           * gần nhất" with the patient filled in (BA 2026-11-01, R-1099). It
           * replaced "Tạo tái khám" and "Thanh toán", whose dialogs below are
           * kept but no longer opened from here (owner: hide, do not delete).
           */}
          <div>
            {appointmentAbility.canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreatingAppointment(true)}>
                {t("Patient:Appt:CreateShort")}
              </Button>
            )}
          </div>
        </div>
        <DataTable<TreatmentRow>
          loading={plansQuery.isLoading}
          /*
           * A row is one công đoạn, so the line id alone repeats across every
           * công đoạn of a line. The key stays *prefixed* by the line id — that
           * is how a row is addressed from outside — with the công đoạn making
           * it unique.
           */
          rowKey={(row) => `${row.id}:${row.stageId ?? row.recallCode ?? "none"}`}
          className="pd-treatment-table"
          columns={columns}
          dataSource={pageRows}
          locale={{ emptyText: t("Patient:Plan:NoTreatment") }}
          pagination={pagination.buildConfig(visibleRows.length, countedTotal(t("Patient:Misc:Treatment")))}
        />
      </div>
      <PatientEditorDialog open={editing} patient={patient} onClose={() => setEditing(false)} />
      <ExaminationReasonDialog
        open={reasonOpen}
        patient={patient}
        onClose={() => setReasonOpen(false)}
      />
      <RecallDialog
        open={recallOpen}
        stages={finishedStages}
        onClose={() => setRecallOpen(false)}
        /*
         * The reference steps in place: Tái Khám swaps the listing for the
         * follow-up form and Đóng comes back to the rows, while Chi Tiết stacks
         * a read-only "Chi tiết dịch vụ" over them.
         */
        onBook={(stage) => {
          setRecallOpen(false);
          setRecallStageId(stage.id);
        }}
        onDetail={(stage) => setDetailStageId(stage.id)}
      />
      <StageFollowUpDialog
        open={recallStageId !== null}
        patientId={patient.id}
        branchId={branchId}
        plan={planOf(rows.find((row) => row.stageId === recallStageId) ?? null)}
        stage={finishedStages.find((item) => item.id === recallStageId) ?? null}
        onClose={() => {
          setRecallStageId(null);
          setRecallOpen(true);
        }}
      />
      <ServiceDetailDialog
        open={detailStageId !== null}
        patient={patient}
        plan={planOf(rows.find((row) => row.stageId === detailStageId) ?? null)}
        line={(() => {
          const row = rows.find((item) => item.stageId === detailStageId);
          const slip = planOf(row ?? null);
          return slip?.services.find((item) => item.id === row?.id) ?? null;
        })()}
        onClose={() => setDetailStageId(null)}
      />
      <PatientPaymentDialog
        open={paymentOpen}
        payments={account?.payments ?? []}
        total={account?.payment.totalPaid ?? 0}
        onClose={() => setPaymentOpen(false)}
      />
      <CreatePaymentDialog
        open={payingRow !== null}
        patientId={patient.id}
        branchId={branchId}
        plan={payingPlan}
        focusServiceId={payingRow?.id ?? null}
        heldForPatient={account?.heldForPatient ?? 0}
        onClose={() => setPayingRow(null)}
        onSaved={() => setPayingRow(null)}
      />
      <TreatmentStageDialog
        open={stageRow !== null}
        patientId={patient.id}
        patientCode={patient.patientCode}
        patientName={patient.fullName}
        branchId={branchId}
        plan={stagePlan}
        focusServiceId={stageRow?.id ?? null}
        focusStageId={stageRow?.stageId ?? null}
        onClose={() => setStageRow(null)}
        onOpenPlan={() => {
          /*
           * Leaves the dialog for **that slip's** screen, not the tab listing
           * every slip, and opens it on Thanh toán (owner, 2026-10-05) — the
           * reference measured 2026-09-07 landed on Chi tiết instead.
           */
          setStageRow(null);
          if (stagePlan) {
            navigate(planDetailPath(patient.id, stagePlan.id, branchId, PLAN_TAB.payment));
          }
        }}
      />
      <AppointmentEditorModal
        open={creatingAppointment}
        initialPatientId={patient.id}
        lockPatient
        onClose={() => setCreatingAppointment(false)}
        onSuccess={() => void appointmentsQuery.refetch()}
      />
    </section>
  );
}

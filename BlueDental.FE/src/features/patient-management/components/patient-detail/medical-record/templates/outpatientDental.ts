/*
 * Bệnh án ngoại trú Răng Hàm Mặt — the printed form.
 *
 * A blank form: every cell is an empty span carrying its own
 * `data-medical-record-field` id and, where the reference fills it in from
 * the record, a `data-field-source`. `{{branch.*}}` and `{{patient.*}}` are
 * interpolated before the sheet renders. Pages are separated by <hr>.
 *
 * The letterhead, the MS block and the two titles are kept as they were. From
 * "I. HÀNH CHÍNH" down the sheet is the clinic's Word copy
 * (docs/16_benh_an_ngoai_tru_rang_ham_mat.pdf.docx, 2026-12-01): the same
 * lines, labels, boxes and page breaks — page 1 runs to the six lines of
 * "2. Bệnh chuyên khoa", page 2 from "3. Hình vẽ" to the signatures, page 3
 * is TỔNG KẾT. Each line carries the distance to the next one in `--lh`
 * (sheetCss), Word's spacing scaled to fit page 1 under our taller letterhead.
 * The lines are fixed: nothing typed, pasted or picked runs on to a line of
 * its own and Enter adds none (fixedLines).
 *
 * Ids are the ones the form always had, so a sheet written before reads the
 * same; the boxes Word draws for codes are blanks of their own (`.code.*`).
 */

/** The letterhead, the MS block and the titles, as they were drawn before. */
const HEADER = `<table data-borderless="true" data-record-page="outpatient-main" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="1" rowspan="1"><table data-borderless="true" data-record-section="layout" style="width: 675px;"><colgroup><col style="width: 338px;"><col style="width: 337px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="338"><p data-block-align="left" style="text-align: center; line-height: 1.15; display: table; max-width: 100%; margin-left: 0px; margin-right: auto;"><span style="font-size: 10pt;"><strong>SỞ Y TẾ THÀNH PHỐ HỒ CHÍ MINH<br>PHÒNG KHÁM CHUYÊN KHOA RĂNG HÀM MẶT<br>THUỘC CÔNG TY CỔ PHẦN DỊCH VỤ<br>NHA KHOA ĐỨC HẠNH</strong></span></p></td><td colspan="1" rowspan="1" colwidth="337"><p class="record-ids"><span class="record-ids-label"><span style="font-size: 9pt;"><strong>MS</strong></span><strong>: </strong></span><span><span data-medical-record-field="custom.text.8b780086e4014a049f87decd95bffaf3" data-placeholder="" data-field-width="170" data-field-full-width="false" class="nfc-medical-record-text-field" data-field-type="text" contenteditable="true" style="min-width: 170px;"></span></span><span class="record-ids-label"><strong>Số ngoại trú:</strong> </span><span><span data-medical-record-field="outpatient-dental.text.1" data-placeholder="" data-field-width="128" data-field-full-width="false" class="nfc-medical-record-text-field" data-field-type="text" contenteditable="true" style="min-width: 128px;"></span></span><span class="record-ids-label"><strong>Số lưu trữ:</strong> </span><span><span data-medical-record-field="outpatient-dental.text.2" data-placeholder="" data-field-width="128" data-field-full-width="false" class="nfc-medical-record-text-field" data-field-type="text" contenteditable="true" style="min-width: 128px;"></span></span></p></td></tr></tbody></table><h1 style="line-height: 1.5;"><strong>BỆNH ÁN NGOẠI TRÚ</strong></h1><h1 style="line-height: 1.5;"><strong>CHUYÊN KHOA RĂNG HÀM MẶT</strong></h1>`;

const FIELD_CLASS = 'class="nfc-medical-record-text-field" data-field-type="text" contenteditable="true"';

/** A blank drawn `width` px wide, after a label or between two. */
function blank(id: string, width: number, source?: string): string {
  const from = source ? ` data-field-source="${source}"` : "";
  return `<span><span data-medical-record-field="${id}"${from} data-placeholder="" data-field-width="${width}" data-field-full-width="false" ${FIELD_CLASS} style="min-width: ${width}px;"></span></span>`;
}

/** A blank across its whole line. */
function wideBlank(id: string): string {
  return `<span><span data-medical-record-field="${id}" data-placeholder="" data-field-width="320" data-field-full-width="true" ${FIELD_CLASS} style="min-width: 320px; display: inline-block; width: 100%; max-width: none; box-sizing: border-box;"></span></span>`;
}

/** A line of the sheet, `lh` px to the next one. */
function line(lh: number, content: string, extra = ""): string {
  return `<p${extra} style="--lh: ${lh}px;">${content}</p>`;
}

/** A dotted line to write on and nothing else. */
function writingLine(id: string, lh: number): string {
  return line(lh, wideBlank(id));
}

/**
 * Word's row of square boxes, one character to a box: the blank lies over
 * them, its letters spaced one box apart (sheetCss `.ba16-boxes`).
 */
function boxes(id: string, count: number, source?: string): string {
  const from = source ? ` data-field-source="${source}"` : "";
  const squares = "<i></i>".repeat(count);
  return `<span class="ba16-boxes" style="--boxes: ${count};">${squares}<span data-medical-record-field="${id}"${from} data-placeholder="" data-boxes="${count}" ${FIELD_CLASS}></span></span>`;
}

function tick(id: string, label: string, source?: string): string {
  const from = source ? ` data-field-source="${source}"` : "";
  return `<input data-medical-record-field="${id}"${from} aria-label="${label}" class="nfc-medical-record-checkbox" type="checkbox">`;
}

/** Text up to Word's next tab stop: a box `width` px wide. */
function tab(width: number, content: string): string {
  return `<span class="ba16-tab" style="width: ${width}px;">${content}</span>`;
}

const ADMIN = [
  `<h2 class="ba16-head" style="--lh: 25px;"><strong>I. HÀNH CHÍNH:</strong><span class="ba16-age-label">Tuổi</span></h2>`,
  line(
    23.8,
    `1. Họ và tên <em>(In hoa)</em>: ${blank("outpatient.patient.name", 196, "patient.nameUppercase")} 2. Sinh ngày: ${boxes("outpatient.patient.birth-day", 2, "patient.birthDay")}${boxes("outpatient.patient.birth-month", 2, "patient.birthMonth")}${boxes("outpatient.patient.birth-year", 4, "patient.birthYear")}${boxes("outpatient.patient.age", 2, "patient.age")}`,
  ),
  line(
    23.7,
    `${tab(78, "3. Giới:")}${tab(104, `1. Nam ${tick("outpatient.patient.gender-male", "Nam", "patient.genderMale")}`)}${tab(173, `2. Nữ ${tick("outpatient.patient.gender-female", "Nữ", "patient.genderFemale")}`)}4. Nghề nghiệp: ${blank("outpatient.patient.job", 143, "patient.job")}${boxes("outpatient-dental.code.job", 2)}`,
  ),
  line(
    23.8,
    `${tab(355, `5. Dân tộc: ${blank("outpatient-dental.text.3", 190)}${boxes("outpatient-dental.code.ethnic", 2)}`)}6. Ngoại kiều: ${blank("outpatient.patient.country", 153, "patient.country")}${boxes("outpatient-dental.code.foreign", 2)}`,
  ),
  line(
    22.4,
    `7. Địa chỉ: Số nhà ${blank("outpatient.patient.address", 52, "patient.address")} Thôn, phố ${blank("outpatient-dental.text.4", 170)} Xã, phường ${blank("outpatient-dental.text.5", 186)}`,
  ),
  line(
    28.7,
    `${tab(355, `Huyện (Q, Tx) ${blank("outpatient-dental.text.6", 200)}${boxes("outpatient-dental.code.district", 2)}`)}Tỉnh, thành phố ${blank("outpatient-dental.text.7", 143)}${boxes("outpatient-dental.code.province", 2)}`,
  ),
  line(
    27.4,
    `8. Nơi làm việc: ${blank("outpatient-dental.text.8", 193)} 9. Đối tượng: <em class="ba16-small">1.BHYT</em>${tick("outpatient-dental.checkbox.1", "BHYT")}<em class="ba16-small">2.Thu phí</em>${tick("outpatient-dental.checkbox.2", "Thu phí")}<em class="ba16-small">3.Miễn</em>${tick("outpatient-dental.checkbox.3", "Miễn")}<em class="ba16-small">4.Khác</em>${tick("outpatient-dental.checkbox.4", "Khác")}`,
  ),
  line(
    27.7,
    `10. BHYT giá trị đến ngày ${blank("outpatient-dental.text.9", 27)}tháng${blank("outpatient-dental.text.10", 27)} năm ${blank("outpatient-dental.text.11", 40)}Số thẻ BHYT <span class="ba16-card"><i></i><i></i><i></i><i></i><i></i><span data-medical-record-field="outpatient.patient.insurance-number" data-field-source="patient.insuranceNumber" data-placeholder="" ${FIELD_CLASS}></span></span>`,
  ),
  line(27.8, `11. Họ tên, địa chỉ người nhà khi cần báo tin: ${blank("outpatient-dental.text.12", 403)}`),
  line(
    27.2,
    `${tab(355, blank("outpatient-dental.text.13", 330))}Điện thoại số${blank("outpatient.patient.phone", 238, "patient.phone")}`,
  ),
  line(
    23.8,
    `12. Đến khám bệnh lúc ${blank("outpatient-dental.text.14", 30)} giờ ${blank("outpatient-dental.text.15", 22)} phút ${tab(26, "")}ngày ${blank("outpatient-dental.text.16", 22)} tháng ${blank("outpatient-dental.text.17", 22)} năm ${blank("outpatient-dental.text.18", 40)}`,
  ),
  line(
    23.8,
    `13. Chẩn đoán và xử lý của nơi giới thiệu: ${blank("outpatient-dental.text.19", 256)} 1.Y tế ${tick("outpatient-dental.checkbox.5", "Y tế")} 2.Tự đến ${tick("outpatient-dental.checkbox.6", "Tự đến")}`,
  ),
  // The hồ sơ's Lý do đến khám (fieldValues). The second line is no longer
  // printed; a sheet that wrote on it keeps it (renderSheet, data-spare-line).
  line(
    34.4,
    `<strong class="ba16-heading">II. LÝ DO VÀO VIỆN:</strong> ${blank("custom.text.66d78a3bbe7442658cecbf611b7b286d", 469, "patient.reason")}`,
  ),
  line(24, wideBlank("custom.text.35666637496d402f8bc1d7c3d6c6a32e"), " data-spare-line"),
];

/** "1. Quá trình bệnh lý"'s fourth dotted line (R-1372). */
const COURSE_LINE_4 = "outpatient-dental.course.4";
/**
 * "5. Chẩn đoán của khoa khám bệnh"'s lines 3–7, the five mục 6 gave up
 * (R-1372). Ids of their own: text.48–52 still hold what was written in mục 6.
 */
const DIAGNOSIS_EXTRA_LINES = [3, 4, 5, 6, 7].map((at) => `outpatient-dental.diagnosis.${at}`);

const HISTORY = [
  line(17.2, `<strong class="ba16-heading">III. HỎI BỆNH:</strong>`),
  line(25.9, `<strong class="ba16-label">1. Quá trình bệnh lý:</strong> ${blank("outpatient-dental.text.20", 524)}`),
  writingLine("outpatient-dental.text.21", 24.2),
  writingLine("outpatient-dental.text.22", 23.1),
  // A fourth line, from the room once left under mục 13 (BA 2026-12-04, R-1372).
  writingLine(COURSE_LINE_4, 24.2),
  line(21.6, `<strong class="ba16-label">2. Tiền sử bệnh:</strong>`),
  line(21.4, `<span class="ba16-label-text">+ Bản thân:</span> ${blank("outpatient.patient.history", 595, "patient.history")}`),
  line(25.6, `<span class="ba16-label-text">+ Gia đình:</span> ${blank("outpatient-dental.text.23", 597)}`),
];

const GENERAL_EXAM_ITEMS: ReadonlyArray<[string, string]> = [
  ["hypertension", "1. Huyết áp"],
  ["cardiovascular", "2. Bệnh tim mạch"],
  ["diabetes", "3. Tiểu đường"],
  ["coagulation-disorder", "4. Rối loạn đông máu"],
  ["neurological", "5. Bệnh thần kinh (động kinh)"],
  ["respiratory", "6. Bệnh hô hấp (phổi, lao, hen suyễn)"],
  ["liver", "7. Bệnh gan"],
  ["pregnant", "8. Đang mang thai"],
  ["under-treatment", "9. Bệnh đang điều trị"],
  ["drug-allergy", "10. Dị ứng thuốc"],
];

function generalExamColumn(items: ReadonlyArray<[string, string]>): string {
  return items
    .map(([key, label]) => {
      const name = label.replace(/^\d+\.\s*/, "");
      return `<p>${label} ${tick(`outpatient-dental.general-exam.${key}`, name)}</p>`;
    })
    .join("");
}

const VITALS = [
  `<p><em>Mạch</em>${blank("outpatient-dental.text.24", 70)}<em>lần/ph</em></p>`,
  `<p><em>Nhiệt độ</em>${blank("outpatient-dental.text.25", 70)}<em><sup>0</sup>C</em></p>`,
  `<p><em>Huyết áp</em>${blank("outpatient-dental.text.26", 30)}/${blank("outpatient-dental.text.27", 30)}<em>mmHg</em></p>`,
  `<p><em>Nhịp thở</em>${blank("outpatient-dental.text.28", 60)}<em>lần/ph</em></p>`,
  `<p><em>Cân nặng</em>${blank("outpatient-dental.text.29", 70)}<em>kg</em></p>`,
].join("");

const EXAM = [
  line(21.4, `<strong class="ba16-heading">IV. KHÁM BỆNH:</strong>`),
  line(25.4, `<strong class="ba16-label">1. Toàn thân:</strong>`),
  `<table data-borderless="true" data-record-section="general-exam" style="width: 680px;"><colgroup><col style="width: 243px;"><col style="width: 277px;"><col style="width: 160px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="243">${generalExamColumn(GENERAL_EXAM_ITEMS.slice(0, 5))}</td><td colspan="1" rowspan="1" colwidth="277">${generalExamColumn(GENERAL_EXAM_ITEMS.slice(5))}</td><td colspan="1" rowspan="1" colwidth="160"><table data-record-section="vitals" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="1" rowspan="1">${VITALS}</td></tr></tbody></table></td></tr></tbody></table>`,
  line(
    25.8,
    `<span class="ba16-small">2.</span> <strong class="ba16-label">Bệnh chuyên khoa</strong> ${blank("outpatient-dental.text.30", 528)}`,
  ),
  ...[31, 32, 33, 34, 35].map((at) => writingLine(`outpatient-dental.text.${at}`, 21.5)),
  writingLine("outpatient-dental.text.36", 21.5),
];

const PAGE_1 = `${HEADER}${ADMIN.join("")}${HISTORY.join("")}${EXAM.join("")}</td></tr></tbody></table>`;

const SIGNATURE = `<table data-record-section="signature" style="width: 680px;"><colgroup><col style="width: 278px;"><col style="width: 130px;"><col style="width: 272px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="278"><p class="ba16-sign-title">GIÁM ĐỐC PHÒNG KHÁM</p></td><td colspan="1" rowspan="1" colwidth="130"><p></p></td><td colspan="1" rowspan="1" colwidth="272"><p class="ba16-sign-date"><em>Ngày</em>${blank("outpatient-dental.text.60", 30)}<em>tháng</em>${blank("outpatient-dental.text.61", 30)}<em>năm</em>${blank("outpatient-dental.text.62", 36)}</p><p class="ba16-sign-title">BÁC SỸ KHÁM BỆNH</p></td></tr><tr><td colspan="2" rowspan="1" colwidth="278,130"><p class="ba16-sign-name">Họ và tên${blank("outpatient-dental.text.59", 250)}</p></td><td colspan="1" rowspan="1" colwidth="272"><p class="ba16-sign-name">Họ và tên${blank("outpatient-dental.text.63", 250)}</p></td></tr></tbody></table>`;

const PAGE_2 = [
  `<table data-borderless="true" data-record-page="outpatient-figure" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="1" rowspan="1">`,
  line(25.3, `<strong class="ba16-label">3. Hình vẽ mô tả tổn thương khi vào viện</strong>`, ' class="ba16-figure-title"'),
  `<img src="/medical-record-templates/outpatient-dental-diagram.png" alt="Hình vẽ mô tả tổn thương Răng Hàm Mặt">`,
  `<p class="ba16-legend"><img src="/medical-record-templates/outpatient-dental-legend.png" alt="Chú giải phân loại khe hở môi vòm miệng"></p>`,
  line(30.7, `<strong class="ba16-label">4. Tóm tắt bệnh án:</strong> ${blank("outpatient-dental.text.37", 533)}`),
  ...[38, 39, 40, 41].map((at) => writingLine(`outpatient-dental.text.${at}`, 25.7)),
  writingLine("outpatient-dental.text.42", 25.5),
  line(30.5, `<strong class="ba16-label">5. Chẩn đoán của khoa khám bệnh:</strong> ${blank("outpatient-dental.text.43", 424)}`),
  writingLine("outpatient-dental.text.44", 25.3),
  ...DIAGNOSIS_EXTRA_LINES.map((id, at) => writingLine(id, at === DIAGNOSIS_EXTRA_LINES.length - 1 ? 25.2 : 25.7)),
  line(30.5, `<strong class="ba16-label">6. Đã xử lý của tuyến dưới:</strong> ${blank("outpatient-dental.text.45", 483)}`),
  ...[46, 47].map((at) => writingLine(`outpatient-dental.text.${at}`, 25.7)),
  // Mục 6's other lines went to mục 5 (BA 2026-12-04, R-1372): kept only on a
  // sheet already written on them (renderSheet, data-spare-line).
  ...[48, 49, 50, 51, 52].map((at) => line(25.7, wideBlank(`outpatient-dental.text.${at}`), " data-spare-line")),
  line(
    25,
    `<strong class="ba16-label">7. Điều trị ngoại trú</strong> từ ngày ${blank("outpatient-dental.text.53", 30)}/${blank("outpatient-dental.text.54", 30)}/${blank("outpatient-dental.text.55", 38)} đến ngày ${blank("outpatient-dental.text.56", 30)}/${blank("outpatient-dental.text.57", 30)}/${blank("outpatient-dental.text.58", 38)}`,
  ),
  SIGNATURE,
  `</td></tr></tbody></table>`,
].join("");

const FILE_KINDS: ReadonlyArray<[string, string]> = [
  ["- X - quang", "103"],
  ["- CT Scanner", "104"],
  ["- Siêu âm", "105"],
  ["- Xét nghiệm", "106"],
  [`- Khác${blank("outpatient-dental.text.108", 65)}`, "109"],
  ["- Toàn bộ hồ sơ", "110"],
];

/** "Người giao hồ sơ" over the first four rows, "Người nhận hồ sơ" over the last four, as Word's. */
function fileRow([kind, sheets]: [string, string], at: number): string {
  const receiver =
    at === 2
      ? `<td colspan="1" rowspan="4" colwidth="182"><p class="ba16-files-signer">Người nhận hồ sơ:</p><p class="ba16-files-name">Họ tên${blank("outpatient-dental.text.107", 146)}</p></td>`
      : "";
  return `<tr><td colspan="1" rowspan="1" colwidth="200"><p>${kind}</p></td><td colspan="1" rowspan="1" colwidth="90"><p>${wideBlank(`outpatient-dental.text.${sheets}`)}</p></td>${receiver}</tr>`;
}

const FILES = `<table data-record-section="summary-files" style="width: 678px;"><colgroup><col style="width: 200px;"><col style="width: 90px;"><col style="width: 182px;"><col style="width: 206px;"></colgroup><tbody><tr><th colspan="2" rowspan="1" colwidth="200,90"><p>Hồ sơ, phim, ảnh</p></th><th colspan="1" rowspan="4" colwidth="182"><p class="ba16-files-signer">Người giao hồ sơ:</p><p class="ba16-files-name">Họ tên${blank("outpatient-dental.text.98", 146)}</p></th><th colspan="1" rowspan="8" colwidth="206"><p class="ba16-files-date"><em>Ngày</em>${blank("outpatient-dental.text.99", 24)}<em>tháng</em>${blank("outpatient-dental.text.100", 24)}<em>năm</em>${blank("outpatient-dental.text.101", 28)}</p><p class="ba16-files-signer">Bác sỹ điều trị</p><p class="ba16-files-name">Họ tên${blank("outpatient-dental.text.102", 161)}</p></th></tr><tr><th colspan="1" rowspan="1" colwidth="200"><p>Loại</p></th><th colspan="1" rowspan="1" colwidth="90"><p>Số tờ</p></th></tr>${FILE_KINDS.map(fileRow).join("")}</tbody></table>`;

const DIAGNOSIS_CODE = `<table data-record-section="diagnosis-code" style="min-width: 76px;"><colgroup><col style="min-width: 19px;"><col style="min-width: 19px;"><col style="min-width: 19px;"><col style="min-width: 19px;"></colgroup><tbody>${"<tr>".concat("<td colspan=\"1\" rowspan=\"1\"><p></p></td>".repeat(4), "</tr>").repeat(2)}</tbody></table>`;

const SUMMARY = [
  `<table data-borderless="true" data-record-section="outpatient-summary-title" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="1" rowspan="1"><h1><strong>TỔNG KẾT BỆNH ÁN:</strong></h1></td></tr></tbody></table>`,
  `<table data-record-page="outpatient-summary" style="min-width: 25px;"><colgroup><col style="min-width: 25px;"></colgroup><tbody><tr><td colspan="1" rowspan="1">`,
  line(26.5, `<strong class="ba16-label">1. Quá trình bệnh lý và diễn biến lâm sàng:</strong> ${blank("outpatient-dental.text.64", 350)}`),
  ...[65, 66, 67, 68, 69, 70, 71, 72, 73].map((at) => writingLine(`outpatient-dental.text.${at}`, 21.9)),
  writingLine("outpatient-dental.text.74", 21.1),
  line(26.5, `<strong class="ba16-label">2. Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán:</strong>${blank("outpatient-dental.text.75", 215)}`),
  ...[76, 77, 78].map((at) => writingLine(`outpatient-dental.text.${at}`, 23.8)),
  writingLine("outpatient-dental.text.79", 20.5),
  `<table data-record-section="layout" class="ba16-discharge" style="width: 646px;"><colgroup><col style="width: 548px;"><col style="width: 98px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="548">`,
  line(24, `<strong class="ba16-label">3. Chẩn đoán ra viện:</strong>`),
  line(18.3, `- Bệnh chính: ${blank("outpatient-dental.text.80", 458)}`),
  line(29.3, `- Bệnh kèm theo <em>(nếu có)</em>: ${blank("outpatient-dental.text.81", 388)}`),
  `</td><td colspan="1" rowspan="1" colwidth="98">${DIAGNOSIS_CODE}</td></tr></tbody></table>`,
  line(26.4, `<strong class="ba16-label">4. Phương pháp điều trị:</strong> ${blank("outpatient-dental.text.82", 470)}`),
  ...[83, 84, 85].map((at) => writingLine(`outpatient-dental.text.${at}`, 23.7)),
  writingLine("outpatient-dental.text.86", 21.1),
  line(26.5, `<strong class="ba16-label">5. Tình trạng người bệnh ra viện:</strong> ${blank("outpatient-dental.text.87", 412)}`),
  ...[88, 89, 90, 91].map((at) => writingLine(`outpatient-dental.text.${at}`, 21.7)),
  writingLine("outpatient-dental.text.92", 20.9),
  line(26.4, `<strong class="ba16-label">6. Hướng điều trị và các chế độ tiếp theo:</strong> ${blank("outpatient-dental.text.93", 363)}`),
  ...[94, 95, 96, 97].map((at) => writingLine(`outpatient-dental.text.${at}`, 21.9)),
  `</td></tr><tr><td colspan="1" rowspan="1">${FILES}</td></tr></tbody></table>`,
].join("");

export const OUTPATIENT_DENTAL_TEMPLATE = `${PAGE_1}<hr>${PAGE_2}<hr>${SUMMARY}`;

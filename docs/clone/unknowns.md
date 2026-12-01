# Unknown Reference Behaviors

Source: https://app.nfcdental.com
Last updated: 2026-08-22

Format:
```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /route
Control: element description
Reason: why not observed
Action taken: NONE | PENDING | RESOLVED (see note)
```

---

## RECEPTION PAGE (/reception)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: "Tạo tiếp nhận" button
Reason: Clicking would create a new reception record (mutating action).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Reception table when populated (columns, row format, data layout)
Reason: Reference showed empty state on 2026-08-21. Screenshots from 2026-08-22 show
5 records — table layout partially observed from user-provided screenshot.
The 9-column table structure (SỐ PHIẾU, BỆNH NHÂN, BÁC SĨ TIẾP NHẬN, NHÂN SỰ TƯ VẤN,
NGUỒN TIẾP NHẬN, TRẠNG THÁI, DỊCH VỤ ĐIỀU TRỊ, TỔNG TIỀN, THAO TÁC) is CONFIRMED
from the reference screenshot provided by the user.
Action taken: PARTIALLY RESOLVED — see docs/clone/pages/reception.md

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Row action buttons ("Tiếp nhận", "Xong") — click behavior
Reason: Clicking would transition reception status (mutating action).
Action taken: NONE — buttons observed visually but not clicked

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Three-dot (⋮) menu per row — menu items
Reason: Menu could contain mutating actions (cancel, delete, edit).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: "Bác sĩ" filter dropdown — content of options
Reason: Uncertain if opening the dropdown triggers API call or just renders options.
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Date picker popup (clicking the calendar icon / date area)
Reason: Full date picker UI and behavior unknown (single date vs range?).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Status counter cards click behavior (Đã hẹn, Đã đến, etc.)
Reason: Unknown if clicking a counter card filters the table or navigates to another view.
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: "Tuần" (Week) and "Tháng" (Month) view
Reason: Layout change when switching from "Ngày" to week or month view is unknown.
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Detail card — calendar icon button (top-right of card)
Reason: Unknown if clicking opens appointment calendar, reschedule flow, or navigation.
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Detail card — Doctor selector dropdown (changing doctor)
Reason: May change assigned doctor (mutating).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /reception
Control: Detail card — Outcome radio buttons save mechanism
Reason: Unknown how/when the selected outcome is saved (auto-save vs. explicit save button).
Action taken: NONE

---

## PATIENT LIST PAGE (/patient)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: "Tạo hồ sơ" button
Reason: Would create a new patient record (mutating).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: "Xuất file" (Export) button
Reason: May trigger file generation/download. Format unknown (Excel/PDF/CSV).
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: "Chỉnh sửa" (pencil icon) per row
Reason: Would open patient edit form (mutating).
Action taken: NONE

---

RESOLVED — 2026-08-22
Page: /patient
Control: Patient name link "[DH26012] - FULL NAME" + "Xem" (eye icon) per row
Status: RESOLVED — navigated to patient detail. 10-tab layout confirmed.
See: docs/clone/pages/patient-detail.md

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: "Phân loại dịch vụ" dropdown content
Reason: Dropdown options (service categories) not observed.
Action taken: NONE — likely safe to click (read-only dropdown)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: "Phân loại theo Tag" dropdown content
Reason: Dropdown options (patient tags) not observed.
Action taken: NONE — likely safe to click (read-only dropdown)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient
Control: Patient detail page layout — /patient/:id
Reason: Page not navigated to. All content unknown.
Action taken: NONE

---

## PAGES NOT YET OBSERVED

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /calendar
Control: Entire page
Reason: Page not yet navigated to. Route confirmed (HTTP 200) but content unknown.
Action taken: NONE
See: docs/clone/pages/calendar.md

---

RESOLVED 2026-08-26 — /cskh-grouping surveyed in full on staging.nfcdental.com
(reference chuẩn mới): cả 5 care-type tab + tab Phân nhóm CSKH, toàn bộ API
params, ma trận cột, dialogs, Excel export structure. See
docs/clone/pages/cskh-grouping.md.

UPDATE 2026-08-26 (chiều): user cho phép thử mutation với network-block
client-side (fetch/XHR patch — POST/PUT/PATCH/DELETE không bao giờ tới server;
reload xác nhận không persist). Kết quả: capture đủ POST /customer-care (2
biến thể) + PUT /customer-care/{id}; nút send mở dialog "Gửi ZBS qua Zalo"
(không gửi gì khi mở). Chi tiết: docs/clone/pages/cskh-grouping.md +
docs/clone/api.md.

What remains unknown there (all recorded in the page doc):

UNKNOWN_REFERENCE_BEHAVIOR
Page: /cskh-grouping (tab=care, page=remind-appointment)
Control: Dialog "Gửi ZBS qua Zalo" — endpoint gửi thật sau khi chọn mẫu
Reason: Chi nhánh test chưa config Zalo OA (GET /zalo-oa-templates → 400,
không có mẫu để chọn; Gửi khi chưa chọn mẫu chỉ là validation client).
Action taken: Mở dialog + capture GET templates. Không thể quan sát thêm.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /cskh-grouping (tab=care)
Control: Counter "Đã gửi Zalo"
Reason: Click chỉ đổi pressed-state, không quan sát được refetch/param (0 record).
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /cskh-grouping (tab=group)
Control: Filter "Thẻ tag" — param name khi chọn
Reason: Chi nhánh test không có tag nào ("Không có thẻ tag").
Action taken: NONE
Local status (2026-08-27): dropdown lấy option từ danh mục Thẻ hồ sơ
(GET /v1/app/patient-tags, IsActive=true) theo chỉ định của user. Bệnh nhân
nay mang `TagIds` (uuid[] trên bd_patients, migration AddPatientTagIds, gán
qua multi-select "Phân loại Tag" trong form bệnh nhân, id lạ/khác chi nhánh
bị lọc bỏ server-side); grouping-patients và GET /v1/app/patients lọc thật
theo tagId. Param name gốc vẫn chưa xác minh được — local chọn `tagId`.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /cskh-grouping (tab=care)
Control: Dialog "Lưu tin nhắn" — request submit cuối
Reason: Combobox "Cấu hình" rỗng trên chi nhánh test → validation chặn submit.
Action taken: Dialog + data endpoints đã quan sát; submit không thể trigger.
Local status (2026-08-27): 2 data endpoints đã implement + seed; nút Gửi
validate Cấu hình rồi toast placeholder. Quay lại implement send khi có
cấu hình gửi thật (yêu cầu user).

UNKNOWN_REFERENCE_BEHAVIOR
Page: /cskh-grouping (tab=group, dialog file-heart)
Control: Nhãn màu "Khá" — giá trị colorCode
Reason: Chỉ capture được green (Tốt) / orange (Bình thường) / red (Khiếu nại);
"blue" cho Khá là suy luận từ pattern + màu hiển thị #2671D8.
Action taken: Inferred "blue".

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /labo
Control: Entire page
Reason: Page not yet navigated to. Route confirmed (HTTP 200) but content unknown.
Action taken: NONE
See: docs/clone/pages/labo.md

---

RESOLVED 2026-08-25 — /operations observed read-only across all eight
divisions, their sub-tabs and both dialogs. Structure, columns, API parameters
and dialog fields recorded in docs/clone/pages/operations.md.

What remains unknown there: the six report sub-tabs and the Truy cập tab (no
data to observe, and no BlueDental tables behind them yet), and whether the
delete buttons confirm before deleting (not clicked — it is production).

See: docs/clone/pages/operations.md

---

RESOLVED — 2026-08-22 / 2026-09-03 / 2026-09-21 / 2026-09-22
Page: /report
Control: Entire page
Reason: Was "not yet navigated to". Since then all four tabs, the seven
dialogs (opened, never saved) and the two server workbooks were observed;
see docs/clone/pages/report.md. The items below are what is still unknown.
Action taken: NONE (read-only observation)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab Luân chuyển dòng tiền V2, Tổng quan)
Control: Summary lines "Doanh thu dịch vụ" and "Cà thẻ chờ đối soát"
Reason: Both read 0 on the reference branch, so their formulas cannot be
derived. Local ASSUMPTION (2026-09-22): serviceRevenue = patient payments
net of refunds, cardPending = card-channel patient payments net of refunds
+ deposits into holding "Cà thẻ (đối soát)".
Action taken: NONE. ĐÃ CHỐT (chủ dự án, 2026-09-22, "b nghĩ như nào"):
DECISION — keep the local formulas: Cash / Bank / CustomerPrepaid = the net
effect of every entry (patient payments by channel, deposits +, withdrawals
−, transfers ±) on that holding, all time; Total = Cash + Bank (money held
for customers and unsettled card takings excluded); ServiceRevenue = patient
payments net of refunds, prepaid excluded; CardPending = card payments net
of refunds + the "Cà thẻ (đối soát)" holding. Documented in
docs/clone/pages/report.md; no longer blocks acceptance.
See: docs/clone/api.md (cash-management/balance)

---

PARTLY RESOLVED — 2026-09-22 (owner's staging screenshot, sub-tab Tạm ứng,
year view)
Page: /report (tab Doanh số và lượt khách, sub-tab Tạm ứng)
Control: Code column of a prepaid (tạm ứng) record
Reason: RESOLVED — the "DT" part of THANHTOAN-NN/DTNN/yyyy is the treatment
slip's own code, not a second counter: HN8521's slip "DT32 - Test DV"
(docs/clone/pages/patient-detail.md) was paid as THANHTOAN-31/DT32/2026 and
its next slip DT33 as THANHTOAN-34/DT33/2026. Local now formats
THANHTOAN-NN/<TreatmentPlan.Code>/yyyy (rows issued earlier keep their old
code). STILL UNKNOWN — a "Tạm ứng phát sinh" row on the reference is an
ordinary payment on a slip; a top-up held outside any slip (local
PatientPaymentKind.Prepaid) never appeared, so its code shape is unseen.
Local ASSUMPTION stays TAMUNG-NN/yyyy, modelled on HOANTIEN-NN/yyyy.
Action taken: NONE (screenshot only)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab Doanh số và lượt khách, sub-tab Tạm ứng)
Control: Rows "Tiêu tạm ứng theo tiến độ", "Chuyển tạm ứng sang dịch vụ
mới", "Xóa tạm ứng dịch vụ cũ (thay thế)" and the "Tiêu dùng tạm ứng" /
"Hoàn tiền tạm ứng" tiles
Reason: On the reference a deposit sits on a treatment slip and is consumed
as the slip's services progress (a consumption row can also be positive, a
deposit row negative, and a replaced service moves its deposit). Which
progress event books the consumption, and how a refund of a deposit is
booked, was not observed — only the resulting rows were. Local prepaid money
is held outside any slip, so it emits "Tạm ứng phát sinh" only; the two
outflow tiles stay 0 and the four event labels are ready in
PrepaidSubTab.EVENT_LABELS. Rebuilding the slip-bound deposit model belongs
to the treatment / payment feature, not to /report.
Action taken: NONE

---

RESOLVED — 2026-09-22 (select changes only, never saved)
Page: /report (tab Luân chuyển dòng tiền V2, dialog Tạo giao dịch luân chuyển)
Control: "Luân chuyển đến" when it equals "Hình thức"
Reason: The two selects can never be equal: picking a target equal to the
source flips the SOURCE (target kept), and picking a source equal to the
target flips the TARGET. No error text exists; the "Số dư khả dụng" line
follows the source. Local mirrors the flips; its validator is unreachable.
Also observed: Nạp shows the balance line only for Cà thẻ (đối soát),
labelled "(Cà thẻ chờ đối soát)"; Rút labels it with the chosen holding.
Action taken: NONE (read-only observation)

---

RESOLVED — 2026-09-22 (staging.nfcdental.com, writes allowed by the owner)
Page: /report (tab 2 Quản lý thu chi)
Control: Row actions, their confirm dialogs, the toasts after Lưu / Duyệt / Xoá
Reason: Exercised on staging with throwaway records. A pending expense has
four round buttons (Duyệt chi / Chỉnh sửa / Xoá / In), an approved one only
In, an income row Chỉnh sửa + In — there is no reject. "Xác nhận duyệt" and
"Xác nhận xoá" dialogs (Huỷ / Duyệt, Huỷ / Xoá, "Hành động này không thể
hoàn tác."), soft delete, toasts "Tạo / Cập nhật phiếu thu chi thành công",
"Đã xoá phiếu thu chi", "Tạo / Cập nhật nhóm thành công", "Đã xoá nhóm".
Local rebuilt to match — docs/clone/pages/report.md §"Đợt đồng bộ staging".
Action taken: writes on STAGING only (never on app.nfcdental.com)

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab 2 Quản lý thu chi)
Control: (a) toast after "Duyệt" in "Xác nhận duyệt"; (b) label of the print
button in "Chi tiết phiếu" for an INCOME voucher; (c) what "In chi phí" does;
(d) title of the delete dialog for an income / expense CATEGORY
Reason: (a) the toast was not captured on staging; (b) only an expense
voucher was printed; (c) the owner declined the click that would have shown
whether it calls window.print or builds a PDF; (d) only the cashbook
category was deleted on staging. Local: no toast after approve,
window.print() of a hidden A4 sheet, "Xác nhận xoá danh mục" for all three.
Action taken: NONE. 2026-09-22 (2): (b) ĐÃ GIẢI ĐÁP từ bundle `ev(type)` —
"In khoản thu" (income) / "In chi phí" (expense); local dùng đúng.
ĐÃ CHỐT (chủ dự án, 2026-09-22): (a) DECISION "Duyệt chi phí thành công"
(owner: "tự bạn nghĩ đi"); (c) FACT window.print (owner confirmed; print
layout still from the bundle, `@page` A4 10mm assumed); (d) FACT from a
staging screenshot: "Xác nhận xoá" / "Bạn có chắc muốn xoá danh mục
**{tên}** không?" / Huỷ / Xoá — local matches; cashbook keeps "Xác nhận
xoá danh mục" (bundle). Nothing open here.

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab 4 Luân chuyển dòng tiền V2)
Control: Hủy on a ledger row and its confirm dialog
Reason: Not exercised on staging (tab-4 rows there are real cash movements).
Local keeps "Xác nhận hủy giao dịch" with a Xoá button.
Action taken: NONE. 2026-09-22 (2): the row's Xem chi tiết modal ("Chi tiết
phiếu", "In Hoá Đơn") and the Chỉnh sửa / Hủy gating were rebuilt from the
bundle; the Hủy dialog text is still unobserved. The bundle also carries
"Nạp vào dư nợ" / "Rút dư nợ" (`debt-topup` / `debt-withdraw`) rows that no
local channel produces — not built.
ĐÃ CHỐT (chủ dự án, 2026-09-22, "tùy b nghĩ đi"): DECISION — title "Xác
nhận hủy giao dịch", "Bạn có chắc muốn hủy giao dịch **{note}** không?",
"Hành động này không thể hoàn tác.", Huỷ / "Hủy giao dịch" (red), toast
"Đã hủy giao dịch". The debt-topup / debt-withdraw rows stay UNKNOWN
(owner: "chưa rõ").

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab Kết quả kinh doanh)
Control: Child rows under the six fixed rows
Reason: The reference shows per-taxonomy sub-rows whose grouping rule is
not visible from the response; local renders the six rows only.
Action taken: NONE. ĐÃ GIẢI ĐÁP (2026-09-22 tối, staging): child rows are
the categories under Thu khác and under Chi phí (approved only), in the
order returned; local `BusinessResultTab` renders `otherIncomeByCategory` /
`expenseByCategory` the same way (R-374). Nothing open here.


---

PARTIALLY RESOLVED — 2026-08-24
Page: /staff
Control: Staff list page — table layout, search, status tabs, pagination, create/edit modal
Status: PARTIALLY RESOLVED — table layout, modal form observed from user-provided screenshots.
11 fields now supported via ABP ExtraProperties (no migration needed). Avatar upload still pending.

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /staff
Control: "Tải ảnh lên" — Staff avatar upload in create/edit modal
Reason: Backend does not support avatar storage for staff. Upload behavior (file format, size limits, crop) unknown.
Action taken: NONE — placeholder rendered in FE modal, non-functional

---

RESOLVED — 2026-08-24
Page: /staff
Control: "Tỉnh/ Thành phố", "Quận/ Huyện", "Xã/ Phường" dropdowns in create/edit modal
Status: RESOLVED — fields stored via ABP ExtraProperties (provinceId, districtId, wardId).
Province/district/ward data source API not yet implemented — dropdowns render empty.

---

RESOLVED — 2026-08-24
Page: /staff
Control: "Địa chỉ" text input in create/edit modal
Status: RESOLVED — field stored via ABP ExtraProperties. Table column shows real value.

---

RESOLVED — 2026-08-24
Page: /staff
Control: "Bác sĩ", "Phụ tá", "Y sĩ" checkboxes in create/edit modal
Status: RESOLVED — boolean fields stored via ABP ExtraProperties (isDentist, isAssistant, isHygienist).
How these map to roles/permissions in reference is still unknown.

---

RESOLVED — 2026-08-24
Page: /staff
Control: Working hours (4 time fields) in create/edit modal
Status: RESOLVED — morningStartTime, morningEndTime, afternoonStartTime, afternoonEndTime stored via ABP ExtraProperties.
HH:mm format validated on both FE (Zod) and BE (regex). Defaults: 08:00, 12:00, 13:00, 17:00.

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /materials
Control: Entire page
Reason: Page not yet navigated to. Route confirmed (HTTP 200) but content unknown.
Action taken: NONE
See: docs/clone/pages/materials.md

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy
Control: Entire page
Reason: Page not yet navigated to. Route confirmed (HTTP 200) but content unknown.
Action taken: NONE
See: docs/clone/pages/taxonomy.md

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: /tools
Control: Entire page
Reason: Page not yet navigated to. Route confirmed (HTTP 200) but content unknown.
Action taken: NONE
See: docs/clone/pages/tools.md

---

## GLOBAL CHROME

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: Global
Control: Notification panel (bell icon click)
Reason: Notification content, format, real-time behavior unknown.
Action taken: NONE

---

UNKNOWN_REFERENCE_BEHAVIOR
Page: Global
Control: User menu dropdown (avatar + name click)
Reason: Menu items (profile, settings, logout, etc.) unknown.
Action taken: NONE

---

## RESOLVED

---

RESOLVED — 2026-08-21
Page: Global
Control: Global search modal (Ctrl+K)
Status: PARTIALLY RESOLVED — modal layout, 4 categories (Khách hàng, Lịch hẹn, CSKH, Nhân viên), minimum 2 chars. Search results format STILL UNKNOWN.
See: docs/clone/components.md § "Global Search Modal"

---

RESOLVED — 2026-08-21
Page: Global
Control: Branch selector dropdown
Status: RESOLVED — "Chi nhánh" header, "Tất cả chi nhánh" option, individual branches with green dot for selected.
See: docs/clone/components.md § "Branch Selector Dropdown"

---

RESOLVED — 2026-08-21
Page: Global
Control: Language selector (globe icon)
Status: RESOLVED — popover with "Ngôn ngữ" header, "Tiếng Việt" (default ✓), "Tiếng Anh".
See: docs/clone/components.md § "Language Selector Popover"

---

RESOLVED — 2026-08-21
Page: Global
Control: Sidebar collapse/expand behavior
Status: RESOLVED — toggle button in header, collapsed ~70-80px (icon + label stacked), expanded ~180px (icon + label horizontal, "MENU"/"KHÁC" section headings).
See: docs/clone/components.md § "Sidebar"

---

RESOLVED — 2026-08-22
Page: /reception
Control: Reception table populated state columns and row format
Status: RESOLVED — user-provided screenshot confirmed 9-column table:
SỐ PHIẾU | BỆNH NHÂN | BÁC SĨ TIẾP NHẬN | NHÂN SỰ TƯ VẤN | NGUỒN TIẾP NHẬN | TRẠNG THÁI | DỊCH VỤ ĐIỀU TRỊ | TỔNG TIỀN | THAO TÁC
Patient column shows name + [Mới/Cũ] badge + phone number on second line.
Action buttons: "Tiếp nhận" (blue, for Chờ khám), "Xong" (green, for Đang khám), ⋮ (all rows).
See: docs/clone/pages/reception.md

## Tiếp nhận — header row of the reception table is 256px tall

Status: OPEN, cosmetic. The screen works; there is a blank band above and below
the column titles.

What was established:

- The header cell's own content is small: cloning the same `<th>` into a
  detached table renders it at **23px**.
- Inside the real table it is **256px**, and so is every other `<th>` in the row.
- The `<table>` computes to 722px while thead(natural) + tbody = ~490px. Forcing
  `table { height: 1px }` does not shrink it, so the height is not inherited
  from an ancestor being stretched.
- It is not our stylesheet: disabling `styles/index.css` entirely makes the row
  **taller** (287px), not shorter.
- Unaffected by: `tr { height }`, `th { height/padding/line-height/display }`,
  `tbody { height: 100% }`, the Table's inline `style`, or the card's
  `min-height`.
- Other screens using the same antd Table (e.g. Thanh toán) render a normal
  header, so it is specific to this table's configuration rather than global.

Next thing to try: bisect `ReceptionTable`'s nine column definitions — the
difference from a working table is most likely in one of them (`render`,
`width`, or `ellipsis`), not in CSS.

---

## Danh mục — assumptions made while cloning the redesigned layout (2026-08-24)

Observed read-only on `staging.nfcdental.com/taxonomy/*`. Nothing was submitted
on the reference; every write below happened only against the local stack.

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: initial-letter colour square in the name column
Reason: only five letters could be observed (A, I → blue; S → amber; T → rose;
        M → emerald). That fits `charCode % 8`, so BlueDental uses an
        eight-colour palette indexed that way; the four unobserved slots
        (violet, cyan, indigo, pink) are our own choice.
Action taken: PENDING — see src/components/LetterAvatar.tsx
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: "Xuất" button
Reason: not clicked — the reference is read-only and the button's target
        (server-rendered file vs client export) could not be established
        without issuing the request.
Action taken: PENDING — BlueDental exports the current page of the table to
        .xlsx client-side via utils/exportExcel.ts.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: drag grips on group rows and table rows
Reason: dragging on the reference would have written a new sort order.
Action taken: PENDING — BlueDental persists a drag by rewriting `sortOrder` on
        every row whose position changed, and offers the same two moves from
        the keyboard (grip focused, ArrowUp/ArrowDown) and from the group row's
        overflow menu, because a drag-only affordance is unreachable without a
        pointer.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: group row overflow menu ("Thêm thao tác")
Reason: not opened on the reference.
Action taken: PENDING — BlueDental offers Đổi tên nhóm / Di chuyển lên /
        Di chuyển xuống / Xoá nhóm.
```

## Thẻ hồ sơ & Phương thức thanh toán — what was and was not built (2026-08-24)

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/payment-method, /taxonomy/tags
Control: "Tải ảnh QR" upload in both Thêm phương thức dialogs
Reason: uploading would have written to the reference. The field is visible in
        the dialog on staging (an image-plus button over a hidden file input),
        but its size limits, accepted types and where the image is shown
        afterwards could not be observed without submitting.
Action taken: BUILT with stated assumptions (2026-08-24). The upload itself is
        confirmed on the reference; the parts that could not be observed were
        chosen as follows, and each is a guess to revisit if the reference can
        ever be observed safely:
          - accepted types: JPEG, PNG, WEBP — the same set patient images accept.
          - size limit: 5 MB, chosen because a QR is a small square image.
          - one QR per account, replaced rather than accumulated.
          - the QR is shown in the add/edit dialog only. The reference's MoMo
            column list (Số điện thoại · Tên chủ tài khoản · Lần cập nhật cuối ·
            Thao tác) has no QR column, so none was added to the table.
        Storage follows the patient-image rule: bytes in MinIO, only the blob
        name in PostgreSQL.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/payment-method
Control: footer sentence
Reason: the reference renders "Hiển thị 0 trên 0" with no counted noun, unlike
        every other catalog footer ("... bản ghi", "... thẻ hồ sơ").
Action taken: matched exactly rather than inventing a noun.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/payment-method
Control: changing an account between MoMo and Ngân hàng
Reason: not attempted on the reference.
Action taken: PENDING — BlueDental fixes the kind at creation. A MoMo wallet and
        a bank account hold different required fields, so switching would leave
        the row half-filled; the user deletes and re-adds instead.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/tags
Control: whether a tag can be deactivated rather than deleted
Reason: only create was observed.
Action taken: PENDING — the entity carries IsActive and the API accepts it, but
        the screen only offers edit and delete, as the reference does.
```

## Nhóm phân loại — dialog and ordering (2026-08-24)

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: the "Tạo nhóm" dialog when editing an existing group
Reason: only the create dialog was seen. Whether the reference reuses the same
        dialog for an edit, and what it titles it, was not observed.
Action taken: BlueDental reuses it and titles the edit "Sửa nhóm".
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: where a newly created group lands in the list
Reason: the dialog prefills "Mức độ ưu tiên" with 0, but no group was created on
        the reference, so where 0 puts a new group among existing ones — and how
        the reference breaks ties between equal priorities — was not observed.
Action taken: BlueDental keeps the prefill at 0 as observed and sorts by
        (priority, name), so a new group lands among the other zeros
        alphabetically rather than being appended to the end.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: dragging a group while a search term is in the panel
Reason: not attempted on the reference.
Action taken: BlueDental refuses it — the panel is showing matches, not the
        order, so positions in it are not positions in the catalog. The grip
        shows "Xoá bộ lọc để sắp xếp lại".
```

## Danh mục — quan sát 2026-08-25 (rà soát parity toàn bộ tab)

Xem `save/taxonomy-parity-plan.md` để có bản đối chiếu đầy đủ. Những gì không mở được
mà không chạm vào dữ liệu staging:

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service
Control: select "% thuế" trong dialog dịch vụ
Reason: chỉ thấy giá trị mặc định "KCT"; mở select ra thì an toàn nhưng danh sách chưa
        được ghi nhận trong lượt này.
Action taken: NONE — cần một lượt quan sát riêng trước khi dựng.
```

```
RESOLVED 2026-09-24 (staging, được phép gõ thử)
Page: /taxonomy/service
Control: "Giá sau giảm" và "Thực thu từ khách (Đã gồm VAT)"
Kết quả: hai ô tính ngay khi gõ. net = giá trừ giảm (không âm); Trước thuế:
        Giá sau giảm = net, Thực thu = net × (1 + thuế); Sau thuế: Giá sau giảm =
        net ÷ (1 + thuế), Thực thu = net. Bảng số đo và cách server lưu:
        docs/clone/pages/taxonomy.md (mục "Cấu hình giá & thuế"), R-573.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service
Control: tab "Bảo hành" — 7 ô chọn thời hạn
Reason: chỉ thấy trạng thái mặc định ("Không bảo hành" được tích). Có loại trừ nhau hay
        không thì phải bấm thử.
Action taken: NONE — BlueDental sẽ coi là loại trừ nhau (một thời hạn duy nhất) vì đó là
        cách duy nhất có nghĩa với một cột WarrantyDays.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/prescription-template
Control: select "Sử dụng" trên dòng thuốc
Reason: chưa mở; danh sách lựa chọn chưa biết.
Action taken: NONE
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: mọi dialog danh mục
Control: hành vi khi bấm "Lưu"
Reason: submit sẽ ghi vào staging.
Action taken: NONE — thông báo thành công, validate phía server và quy tắc tự sinh
        "Mã dịch vụ" đều chưa quan sát được.
```

## Danh mục — giả định khi hiện thực P3–P7 (2026-08-25)

```
RESOLVED 2026-09-24 — giả định cũ đã được thay bằng công thức đo trên staging
Page: /taxonomy/service
Control: "Giá sau giảm" và "Thực thu từ khách (Đã gồm VAT)"
Khác với giả định: ở "Sau thuế" ô Giá sau giảm là net ÷ (1 + thuế), không phải
        net; và hai ô tính NGAY khi gõ, không chờ lưu. CatalogServiceConfig +
        servicePricing.ts cùng một công thức, test Domain có dãy số đo thật. R-573.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service
Control: tab "Bảo hành"
Reason: bản gốc vẽ 7 ô vuông; không bấm thử nên không biết có loại trừ nhau không.
Action taken: BlueDental coi là loại trừ — chọn một thời hạn sẽ bỏ các thời hạn
        khác, vì chỉ có một cột WarrantyDays. Ô "Tuỳ chỉnh" ghi thẳng số ngày.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service
Control: cột "Giá trị" của bảng công đoạn
Reason: bảng rỗng trên bản gốc, không có đơn vị ghi bên cạnh.
Action taken: lưu đúng con số đã nhập; ý nghĩa (tiền hay phần trăm) để cho module
        điều trị quyết định sau.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/medical-record-template
Control: định dạng lưu của tờ bệnh án
Reason: không xem được payload lưu.
Action taken: BlueDental lưu JSON các ô đã điền vào cột Content, khoá theo tên ô,
        để bố cục tờ A4 đổi về sau mà không cần migration — và để QuestPDF in
        được từ cùng dữ liệu đó (CLAUDE.md §8).
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/medicine
Control: ô "Cách dùng"
Reason: chưa rõ là ô nhập tự do hay select.
Action taken: dựng thành ô nhập tự do.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/<catalog>
Control: panel nhóm khi có rất nhiều nhóm
Reason: chi nhánh trên bản gốc chỉ có 9 nhóm, không thấy được nó phân trang,
        cuộn vô hạn hay tải hết một lần.
Action taken: BlueDental tải tối đa 200 nhóm một lần và không phân trang — quá số
        đó sẽ mất phần đuôi mà không báo. Cần quan sát lại trước khi có phòng khám
        thật vượt ngưỡng này.
```


```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/medicine, /taxonomy/prescription-template,
      /taxonomy/medical-record-template, /taxonomy/tags, /taxonomy/payment-method
Control: xoá bản ghi ở 5 danh mục không có cặp "Đang hoạt động" / "Đã xoá"
Reason: 6 danh mục có cặp checkbox thì đã quan sát được rõ — API của bản gốc trả
        về cả bản ghi `isDeleted: true` và dòng đó chỉ còn nút "Chỉnh sửa". Còn 5
        danh mục này không có checkbox nào, và chi nhánh quan sát được thì không
        có dữ liệu để xem một dòng đã xoá trông ra sao, nên không biết bản gốc
        xoá cứng hay xoá mềm rồi ẩn đi.
Action taken: BlueDental giữ nguyên hành vi cũ cho 5 danh mục này — vẫn là xoá
        mềm của ABP nhưng dòng bị ẩn khỏi danh sách. Nếu ẩn mà bản gốc không ẩn
        thì chỉ khác ở chỗ không khôi phục được; chọn cách này vì ở đây không có
        chỗ nào bỏ được cờ đã xoá, nên hiện ra sẽ thành dòng chết không gỡ được.
```

## Voucher — tab "Tạo một lượt" (2026-08-26)

ĐÃ QUAN SÁT ĐƯỢC (một phần) qua 3 ảnh chụp staging người dùng cung cấp
(2026-08-26): ô số lượng "Nhập số lượng mã (tối đa 100)"* rộng ~50% desktop;
hàng "Chọn mã để cấu hình riêng" / checkbox "Cấu hình tất cả"; lưới thẻ 4
cột, mỗi thẻ = "#N" + mã "HN-..." (đậm, xanh khi chọn) + ô "Tên voucher" có
sao đỏ trong placeholder; thẻ #1 mang đúng mã đang hiển thị ở tab "Tạo theo
số lượng"; bật "Cấu hình tất cả" → mọi thẻ viền xanh, ô số lượt full-width,
không có ô mã; chọn từng thẻ → ô "Mã ngẫu nhiên" (HN- + shuffle, sửa mã thẻ
đang chọn) cạnh ô "Nhập số lượt tối đa" + hint "Chỉ chữ in hoa, số, dấu gạch
ngang. Để trống để tạo tự động."; phần cấu hình chung (ngày, %/VNĐ, phạm vi,
dịch vụ, ngày trong tuần, exclusive) nằm dưới. Đã dựng theo đúng các ảnh này.

Bổ sung (ảnh 2026-08-26, 100 mã): lưới thẻ có scroll RIÊNG bên trong danh
sách (hàng cuối bị cắt ngang thẻ; local chốt 420px theo yêu cầu), không đẩy cả body
modal dài ra — các ô cấu hình chung bên dưới vẫn cuộn theo body như cũ.
Đã áp max-height + overflow-y:auto cho `.voucher-batch-cards`.

Còn lại chưa quan sát được:

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /voucher (staging.nfcdental.com — dialog "Tạo voucher khuyến mãi")
Control: tab "Tạo một lượt" — hành vi không nhìn thấy trên ảnh tĩnh:
        (1) payload gửi lên khi submit (một request batch hay N request lẻ,
            tên field), (2) click vào thẻ khi đang bật "Cấu hình tất cả" thì
            checkbox có tự bỏ chọn không, (3) xử lý khi hai thẻ trùng mã,
        (4) cách hiển thị lỗi khi thiếu tên voucher (viền đỏ thẻ? toast?).
Reason: ảnh chụp là tĩnh; phiên staging đã hết hạn nên không bấm thử được,
        và dù còn phiên cũng không được submit form trên hệ thống tham chiếu.
Action taken: BlueDental tự chọn: 1 request POST /vouchers/batch với
        configureAll + items[]; click thẻ khi đang "Cấu hình tất cả" sẽ bỏ
        chọn checkbox và chuyển sang cấu hình riêng thẻ đó; mã trùng trong
        danh sách bị chặn ở cả FE (toast) lẫn BE (BusinessException); thiếu
        tên → viền đỏ thẻ + toast "Vui lòng nhập tên cho tất cả voucher".
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /voucher (staging.nfcdental.com — dialog "Tạo voucher khuyến mãi")
Control: prefix "HN-" đứng trước mã voucher (addon của ô mã, và trên các thẻ
        ở tab "Tạo một lượt")
Reason: chỉ quan sát được duy nhất giá trị "HN-" trên staging; chưa bắt được
        request tạo voucher nên không biết prefix nằm trong payload hay do
        server tự gắn, và không biết nó là hằng số hệ thống hay cấu hình
        theo phòng khám. Mẫu mã bệnh nhân của bản gốc ({ClinicPrefix}{YY}{SEQ},
        ví dụ "DH" = Đức Hạnh — xem docs/clone/data-model.md) gợi ý mỗi phòng
        khám có prefix riêng, và "HN-" nhiều khả năng là prefix của phòng khám
        trên staging — nhưng chưa xác nhận được.
Action taken: BE sở hữu prefix — hằng VoucherConsts.DefaultPrefix ("HN"),
        trả về qua GET /api/v1/app/vouchers/code-prefix; FE fetch khi mở
        dialog tạo (useVoucherCodePrefix, cache cả phiên) và chỉ giữ "HN-"
        làm fallback hiển thị khi chưa fetch xong. Mã voucher vẫn sinh ở FE
        (generateRandomCode) dưới dạng trần; BE nối prefix vào khi lưu
        (ComposeFullCode) nên cột Code giữ mã đầy đủ "HN-XXXXXXXX" — đúng mã
        khách dùng khi quy đổi. Prefix vẫn lưu riêng ở cột Voucher.Prefix
        (nullable, tối đa 20 ký tự) để dialog sửa tách lại phần trần hiển thị.
        Khi xác định được nguồn thật (cấu hình chi nhánh?) sẽ nối
        VoucherConsts vào đó.
```

```
UNKNOWN_REFERENCE_BEHAVIOR
Page: /labo/mau-labo (app.nfcdental.com, khảo sát 2026-08-27)
Control: hàng dữ liệu, nút xem chi tiết, modal "Thông tin chung", lightbox
        "File phòng khám gửi về", và nút "Xuất Excel"
Reason: chi nhánh duy nhất của tài khoản khảo sát (NHA KHOA ĐỨC HẠNH PREMIUM)
        có 0 phiếu labo — GET /api/v1/orders trả data rỗng ở cả 4 tab lọc và
        mọi khoảng thời gian. Không thể tạo phiếu trên bản gốc để xem, và
        clinic chỉ có 1 chi nhánh nên không mượn được dữ liệu chi nhánh khác.
Action taken: NONE trên bản gốc. Toàn bộ cấu trúc cột, ánh xạ trường, hai
        chiều trạng thái (status / statusClinic), bảng màu badge, nội dung
        modal chi tiết, giới hạn upload ảnh (5 ảnh × 5 MB, thư mục
        labo/mau-labo), chốt "Chỉ được huỷ đơn hàng mới", và layout tờ in
        PHIẾU ĐẶT HÀNG LABO đều đọc từ bundle client đã phát hành
        (_next/static/chunks/fdc1fdcd4a190d4f.js, 371d50d53d0310c9.js) —
        xem docs/clone/pages/labo.md §2. Cần đối chiếu lại bằng mắt khi nào
        có chi nhánh tham chiếu thật sự có phiếu labo.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /labo/service-material (panel nhóm bên trái)
Control: kéo-thả sắp xếp nhóm phân loại
Reason: kéo-thả sẽ ghi thứ tự mới xuống server (mutation) nên không thử.
        Bundle không nạp thư viện dnd cho panel này, và dialog nhóm có ô
        "Mức độ ưu tiên" — hai dấu hiệu cho thấy thứ tự chỉ đặt bằng số,
        khác với panel nhóm ở /taxonomy vốn có kéo-thả.
Action taken: NONE. Tạm coi là KHÔNG có kéo-thả; nếu sau này quan sát được
        ngược lại thì bổ sung.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /labo/supplier, /labo/bite, /labo/finish-line, /labo/nhip,
      /labo/service-material
Control: nút Xoá, nút Lưu trong mọi dialog, và thông báo lỗi phía server
Reason: đều là thao tác ghi lên hệ thống production.
Action taken: NONE. Chỉ mở dialog để đọc cấu trúc trường rồi đóng bằng X /
        Escape. Quy tắc validate lấy từ schema Joi trong bundle
        (xem docs/clone/pages/labo.md §3.3, §4.3, §5.2).
```

UNKNOWN_REFERENCE_BEHAVIOR
Page: /report (tab Quản lý thu chi, tab Luân chuyển dòng tiền V2)
Control: nút Lưu trong các dialog "Thêm khoản thu", "Thêm danh mục thu nhập",
      "Tạo giao dịch nạp / rút / luân chuyển"; các nút Chỉnh sửa / Xóa /
      Duyệt / Từ chối trên từng dòng
Reason: đều ghi dữ liệu lên production. Chỉ mở dialog để đọc cấu trúc trường
      rồi đóng bằng Escape; không nhập, không bấm Lưu.
Action taken: NONE. 2026-09-21: đã mở (không lưu) đủ 7 dialog — Thêm khoản
      thu, Thêm chi phí, Thêm danh mục thu nhập, Tạo giao dịch nạp / rút /
      luân chuyển, Thêm danh mục sổ quỹ mới — cấu trúc trường ghi ở
      docs/clone/pages/report.md. Bản local nay gọi API thật (BE Finance).
      Vẫn chưa biết: validate lỗi phía server, nội dung hộp xác nhận
      xóa / duyệt / từ chối, toast sau khi lưu. File Excel tab 2 / 4 với
      dữ liệu thật cũng chưa tải được (chi nhánh gốc trống mọi kỳ, chỉ thấy
      toast "Không có dữ liệu để xuất"); cấu trúc lấy từ bundle JS — xem
      docs/clone/pages/report.md. Tài khoản staging sẽ cho tải file thật.
      ĐÃ GIẢI ĐÁP (2026-09-22, staging): các nút Lưu / Chỉnh sửa / Duyệt /
      Xoá / In của tab 2 đã bấm thật trên staging (chủ dự án cho phép):
      hộp xác nhận, toast, validate, xoá mềm, không có Từ chối — ghi ở
      docs/clone/pages/report.md §"Đợt đồng bộ staging 2026-09-22"; local
      đã dựng theo. File Excel tab 2 tải được từ staging (thu-nhap.xlsx /
      chi-phi.xlsx, cột Khách hàng = payerName hoặc "—"). Còn lại: toast
      sau Duyệt, nhãn nút in phiếu thu, cơ chế in, nút Hủy tab 4.
      2026-09-22 (2): nhãn nút in phiếu thu = "In khoản thu" (bundle
      `ev(type)`) — đã dựng; tab 1 chip "(đã hủy)" / "(thay thế)" và chữ đỏ
      "(đã huỷ)" ở Thanh toán đã dựng trên màn hình. Còn lại: toast sau
      Duyệt, cơ chế in, hộp Hủy tab 4, tiêu đề hộp xoá danh mục thu/chi.
      ĐÃ CHỐT (chủ dự án, 2026-09-22): toast sau Duyệt "Duyệt chi phí
      thành công" (quyết định), in = window.print (xác nhận), hộp xoá danh
      mục thu/chi "Xác nhận xoá" (ảnh staging), hộp Hủy tab 4 "Xác nhận hủy
      giao dịch" / "Hủy giao dịch" / toast "Đã hủy giao dịch" (quyết định).
      Còn: "Nạp vào dư nợ" / "Rút dư nợ".

ĐÃ GIẢI ĐÁP (2026-09-21) — dialog "Thêm mới" tab Chi phí: "Thêm chi phí" —
      Ngày tạo (khóa) | Ngày thực chi*; Chọn nhân viên | Người nhận; Số tiền* |
      Hình thức | Mục chi*; Nội dung chi (textarea rows=4). Đúng như suy đoán.

ĐÃ GIẢI ĐÁP (2026-09-21) — dialog "Thêm mục" của Danh mục sổ quỹ: tiêu đề
      "Thêm danh mục sổ quỹ mới", rộng 500; ô "Tên danh mục sổ quỹ", ô "Ghi chú
      (không bắt buộc)", nhãn "Màu" với 8 ô màu (#2671D8 #EF4444 #10B981
      #F59E0B #6366F1 #EC4899 #14B8A6 #64748B) + ô chọn màu tuỳ chỉnh, "Xem
      trước" hiện chip "Danh mục sổ quỹ"; Lưu chỉ bật khi đã nhập tên.
      Còn mờ: BE local chưa có trường ColorCode nên màu chưa lưu (đã nêu với
      chủ dự án).

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=appointment — dialog "Tạo lịch hẹn", khối "Lịch đã hẹn"
Control: nút tròn "Đổi cách xem" (chỉ hiện ở chế độ Ngày)
Reason: bấm nút là thao tác đọc, đã bấm và chụp lại được: icon đổi từ dạng
        hàng sang dạng cột, và lưới lùi sang phải chừa một cột nhãn ~200px.
        Nhưng ngày đang xem không có lịch hẹn nào nên không thấy được nội
        dung hai bố cục khác nhau ra sao. Không tạo lịch trên bản gốc để thử.
Action taken: NONE thêm trên bản gốc. ĐÃ GIẢI ĐÁP (2026-08-31): dialog lịch hẹn
        trên `main` dựng nút này thành công tắc "Xem theo giờ" / "Xem theo bác
        sĩ" — đúng cách hiểu "một làn chung" đổi sang "mỗi bác sĩ một làn".

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=appointment — dialog "Tạo lịch hẹn"
Control: nút "Lưu", nút "+ Thêm ngay" trong thẻ Ghi chú
Reason: đều ghi dữ liệu lên hệ thống production.
Action taken: NONE. Chỉ mở dialog, mở dropdown bác sĩ, đổi Ngày/Tuần/Tháng
        rồi đóng bằng X. Cấu trúc trường, kích thước và bảng màu đọc từ DOM
        và computed style — xem docs/clone/pages/patient-detail.md.

RESOLVED 2026-09-05 — nút "Lịch sử thay đổi" (/patient/<id>?tab=appointment)
        Đã mở được trên staging (chỉ đọc) với một bệnh nhân có sẵn lịch sử:
        thẻ thống kê, hàng lọc, bảng / dòng thời gian, panel mở rộng và
        footer đều đã đọc từ DOM + computed style; ghi ở
        docs/clone/pages/patient-detail.md và docs/clone/api.md. Còn chưa
        rõ: nút "Xuất dữ liệu" của bản gốc đang lỗi khi quan sát, nên nội
        dung file xuất là của BlueDental tự định nghĩa (CSV / Excel / JSON đủ
        cột). Không thao tác ghi nào được thực hiện trên bản gốc.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — bảng "Phiếu tư vấn"
Control: tay nắm kéo-thả ở cột đầu, và nút "Lưu" trong popover "Cấu hình cột"
Reason: cả hai đều ghi thứ tự / cấu hình cột xuống server.
Action taken: NONE. Đã đọc được danh sách cột và dạng công tắc bật/tắt trong
        popover. BlueDental chưa dựng tay nắm kéo-thả vì chưa có endpoint sắp
        xếp; cấu hình cột hiện chỉ giữ trong phiên.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — thao tác trên dòng chẩn đoán
Control: nút lịch (biểu tượng calendar) giữa "Tạo Dịch Vụ" và nút xoá
Reason: không bấm vì có khả năng mở luồng tạo lịch hẹn rồi ghi dữ liệu.
Action taken: NONE. BlueDental hiểu là mở dialog đặt lịch cho bệnh nhân đó,
        điền sẵn lý do từ tên chẩn đoán. Cần xác nhận lại.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id> — chế độ xem "Bệnh án"
Control: nút "Đồng bộ phiếu" ở thanh dưới
Reason: nút này ghi dữ liệu vào phiếu (nhiều khả năng chép thông tin bệnh nhân
        vào phần Hành chính của tờ A4). Không bấm trên bản gốc.
Action taken: NONE. BlueDental chưa dựng nút này; các ô hành chính vẫn nhập tay.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id> — chế độ xem "Bệnh án"
Control: bản in của 8 biểu mẫu còn lại (1, 3, 4, 5, 6, 7, 8, 9)
Reason: phải bấm "Thêm" mới thấy được bố cục từng tờ, mà "Thêm" là thao tác ghi.
Action taken: NONE. BlueDental liệt kê đủ 9 biểu mẫu đúng thứ tự và màu, nhưng
        chỉ vẽ được tờ số 2 (Bệnh án ngoại trú RHM) — tờ mà Danh mục đã dựng.
        Thêm 8 tờ kia sẽ báo rõ là chưa có bản in, không mở trang trắng.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id> — phân quyền cho Bệnh án
Control: tên subject phân quyền của bản gốc cho phiếu bệnh án
Reason: chỉ quan sát được endpoint (/patient-medical-record/files/{id}), không
        đọc được ma trận quyền của bản gốc cho mục này.
Action taken: NONE. BlueDental tự đặt subject `patientMedicalRecord`
        (read/create/update/delete/print). Cần đối chiếu lại nếu xem được ma
        trận quyền của bản gốc.

## UNKNOWN_REFERENCE_BEHAVIOR — ô tích trên thẻ phiếu bệnh án

Page: /patient/{id} -> Bệnh án -> Mục lục bệnh án
Control: ô tích ở góc trên mỗi thẻ phiếu
Reason: Bấm được, nhưng không quan sát được nó dùng để làm gì — không có nút nào
  đổi trạng thái theo nó trong lúc khảo sát, và thử các thao tác đi kèm thì có
  khả năng ghi vào hệ thống thật.
Action taken: NONE
BlueDental: dùng ô tích để chọn phiếu đem in và lọc chế độ "Toàn bộ". Đây là
  **suy đoán**, không phải hành vi đã đo.

## UNKNOWN_REFERENCE_BEHAVIOR — nút "Đồng bộ phiếu"

Page: /patient/{id} -> Bệnh án -> thanh dưới
Control: "Đồng bộ phiếu"
Reason: Tên gợi ý nó chép thông tin bệnh nhân vào các ô đầu phiếu, nhưng bấm là
  ghi vào phiếu thật.
Action taken: NONE
BlueDental: không dựng nút này.

## UNKNOWN_REFERENCE_BEHAVIOR — nút kéo sắp xếp ảnh trong "Chọn ảnh hiển thị"

Page: /patient/{id}?tab=consulting -> Danh sách ảnh
Control: nút tròn hình tay kéo ở góc dưới phải mỗi thẻ ảnh
Reason: Kéo thả để đổi thứ tự sẽ ghi thứ tự mới lên hệ thống thật.
Action taken: NONE
BlueDental: dựng nút cho đúng hình, nhưng **chưa nối** chức năng kéo — thứ tự
  ảnh chưa được lưu.


## UNKNOWN_REFERENCE_BEHAVIOR — sắp xếp lại ảnh phía server (tab Hình ảnh)

Page: /patient/{id}?tab=image
Control: nút kéo (grip) trên thẻ ảnh — thả vào vị trí mới trong cùng ngày
Reason: Bundle cho thấy client chỉ gửi `PUT /patient-images/reorder
  { id, ordering: <vị trí đích> }` cho **một** ảnh. Server đẩy các ảnh còn lại
  trong ngày như thế nào (dồn lên / đổi chỗ / để trùng ordering) không quan sát
  được vì kéo là ghi dữ liệu thật.
Action taken: NONE
BlueDental: đọc là "chuyển ảnh tới vị trí đích, các ảnh còn lại cùng ngày dồn
  lại theo thứ tự cũ" (giống danh sách kéo-thả thông thường) và đánh số lại
  1..N trong ngày đó. Đây là **suy đoán**.

## UNKNOWN_REFERENCE_BEHAVIOR — xoá ảnh (tab Hình ảnh)

Page: /patient/{id}?tab=image
Control: nút thùng rác đỏ trên thẻ ảnh
Reason: Mở modal "Xác nhận xoá ảnh" rồi xoá thật. Không bấm nên chưa thấy nhãn
  nút xác nhận của modal (bundle không truyền `confirmLabel`, dùng mặc định
  của component dùng chung).
Action taken: NONE
BlueDental: dùng modal xác nhận chung của app, nút "Xoá".

## UNKNOWN_REFERENCE_BEHAVIOR — tải ảnh (tab Hình ảnh)

Page: /patient/{id}?tab=image
Control: nút "Tải ảnh" (đã xác nhận nó mở hộp chọn file, không có dialog)
Reason: Không chọn file nên không thấy server kiểm tra gì thêm (kích thước,
  định dạng) ngoài những gì client tự làm (resize 1600px, tối đa 5 MB, 10
  file/lần, chỉ jpeg/png).
Action taken: NONE
BlueDental: giữ giới hạn client như bản gốc; server nhận jpeg/png/webp tối đa
  20 MB như hiện tại.

UNKNOWN_REFERENCE_BEHAVIOR

Page: Patient detail → Lịch hẹn → "Lịch sử thay đổi" modal
Control: Hành động / Trạng thái / Nguồn multi-selects
Reason: The boxes are multi-selects (reported by the product owner), but how the
reference draws several chosen values inside the 160px box (tags, "+n",
comma list) and whether its query repeats the key per value were not
observed. Local: small tags, overflow folded into "+n", repeated keys.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=prescription&create=true ("Thêm đơn thuốc")
Control: "Lưu" (submit) and the "Lưu đơn thuốc mẫu" checkbox
Reason: Saving is a POST on the reference; not clicked. The request payload,
  validation messages (beyond "Chọn bác sĩ*" and "Tên thuốc*" being required),
  the generated code format and what "Lưu đơn thuốc mẫu" stores (name of the
  template? whole slip?) were not observed.
Action taken: NONE
BlueDental: POST /api/v1/app/prescriptions with { staffId, diagnosisText,
  note, treatmentType, followUpDate, saveAsTemplate, templateName, items[] }.
  Owner's answer (2026-09-05): ticking the box reveals a text field
  "Tên đơn thuốc mẫu"; the prescription_template catalog entry takes that
  name, the lines, and the lời dặn as its description. Code format DT{yy}-{nnnn}
  is local (the reference's format was not seen).

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=prescription&create=true
Control: combobox "Chọn đơn thuốc mẫu"
Reason: Staging branch has no templates, so what a pick fills (lines only, or
  lines + lời dặn) and whether it replaces or appends lines was not observed.
Action taken: NONE (opened the empty list only)
BlueDental: picking a template replaces the lines with the template lines and
  fills "Nhập lời dặn" from the template content (assumption).

RESOLVED 2026-09-05 (product owner, not observation)

Page: /patient/{id}?tab=prescription
Control: "Thao tác" column of saved prescriptions
Reason: No patient with a prescription was reachable on staging (both
  branches) or production (first page of patients), so the row actions were
  not seen. The owner confirmed them: **Sửa** and **Xóa**, no print.
Action taken: NONE on the reference.
BlueDental: Sửa reopens the same dialog titled "Cập nhật đơn thuốc" (title
  assumed — the reference's edit title was not seen) · Xóa asks
  "Xác nhận xoá đơn thuốc <code>" then deletes.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=prescription&create=true
Control: "Lưu" with an incomplete form
Reason: The button renders enabled while "Chọn bác sĩ*" and "Tên thuốc*" are
  empty; whether a click shows inline errors, a toast, or nothing is a
  mutation path and was not tried.
Action taken: NONE
BlueDental: "Lưu" stays disabled until a doctor and at least one medicine
  line are set (the app-wide AppDialog rule), and until "Tên đơn thuốc mẫu"
  is filled when the template box is ticked.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=prescription&create=true
Control: "Tên thuốc*" search box
Reason: Typing into the picker was not done; whether the search hits
  /medicine-template/medicines again with a keyword or filters the 20 loaded
  rows client-side is unknown.
Action taken: NONE
BlueDental: client-side filter over the branch medicine catalog (≤200 rows).


UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=appointment
Control: "Trạng thái" select in the "Cập nhật lịch hẹn" dialog
Reason: Seen once, on a Trễ hẹn appointment, offering Đã huỷ and Trễ hẹn.
  Which options a booked, arrived or cancelled appointment gets, and whether a
  cancelled one can be edited or restored at all, was not observed — opening
  more rows risked nothing, but no such rows were at hand and saving is out.
Action taken: NONE (dialog closed without saving)
BlueDental: always Đã hẹn · Đã huỷ · Trễ hẹn (user decision 2026-09-05);
  Đã hẹn on a cancelled or late row puts it back on the book as Confirmed.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=appointment
Control: pencil / trash on a note row inside the edit dialog's "Ghi chú" card
Reason: Not clicked — editing or deleting a note would mutate production.
Action taken: NONE
BlueDental: notes are shown read-only in the dialog for now.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=care
Control: "Nhóm" column for a record of type special / recurring / base
Reason: The staging patient surveyed on 2026-09-05 only carried afterTreatment
  records ("Sau điều trị"); creating a record of another type would mutate
  production, so the label the reference prints for those types is unobserved.
Action taken: NONE
BlueDental: prints the CSKH module's group label ("CSKH đặc biệt", "Định kỳ",
  "CSKH cơ bản").

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=care
Control: "Xóa" inside the "Xóa lượt chăm sóc" confirm dialog
Reason: Opening the dialog was approved by the owner; confirming would delete a
  production record, so the request behind it was not observed.
Action taken: NONE (dialog dismissed with Huỷ)
BlueDental: DELETE /api/v1/app/care-records/{id}, soft delete, Manage
  permission, branch-guarded.

RESOLVED 2026-09-08 (staging, where saving is allowed)

Page: /patient/{id}?tab=labo (dialog Làm tiếp công đoạn / Bảo hành)
Control: "Lưu"
Resolution: the POST /v1/clinic-orders body was captured on staging — see
  docs/clone/api.md → Labo → "Patient tab: list, counters and the create flow".
  It carries sourceLabOrderId, the parent's code / treatmentServiceId /
  patientTreatmentId, serviceId, materialId, laboId, staffId, toothContents,
  toothColor, estimatedDeliveryDate = receiveBeforeDeadline, statusClinic
  ("guarantee" | "continue"), note, mediaIds. Both attempts were rejected by
  server rules ("Dịch vụ điều trị đã hoàn tất, không thể tạo phiếu Labo." and
  "Vui lòng chọn vật liệu."), so no staging record was created.
Still unknown: the Đặt mới body (assumed to be the same shape without
  sourceLabOrderId and with statusClinic "created"), and how a successful
  child row renders (no patient on staging could pass both rules).
BlueDental: CreateLaboOrderDto gains ParentOrderId; kind ContinueStage /
  Guarantee mirrors statusClinic continue / guarantee.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=labo (dialog Đặt mới, "Lựa chọn dịch vụ*" / "Vật liệu*")
Control: labo-service list and material list
Reason: Every treatment service on staging has service.laboIds = [] and the
  taxonomy type serviceMaterial is empty, so both lists only ever showed
  "Không có dữ liệu" / "Chọn dịch vụ trước". How a labo service is linked to a
  clinic service and how materials hang off a labo service was not observable.
Action taken: NONE
BlueDental: labo services = the local "Dịch vụ & vật liệu" catalog
  (/labo/service-material); materials = that service's materials.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=labo
Control: "Xem file" button in column "File Labo gửi về" with images present
Reason: No order on staging carried returned files; the button was disabled
  ("Xem file -") on every row. The lightbox seen on /labo (labo.md) is assumed
  to be the same.
Action taken: NONE
BlueDental: reuse the /labo lightbox over order.images.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=labo (dialog Đặt mới, "Bác sĩ chỉ định*")
Control: doctor list
Reason: GET /v1/staff/list?...&isDoctor=true returned 403 for the surveyed
  account, so the option label format is unobserved.
Action taken: NONE
BlueDental: local dentist list, label = staff name.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — treatment row, Thao tác → "Tạo phiếu thanh toán"
Control: Lưu, and the "Chia Tiền Tự Động" / "Chia Tiền Thủ Công" pair
Reason: The dialog was opened and measured read-only; the POST behind Lưu was
  never sent, so neither the request shape nor what the two split modes
  actually do could be observed. Whether the reference refuses an amount above
  the chosen lines' Còn nợ is likewise unobserved.
Action taken: NONE
BlueDental: one POST /api/v1/app/patient-payments for the whole slip, carrying
  treatmentServiceIds[] and splitMode. Tự động sends only the total and the
  server spreads it over the ticked lines, oldest first, capped at each line's
  Còn nợ; Thủ công sends items[] and the server takes them as typed. Overpaying
  the ticked lines is refused with the reference's own wording.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — treatment row, "Công đoạn" and "Chăm sóc sau điều trị"
Control: the green round + button; the radio-style care glyph
Reason: The only staging row had 0/0 công đoạn and care status "new", so what
  the cell shows once a line has steps, and whether the care glyph is a control
  or a read-out, could not be seen. Clicking either could write.
Action taken: NONE
BlueDental: + only when the line has no stage (it opens Kế hoạch điều trị,
  where stages are added); "completed/total" otherwise. The care cell is a
  read-out of the care record covering the line's stages.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — treatment row, "Bác sĩ hỗ trợ" and "Phụ tá"
Control: the two staff slots
Reason: The reference keeps `subStaffId` (Bác sĩ hỗ trợ) and `assistantStaffId`
  (Phụ tá) on the stage; both were null on staging, so how either is assigned
  is unobserved.
Action taken: NONE
BlueDental: neither is modelled; both print the reference's empty state
  ("Không có" and "Phụ tá: —").

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient (Danh sách bệnh nhân) — "Phân loại theo Tag" filter
Control: the option rows
Reason: GET /v1/medical-record/tag/list answers 403 for the surveyed account,
  so the dropdown only ever showed "Không tìm thấy dữ liệu" and a populated
  option could not be seen.
Action taken: NONE
BlueDental: plain text rows. The filter is the same widget as "Phân loại dịch
  vụ" down to the markup, so it is drawn the same way; the coloured chip is kept
  only where it was actually observed, on the record's own tag picker.

RESOLVED 2026-09-06 (second survey) — "Tải Ảnh" before the công đoạn exists

Page: /patient/{id} (Hồ sơ) — "Chi tiết phiếu", the stage form
Was unknown: whether the reference lets a picture be chosen before the công
  đoạn is saved.
Action taken: NONE on the reference — the form's markup answers it. The card
  carries its own hidden
  <input type="file" accept="image/jpeg,image/jpg,image/png" multiple>, and the
  button is not disabled.
BlueDental: the form's Tải Ảnh is live; chosen files are held and uploaded
  against the new stage id the moment Lưu succeeds.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — "Chi tiết phiếu", the stage form
Control: "Danh sách công đoạn"
Reason: It is the *service catalog's* own checklist — the stage's
  `stageServiceItems`, backed by `GET /v1/treatment-lines`'s
  `treatmentLineItems`. Both were empty on staging because the surveyed service
  declares no stages, so a populated one was never seen.
Action taken: NONE
BlueDental: prints "(Trống)"; the checklist is not modelled. The history's
  "Công đoạn" column prints the stage's own name rather than that checklist.

RESOLVED 2026-09-06 (second survey) — "Phụ tá" and "Bác sĩ hỗ trợ"

Page: /patient/{id} (Hồ sơ) — "Chi tiết phiếu", the stage form
Was unknown: how the reference stores the two helper slots.
Action taken: NONE on the reference — a GET of its own
  /v1/patient-stages answers it: the row carries `subStaffId` (Phụ tá) and
  `assistantStaffId` (Bác sĩ hỗ trợ) as separate nullable fields, both null on
  the surveyed stage.
BlueDental: both are stored. `TreatmentStage.SecondStaffId` is Bác sĩ hỗ trợ and
  the new `TreatmentStage.SubStaffId` is Phụ tá (migration
  20260906160000_AddStageSubStaff); the history row and the printed sheet read
  both names back, printing "(Trống)" when empty.

RESOLVED 2026-09-06 (second survey) — "Tạo Labo"

Page: /patient/{id} (Hồ sơ) — "Chi tiết phiếu", "Tạo Labo"
Was unknown: whether the button navigates or opens something.
Action taken: the button was clicked and the dialog it opens was read, then
  closed **without saving** — opening a form writes nothing, and the Lưu it
  carries was never pressed.
Observed: it opens the Labo "Đặt mới" dialog in place, prefilled from the công
  đoạn (patient, slip, service, dentist, teeth, Số phiếu Labo LABO-yyyyMMddN,
  Ngày/Giờ gửi = now).
BlueDental: the same dialog, over the Labo order contract BlueDental already
  had plus ToothShade / Quantity / TreatmentServiceId / TreatmentStageId
  (migration 20260906170000_AddLaboOrderTreatmentLink).

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — Labo "Đặt mới" raised from a công đoạn
Control: "Giờ nhận", "Tải ảnh", and "Chọn tất cả" over the teeth
Reason: The form was read but never submitted, so what the reference does with
  the received-by hour, with a file attached at order time, and with the
  select-all over teeth that arrived from the công đoạn, is unobserved.
Action taken: NONE
BlueDental: Giờ nhận is collected but not stored (LaboOrder.DueDate is a date);
  the teeth come from the công đoạn read-only; the form has no Tải ảnh.

RESOLVED 2026-09-06 — the two payment/stage write contracts above were read out
of the reference's own JavaScript bundle (a static asset, which rule 00 permits)
rather than by sending a request. See docs/clone/pages/patient-detail.md for the
schemas. Two facts worth keeping:

- The surveyed account has no `payment` ability at all (`GET /v1/payment-v2`
  answers 403), so the payment dialog could not have been saved on staging even
  with permission from the project owner.
- `treatmentStage` grants `create`, `continue` and `complete` but **no delete**,
  so a công đoạn created on staging could not have been undone.

RESOLVED 2026-09-06 — one receipt covering several services

Page: /patient/{id} (Hồ sơ) — "Tạo phiếu thanh toán"
Was unknown: the reference POSTs a single payment carrying `treatmentServiceIds[]`
  and, in manual mode, an `items[]` breakdown, but whether its payment history
  then shows one row per receipt or per service could not be seen — the history
  list is 403 for the surveyed account.
Action taken: NONE on the reference. The create contract came out of its own
  JavaScript bundle; the row count was settled locally instead of by writing.
BlueDental: `PatientPayment` now owns `PatientPaymentLine` children — one
  `(treatmentServiceId, amount)` per service — plus `SplitMode`. The dialog posts
  one receipt naming every ticked service, and the history shows one row for it.
  A receipt whose lines do not add up to its total, or a line of zero, is
  refused by the aggregate.

  Still unknown, and unobservable without the payment ability: whether the
  reference's history row itself expands to show the per-service breakdown.
  BlueDental shows the receipt's total on the row.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the treatment table
Control: a service line that has no công đoạn yet
Reason: The reference's table is built from `/v1/patient-timeline`, whose rows
  are all `type: "stage"`. Every staging slip inspected already had at least one
  công đoạn, so whether a line with none appears at all — and if so under what
  `type` — was never observable. Accepting an advise on the reference to make
  one would be a write.
Action taken: NONE
BlueDental: such a line still gets one row, with an empty Nội dung điều trị, so
  its "+" stays reachable. That is a superset of what the reference was seen to
  do, never a subset.

RESOLVED 2026-09-06 (second survey) — Labo "Đặt mới": Giờ nhận and Tải ảnh

Page: /patient/{id} (Hồ sơ) — Labo "Đặt mới" raised from a công đoạn
Was unknown: what the received-by hour and the form's file tile do.
Action taken: the form was read, never submitted.
Observed: `Giờ nhận` is a plain time field beside `Ngày nhận dự kiến` in a
  `minmax(0,1fr) 140px` pair, and `Tải ảnh` is a **square 80px tile** at the
  bottom of the form over its own hidden single-file input.
BlueDental: both are drawn. `Giờ nhận` is still not stored — `LaboOrder.DueDate`
  is a date — and the picture is attached to the công đoạn the order was raised
  from, since a labo order has no image collection of its own. Whether the
  reference files it against the order instead stays unobserved.

## PATIENT DETAIL — Tab Kế hoạch điều trị (re-survey 2026-09-07, staging)

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — "Tạo phiếu dịch vụ"
Control: `Lưu`
Reason: The form was filled on staging but never saved, so the POST payload of
  `/v1/patient-treatments` and what the response carries were not observed.
Action taken: NONE
BlueDental: `POST /api/v1/app/patient-treatments` with the fields listed in
  `docs/clone/api.md`; the new slip lists as "Đã tạo".

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — summary cards
Control: "Dịch vụ đang điều trị" / "Dịch vụ có công đoạn gần nhất"
Reason: `/patient-treatments/summary` answered `{ active: [], recent: [] }` on
  every surveyed record, so the exact shape of a non-empty answer is unknown.
Action taken: NONE
BlueDental: both cards are derived client-side from the slip list (lines in
  treatment; lines with at least one công đoạn).

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — "Chọn răng"
Control: `Răng sữa` radio
Reason: Switching to deciduous teeth only cleared the picks on staging; whether
  a saved deciduous pick is stored differently (FDI 51–85) was not observable
  without saving.
Action taken: NONE
BlueDental: deciduous teeth use their FDI numbers (51–85) and clear the picks
  when the dentition changes, as observed.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — table
Control: `In bệnh án` (clipboard icon) and the slip code link
Reason: Both leave the tab (print sheet / `/treatment-plan/{planId}` detail
  page); the owner asked for the button to exist without an action and for the
  detail page to be a later round.
Action taken: NONE
BlueDental: the button renders and does nothing. **Updated 2026-09-07**: the
  detail page is built (F-39, `pages/treatment-plan-detail.md`); the code link,
  the items in the two summary cards and the ≤640 card head all navigate to
  `/patient/{id}/treatment-plan/{planId}`.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — service pills
Control: "Chuyển đổi" status on a service line
Reason: Seen once on staging on a line that had been replaced; what replaces it
  and whether the original stays billable was not observable.
Action taken: NONE
BlueDental: `SERVICE_LINE_STATUS.Replaced` renders "Chuyển đổi" in the
  reference's cyan pill. **Updated 2026-09-21**: such a line is measured out of
  the slip's money — DT33 holds one and does not charge it.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — empty table
Control: the table with no slip
Reason: Every surveyed record already had slips, so the empty-state text was
  never seen.
Action taken: NONE
BlueDental: "Chưa có kế hoạch điều trị".

Re-survey 2026-09-21 (staging) — what the second pass settled and what it did not:

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — "Tạo phiếu dịch vụ"
Control: `Bác sĩ chẩn đoán 1` / `Chẩn đoán 2`
Reason: Both are disabled on the reference and carry no asterisk; nothing could
  be typed into them, and picking a service far enough to watch them fill would
  have meant saving.
Action taken: NONE

RESOLVED 2026-09-22 — settled without touching the reference, by opening
  "Cập nhật phiếu dịch vụ" on an existing line (read-only) and reading the
  `patient-advises` payload already in the Network tab. The two fields hold the
  **chẩn đoán's own two doctors**, not the advisor and not the condition: the
  line's `patientDiagnosis.staffId` / `.secondStaffId`. They are lists of
  **people**. A line whose chẩn đoán has no second doctor leaves
  "Chẩn đoán 2" **empty**, which is what the reference shows — an earlier draft
  read that emptiness as "the field holds the condition" and bound the diagnosis
  name into it. `Tình trạng răng:` prints with nothing after it.
BlueDental: both disabled, fed by `diagnosisStaffId` / `diagnosisSecondStaffId`
  on `PatientAdviseDto`. The create chain no longer needs a diagnosis id at all
  — saving writes only the service line and the DT slip, and
  `PatientAdvise.DiagnosisId` / `.PatientDiagnosisId` became nullable
  (migration `AdviseDiagnosisOptional`). See R-441, R-447/R-448, R-451…R-454.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — table row tint
Control: a cancelled slip
Reason: The reference's own row map names `bg-red-default-50/60` for a cancelled
  slip, but `bg-red-default-50` is not defined anywhere in its stylesheet, so
  the class resolves to nothing and such a row renders untinted. No cancelled
  slip was on hand to confirm what it actually looks like.
Action taken: NONE
BlueDental: a finished slip is tinted green; a cancelled one is left untinted,
  matching what the reference renders rather than what it intends.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=treatment-plan — money rollup
Control: `Đã chuyển` (transferred) service lines
Reason: A `Chuyển đổi` line was measured out of the slip total (DT33 held one
  and did not charge it). No slip with an `Đã chuyển` line was available, so
  whether it is excluded the same way is inferred, not observed.
Action taken: NONE
BlueDental: excludes `Chuyển đổi` and `Đã chuyển` alike, on the reasoning that
  both mean the work is billed on another line or another slip.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} — the tab strip
Control: the "Hóa đơn" tab
Reason: The reference's tab list carries nine tabs and no "Hóa đơn"; the earlier
  survey recorded ten. Whether the tab was withdrawn or is gated by a permission
  this account lacks could not be told apart from outside.
Action taken: NONE
BlueDental: the tenth tab is left in place pending the owner's call.

Re-survey 2026-09-21 (đợt 2) — what the search sweep settled:

- **Every picker on this screen searches on the server.** Typing in the
  reference's "Thêm dịch vụ mới" fires
  `care-service/list?search=…&page=1&perPage=20`, and its own component takes
  `fetchServices` / `fetchGroups` / `fetchGroupServices` and pages as the popup
  is scrolled. BlueDental was holding one capped page and matching it in the
  browser, which quietly hid every row past that page.
- **A finished slip has no "Thêm dịch vụ mới".** The `done` slip DT32's toolbar
  is `Thêm công đoạn` · `Tạo Đơn Thuốc` · `In Hóa Đơn` · printer; the open slip
  DT33 also has the picker.
- **The Thanh toán row has three actions**, not one: `Xem` · `Chỉnh sửa` · a red
  `Huỷ`.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=payment-v2
Control: `Chỉnh sửa` on a receipt row
Reason: The dialog behind it was not opened — it writes, and the surveyed
  account has no `payment` ability on staging, so a PATCH could not be taken
  back if it went through. What it may change is therefore unobserved; the
  bundle's own API list shows the receipt endpoints as
  `create · PATCH · void · finalize · export`.
Action taken: NONE
BlueDental: the dialog edits only how the money was taken — channel, account,
  date, note — and leaves the amount and the per-service split alone, because
  the slip's rollup and every line's "Còn nợ" are derived from those. `Huỷ` maps
  to the reference's `void`: locally a delete on a fully audited aggregate, so
  the row is soft-deleted rather than erased.

Settled by this pass (previously unknown):

- **The two money columns.** "Còn lại" is `debt` = totalPrice − net paid, and
  "Phải thu" is `max(0, receivable)` = completed value − net paid. DT33, a slip
  with an untouched 1.000.000 đ line, answered `debt: 1000000, receivable: 0`;
  the patient rollup and DT32 agreed. BlueDental had the two swapped, which
  showed 0 đ where the reference shows the outstanding balance and printed a
  negative "Phải thu" whenever a patient had paid ahead.
- **"Chuyển đổi" is not charged.** DT33 carries a 1.000.000 đ line plus a
  909.091 đ `replaced` one and reports `totalPrice: 1000000`.
- **The status palette** for every pill, including the three BlueDental had
  wrong (Đang điều trị, Bảo hành, Đã chuyển).
- **The two service lists differ** only in the DT code chip: the per-slip list
  prints it, "Xem tất cả dịch vụ" does not.
- **"Hóa đơn" bills the slip**, one line named `Kế hoạch điều trị DT<n>`.
- **The create form** no longer opens on "Người tạo"; it opens on
  `Nhân sự tư vấn 1*` with the same `+` the update form has.

Deliberate deviations recorded with the owner (2026-09-07):

- The app's primary colour (`--bd-primary`, #6366f1) replaces the reference's
  blue on every control of this tab — owner's rule.
- Tables fold into "Thêm đơn thuốc"-style record cards at ≤640px — owner's rule.
- The pager is the app's shared `useTablePagination` pager, not the reference's
  outlined Trước/Sau pager — owner's rule of 2026-09-07 ("dùng pagination có
  sẵn").
- "Đã tạo" is derived on the client: local slips open as InProgress, and the
  pill reads "Đã tạo" while every line is still Created.
- Font family and the modal mask blur follow the house chrome; the staging
  discount input overflows its cell at 640px and is not reproduced; staging's
  care-service list returned 403 for the surveyed role; the invoice modal's
  pager belongs to the invoice feature and is out of scope here.
- **The slip table scrolls inside its card, the page does not** (2026-09-21).
  The tab sits in `pd-pane--fill`, the house pane seven patient tabs share, so
  once a patient has more slips than fit the card grows a scroller of its own
  while the page stays put; the reference lets the page grow instead. Left as
  is — the pane is an app-wide decision, not this tab's.

---

## TREATMENT PLAN DETAIL (/patient/{id}/treatment-plan/{planId}) — 2026-09-07

Surveyed on production (read-only) and staging. Every entry below is a control
whose effect could not be observed without saving.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=detail
Control: `Thêm dịch vụ mới` service picker
Reason: Picking a service adds a line to the slip on the reference (a write).
  Owner's screenshots 2026-09-07: it appends an editable row at the bottom of
  the table (status pill with Đã tạo / Đang điều trị / Hoàn thành / Chuyển đổi
  / Đã chuyển / Bảo hành / Hủy dịch vụ; Chẩn đoán, Bác sĩ, tooth button, Số
  lượng, Đơn giá, Ghi chú, BS chẩn đoán 1–2, Tư vấn 1–2) with Lưu ✓ / Hủy ✗.
  In group mode a clicked group shows a back arrow + a table of its services
  (Dịch vụ / Giá gốc / Giảm giá / Thành tiền) inside the popover. What Lưu
  sends was not observed (no save on production).
Action taken: NONE
BlueDental: rebuilt to the screenshots 2026-09-07 (`useDraftServiceRow`,
  `draftServiceCells.tsx`, group table in `PlanServicePicker`). Lưu posts
  `POST patient-treatments/{id}/services` (new endpoint, columns on
  `bd_treatment_services` via migration `20260907090000`). Not yet retested
  on the real stack.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=detail
Control: `Chuyển đổi` in the status pill menu of a service line
Reason: Converting replaces the line with another service on the reference; the
  follow-up dialog was not opened because the pill menu already mutates on pick.
Action taken: NONE
BlueDental: the menu entry shows a toast and does nothing else; the line status
  `Chuyển đổi` renders when the API reports it.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=debt
Control: the Dư nợ table
Reason: Empty on every slip observed, so which lines it lists and where `Dư nợ`
  per line comes from is unknown.
Action taken: NONE
BlueDental: lists the slip's lines that carry a payment made with the
  `OutstandingDebt` method, `Dư nợ` = that amount. Assumption.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=payment-v2
Control: `In hóa đơn tổng` → "Chi tiết phiếu" with `Mã thanh toán: Tổng hợp`
Reason: The three totals (`Doanh thu dự kiến`, `Đã thanh toán`, `Công nợ`) were
  read on a slip with one receipt; whether `Đã thanh toán` is net of refunds on
  the reference was not observable.
Action taken: NONE
BlueDental: the three totals are the head figures `totalPrice`, `totalPaid`,
  `debt` of the slip (net, as the API reports them). Assumption.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=refund — dialog "Hoàn tiền"
Control: the service table on a line that was already partly refunded, and
  `Loại = Hoàn tiền dư nợ`
Reason: Observed on a slip with no prior refund; the debt variant needs a held
  balance the surveyed patient did not have.
Action taken: NONE
BlueDental: `Đã thanh toán` shows the gross collected, `Đã hoàn` the refunded
  sum, and the box accepts up to the net still held. `Hoàn tiền dư nợ` posts a
  Refund without `treatmentPlanId` against the patient's held balance. Both are
  assumptions; the server refuses a refund on a fully paid line (see
  `docs/testing/features/treatment-plan-detail.md`).

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=detail
Control: `Tạo Đơn Thuốc`, `In Hóa Đơn`
Reason: Both leave the page. (The printer icon was observed on 2026-09-07: it
  opens the slip's "Chi tiết phiếu", and `In Phiếu` prints "PHIẾU ĐIỀU TRỊ" —
  see the page doc.)
Action taken: NONE
BlueDental: `Tạo Đơn Thuốc` opens the Đơn thuốc tab with `create=true`;
  `In Hóa Đơn` opens the invoice modal.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=detail → printer icon → "Chi tiết phiếu"
Control: the columns of `CHI TIẾT DỊCH VỤ` to the right of `Thành tiền`
Reason: The table scrolls horizontally and only the columns up to `Thành tiền`
  were visible in the capture; the scrollbar was not dragged.
Action taken: NONE
BlueDental: the table ends at `Thành tiền`.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId}?planTab=payment-v2 → eye → "Chi tiết phiếu" → `In Hoá Đơn`
Control: the print of a **single** receipt (and of a refund row)
Reason: Only the aggregate print ("In hóa đơn tổng" → In Hoá Đơn) was observed
  — one "BIÊN LAI THU TIỀN" sheet with `Nhân viên` blank, `Phương thức TT:
  Tổng hợp` and the treating dentist under `Người lập phiếu`. Opening the
  single-receipt print preview was not repeated on production.
Action taken: NONE
BlueDental: the same sheet, with the receipt's own date, `Nhân viên` = the
  collector, its channel and amount, and the collector signing `Người lập
  phiếu` (the dentist when no collector is known).

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — form "Tạo chẩn đoán"
Control: nút "Thêm chẩn đoán" (xanh, trải hết cột phải)
Reason: bấm trên staging chỉ thấy form xếp thêm một chẩn đoán vào phiếu; không
        rõ khi lưu tạo một hay nhiều bản ghi, và bản production không được
        bấm. Chủ dự án chốt tạm vô hiệu nút này (2026-09-07).
Action taken: NONE trên production. BlueDental hiện lưu một chẩn đoán mỗi lần.
RESOLVED 2026-09-24: đọc từ bundle đã publish (`en` trong form chẩn đoán):
  tạo **một** bản ghi (`POST patient-diagnoses`), rồi chạy hàm reset `J` —
  bác sĩ 1 về bác sĩ mặc định, tắt bác sĩ 2, xoá chẩn đoán, ghi chú, răng — và
  **không** đóng form. Chỉ có trên form tạo mới. BlueDental làm theo; khác biệt
  duy nhất: bản gốc đặt sẵn bác sĩ 1 = người đăng nhập nếu là bác sĩ
  (`isDoctor && userId`), BlueDental để trống như lúc mở form.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — chân "Phiếu tư vấn", "Voucher áp dụng"
Control: nút "Chọn voucher" và popover tìm voucher
Reason: staging tải `GET /voucher/available?customerTarget=returning` khi mở
        tab nhưng không có voucher nào cho kế hoạch, nên chỉ thấy trạng thái
        rỗng. Ảnh chủ dự án gửi 2026-09-08 (staging có một voucher "10đ"
        phạm vi "Kế hoạch") cho thấy thẻ voucher, thẻ đã chọn màu xanh lá, nút
        ngoài đổi thành "Voucher (1)" và "Tổng tiền" trừ đúng 10đ. Chọn được
        nhiều voucher. Chưa thấy: voucher "độc quyền" xử lý ra sao, và bấm
        chọn có gửi request lưu lên phiếu/kế hoạch hay không.
Action taken: NONE trên production. BlueDental (2026-09-07) gọi
        `GET /api/v1/app/vouchers/available?orderAmount=<tổng các dòng đã tick>`
        và chỉ giữ voucher `scopeTarget = treatment`; mỗi dòng: mã đậm, tên,
        mức giảm "-10%"/"-500.000đ"; cho chọn nhiều, voucher `isExclusive`
        đứng một mình; giảm giá tính trên client bằng đúng công thức
        `Voucher.CalculateDiscount`, trừ vào "Tổng tiền"; chọn voucher chỉ là
        state trên trang, chưa gửi `apply-voucher` lên phiếu.
RESOLVED 2026-09-28 (staging, ghi thật, BA mục 24): chọn voucher **không** gửi
        gì — đúng như BlueDental. Bấm "Thêm kế hoạch điều trị" gửi hai lệnh:
        `POST patient-treatments` (không có voucher) rồi
        `POST voucher/apply { couponId, targetType: "patientTreatment",
        targetId: <planId>, orderValue }`. Server tự tính tiền giảm, ghi
        `appliedCoupons[]` + `voucherDiscountAmount` lên kế hoạch và tăng
        `usedCount` **ngay lúc tạo kế hoạch**, không phải lúc thanh toán.
        Huỷ dòng dịch vụ duy nhất của kế hoạch không hoàn lượt (vẫn 1/5).
        Chưa thấy: huỷ/xoá cả kế hoạch (trang gốc không có nút), voucher
        độc quyền kết hợp, `perCustomerLimit` có chặn ở server không.
        BlueDental hiện chỉ gửi số tiền → `Lượt dùng` đứng mãi ở 0 — xem
        `api.md` mục "Vouchers".

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — form "Tạo chẩn đoán"
Control: nút tròn 36px "+" cạnh "Bác sĩ chẩn đoán 1"
Reason: trên staging bấm bật thêm ô "Bác sĩ chẩn đoán 2"; chưa rõ bấm lần nữa
        có ẩn ô và xoá giá trị hay không (không kiểm tra khi ô đã có dữ liệu).
Action taken: NONE trên production. BlueDental: bấm lại thì ẩn ô và bỏ giá trị.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — dialog "Chọn Dịch Vụ" (nút Tạo dịch vụ)
Control: bảng dịch vụ, nút nhóm dịch vụ, ô tìm kiếm, nút "Lưu"
Reason: tài khoản staging bị 403 khi tải danh sách dịch vụ / nhóm / nhân sự,
        nên chỉ quan sát được trạng thái rỗng: chưa thấy một hàng dịch vụ
        khi tick trông thế nào (ô giá, số lượng, %/VNĐ, ghi chú), nút nhóm
        lọc hay chọn cả nhóm, tìm kiếm lọc tại chỗ hay gọi API, và request
        khi bấm Lưu (một hay nhiều bản ghi). Production không được bấm.
Action taken: NONE trên production. BlueDental (2026-09-07): tick mở editor
        trên hàng như bảng kế hoạch điều trị, nhóm chỉ lọc, tìm kiếm lọc tại
        chỗ, Lưu gọi `POST /api/v1/app/patient-advises` cho từng dòng tick.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — dialog "Chi tiết phiếu" (nút máy in ở chân Phiếu tư vấn)
Control: nút "In hóa đơn kèm chẩn đoán", nút "In Hoá Đơn", nút "Sửa" trong bản xem trước
Reason: chỉ có ảnh chụp production của dialog và CSS/JS trong bundle tĩnh;
        không bấm hai nút In trên production nên bố cục hai bản in dựng
        theo mã nguồn bundle; ảnh production của "Phiếu Báo Giá" (chủ dự án
        gửi 2026-09-08) không có phần chữ ký; chủ dự án xác nhận bản "Hóa
        Đơn Kèm Chẩn Đoán" trên production cũng không có → local bỏ cả hai.
        Chưa rõ "Nội dung chẩn đoán" của bác sĩ trên bản gốc lấy từ trường
        nào (local lấy `note` của phiếu chẩn đoán, trống thì dùng đoạn văn
        mẫu). "Giảm giá bác sĩ" trên bản gốc = giảm tay + voucher; local chưa
        có giảm tay nên chỉ là voucher kế hoạch. Nút "Gửi Khách Hàng
        (Zalo/FB)" trên bản gốc cũng chỉ là nút chờ (không thấy request).
Action taken: NONE trên production. BlueDental (2026-09-08): dựng dialog và
        hai bản xem trước theo bundle, in bằng `window.print` chỉ giữ phần
        phiếu; sửa nội dung chẩn đoán chỉ sống trong bản xem trước, không
        ghi lên server.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — Labo "Đặt mới", the Tải ảnh tile
Control: how a chosen-but-not-yet-saved picture is drawn (the "draft" strip)
Reason: Reaching that state means putting a file into a production form. The
  tile sits over a hidden `input[type=file]` (`accept="image/*"`, `multiple`),
  and a selection there may upload immediately — `.claude/rules/00-reference-readonly.md`
  forbids uploads and treats an unknown control as unsafe. The saved form could
  not be read back either: all 20 Labo orders on staging have an empty "File
  Labo gửi về" cell, so none renders an attached picture.
Action taken: NONE — the empty tile was measured (80×80, `border-dashed
  #B9C4D4`, label `#2671D8` 14px/500, hover fill `#E7F0FB`); no file attached.
BlueDental: ASSUMPTION — drafts render as **80×80** thumbnails in a wrapping
  flex row beside the tile, each with a 22px × to drop it, uploaded only after
  the order is saved. 80px is taken from the tile actually measured next to
  them, replacing an earlier 160px that was not derived from anything. If the
  reference is ever seen with drafts, this is the first thing to re-measure.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the treatment table, ô Công đoạn
Control: the disabled "+" shown when the service line reads "Chuyển đổi"
Reason: Observed on staging 2026-09-07 (patient `HN8516`, two rows on plan DT23):
  the reference draws the `+` but disabled — `bg-[#F6F8FB]`, `text-[#98A2B3]`,
  `opacity-.5`, `cursor-not-allowed`, tooltip trigger kept. What the tooltip
  *says* could not be read: the button carries `disabled:pointer-events-none`,
  so hovering it fires nothing, and there is no way to reach the text without
  driving the page's own JS.
Action taken: NONE — read only; no line was converted to produce the state.
BlueDental: not modelled. The Công đoạn cell branches on the công đoạn's own
  `stageDone` and the service's `warrantyDays`, with no branch for a converted
  line, so such a row keeps a live green `+`. Our own status vocabulary calls
  the nearest state `Replaced` / "Đã thay thế" rather than "Chuyển đổi", so the
  mapping between the two is itself unconfirmed.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — Labo "Đặt mới", the two chip strips
Control: the magnifier beside `Lựa chọn dịch vụ*` and `Vật liệu*`
Reason: The reference puts a round magnifier button next to each strip's label,
  which opens a "Tìm dịch vụ" popover (recorded in pages/patient-detail.md,
  Tab 6). On staging the underlying lists are empty ("Không có dữ liệu" /
  "Chọn dịch vụ trước"), so the popover's own contents — its field, its empty
  state, whether it filters on the server — were never seen with data.
Action taken: NONE — the strips were read with their empty pills in place.
BlueDental: the magnifier is not built. Both strips list every option they have,
  which is workable while the demo clinic's lists are short but diverges from
  the reference as soon as they are not.

RESOLVED 2026-09-07 — un-ticking "Hoàn thành" on a công đoạn

Page: /patient/{id} (Hồ sơ) — "Chi tiết phiếu", LỊCH SỬ ĐIỀU TRỊ
Was: `api.md` recorded the reference's `PUT /v1/patient-stages/{id}/revert-status`
  beside its `status` route, against which the clone said **"no revert yet"** —
  its Hoàn thành box was disabled the moment a công đoạn closed.
Action taken: NONE on the reference. Its box could not be exercised either way:
  ticking or un-ticking a công đoạn on staging is a write, which
  .claude/rules/00-reference-readonly.md forbids. The route itself was read from
  the reference's own JS bundle in the 2026-09-06 survey (a static asset).
Decided by the project owner: follow the reference — the box turns both ways.
BlueDental: `TreatmentStage.Revert()` + `POST /treatment-stages/{id}/revert-status`,
  behind the same `treatmentStage.complete` ability, because the reference's
  ability list for that subject has no entry of its own for the revert. The
  công đoạn returns to `InProgress` with `completedAt` cleared, and the service
  line follows it back out of `Done` (and the slip out of `Completed`).

Still UNKNOWN, and not observable without writing to the reference:
  - which status the reference restores (we chose `InProgress`, not `Pending`,
    since the visit did happen — nothing records the status it held before);
  - whether the reference lets an **earlier** công đoạn of a line be re-opened.
    We keep the clone's existing rule: only the line's newest công đoạn is
    workable, so only that one can be un-ticked.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient (Danh sách bệnh nhân) — the Dịch vụ and Bác sĩ columns
Control: which single service and doctor a row names
Reason: The reference prints exactly one of each — read 2026-09-07 across 40 of
  its 54 patients, none carrying a second name, including `HN8516` which holds
  two slips and several lines. Which one it picks could not be settled: every
  multi-line patient on staging repeats the *same* catalog service, so "newest",
  "first" and "any" all give the same answer there. Producing a patient with two
  different services would be a write.
Action taken: NONE — read the list response and paged the table, nothing else.
BlueDental: names the **newest** live service line (`CreationTime` descending)
  and the dentist of the slip that line belongs to, so the two columns describe
  one piece of work. The project owner asked for "dịch vụ mới nhất mà bệnh nhân
  đang khám", which this follows.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient (Danh sách bệnh nhân) — "Lần khám cuối"
Control: what fills the column
Reason: `lastTreatmentDate` is **null on every row** of the reference's own
  response, yet the column shows a time for every patient — and each one matches
  that record's `createdAt` to the minute (e.g. `2026-09-07T01:32:41Z` → "07/09/2026
  08:32" at UTC+7). So the reference is showing the profile's creation time under
  a heading that says "last visit", which is either a fallback or a defect of its
  own. Its intent is unobservable from outside.
Action taken: NONE — read only.
BlueDental: fills it from the patient's last appointment, falling back to
  `RegisteredAt` — which is what the heading claims, and coincides with the
  reference for a patient who has never been seen.

RESOLVED 2026-09-07 — "Tạo tái khám": what Tái Khám and Chi Tiết open

Page: /patient/{id} (Hồ sơ) — the "Tạo tái khám" listing
Was: the clone sent Tái Khám to the appointment editor and Chi Tiết to "Chi tiết
  phiếu", neither of which is what the reference does.
Action taken: opened both on the reference and closed them again with Đóng — no
  form was saved, no công đoạn raised.
Observed: Tái Khám **replaces** the listing with a "Tạo tái khám" form (same
  title; Đóng steps back to the rows), laid out exactly like the stage form, with
  a footer of Đóng and Lưu. Chi Tiết **stacks** a read-only "Chi tiết dịch vụ"
  over the listing: 772px, four sections in a two-column grid, footer Đóng only.
BlueDental: both built. Still divergent inside them —
  - the form's "Danh sách công đoạn" is the service catalog's own checklist
    (`stageServiceItems`), which BlueDental does not model, so it reads "(Trống)"
    as it does everywhere else;
  - "Chi tiết dịch vụ" leaves Chẩn đoán, Bác sĩ chẩn đoán 1, Chẩn đoán 2 and
    Nhân sự tư vấn 2 as em dashes: BlueDental keeps the diagnosis on the
    consulting line rather than the slip's service, and records one consultant
    rather than two of each.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the Tiếp nhận stepper, reached state
Control: the colour each step turns once it has been reached
Reason: Reaching a step means pressing it, which checks a patient in, starts or
  finishes a visit on the reference — a write, forbidden by
  .claude/rules/00-reference-readonly.md. Every appointment reachable on staging
  sat at "not arrived", so only the **unreached** state could be measured.
Action taken: NONE — the unreached stepper was read on patient `HN8521` and
  nothing was pressed. Measured: a 32px white dot carrying the step number,
  `1px #DCE3EE` border, 13px/600; a 2px `#DCE3EE` rail in two halves with the
  outer edges hidden; label 12px/600 and time 12px, both `#1B2A41`. The label
  colour is set **inline** per step, which is what says the reached colour is
  the step's own rather than one shared tint.
BlueDental: ASSUMPTION — step 1 `#2671D8`, step 2 `#F59E0B`, step 3 `#12A960`,
  with the dot filled, a tick in place of the number, and the rail leading into
  the step taking its colour. All three are tones the reference does show
  elsewhere: `#2671D8` is its primary, `#F59E0B` is the `amber-500` its own Bảo
  hành button hovers to, and `#12A960` is the green of the Công đoạn +. The
  project owner asked for "3 màu khác nhau", which this follows. Re-measure if a
  reached stepper is ever observable.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — a tái khám row's code
Control: what the REX counter runs on
Reason: Only **one** re_examination row was observable on staging (patient
  `69d315447b2db7404471a619`), carrying `REX001`. Raising a second one to see
  whether the counter is per patient, per service line or per clinic would mean
  saving the follow-up form — a write, forbidden by
  .claude/rules/00-reference-readonly.md.
Action taken: NONE — the existing row was read and nothing was submitted.
  Measured: the code is `REX` + **three** digits, zero-padded.
BlueDental: ASSUMPTION — the counter runs **per patient**, mirroring the DT code
  of a treatment slip, and formats `REX{n:D3}` so the first is `REX001` like the
  reference's. Re-measure if a patient with two follow-ups is ever observable;
  only `NextCodeAsync` in `PatientReExaminationAppService` changes if it turns
  out to be per line or per clinic.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the Tái khám form
Control: whether a follow-up can be saved with no tooth ticked
Reason: The form opens with **none** ticked (observed), so finding out what an
  empty submit does would mean pressing Lưu on production — a write.
Action taken: NONE — the form was opened, read and closed.
BlueDental: ASSUMPTION — refused, `BlueDental:Treatment:EmptyToothSelection`.
  An empty selection is **not** read as "all of the source stage's teeth":
  the reference keeps `content` (the source's teeth) apart from
  `selectedContent` (what was ticked) and prints only the second on the row, so
  treating empty as "all" would put teeth on a row the user never chose.
  Covered by `PatientReExaminationTests`.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the treatment table past ~1000 rows
Control: how the reference pages a timeline that mixes stage and re_examination rows
Reason: The reference calls `/v1/patient-timeline?page=&take=`, so it pages
  **server-side** over an already-merged timeline. Reproducing that here would
  mean a new endpoint that merges công đoạn and tái khám before paging; observing
  how it orders and splits a day across a page boundary would need a patient with
  hundreds of rows on staging, and none of the observable patients has one.
Action taken: NONE — only the request shape was read from existing traffic.
BlueDental: KNOWN LIMIT — the table fetches both collections in one request each
  (`maxResultCount: 1000`, ABP's ceiling) and pages/groups in the browser,
  because two collections merged into one ordering cannot be paged independently
  server-side. Under 1000 rows this is exact; past it rows are silently dropped,
  and the server's `(TreatmentServiceId, SequenceNumber)` ordering means the ones
  dropped are not the oldest but whole trailing service lines (R-273). The fix is
  a server-paged merged timeline endpoint mirroring the reference's.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — the printed sheet's status pill, "Chuyển đổi"
Control: the colour pair a `replaced` row's pill takes on the print sheet
Reason: The print dialog ("In lịch sử điều trị") could only be opened on a slip
  whose rows were `done` and `created`; no slip reachable on staging had a
  `replaced` row **and** an openable Công đoạn cell — a converted line renders
  its `+` disabled, so its print dialog cannot be reached from that row.
  Producing one would mean converting a service on production.
Action taken: NONE — the two observable pairs were measured on the sheet
  (`done` = `#DDF6E8` on `#10A861`, `created` = `#D9EEFF` on `#2671D8`) and the
  table's three were measured separately.
BlueDental: ASSUMPTION — the sheet's `replaced` pill reuses the table's teal
  pair (`#E6F8FB` on `#1A606B`). This is a guess: the reference's sheet does
  **not** reuse the table's colours for the two statuses that *were* observable,
  so the teal is likely to be a slightly different tint too. `.pd-print-chip--replaced`
  is the single place to correct. The `cancelled` pair is unobserved in both
  places and falls back to the app's red.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — where a row's status lives
Control: whether `replaced` / `cancelled` are stored per công đoạn or per line
Reason: `GET /api/v1/patient-timeline` shows `status` on the **row** (values
  `created`, `done`, `replaced` observed), but whether the reference writes that
  onto each công đoạn or derives it from the line cannot be told from a read:
  every row of the one converted line carried `replaced`, which both models
  produce.
Action taken: NONE — the timeline response already in the network log was read;
  no request was issued.
BlueDental: MODELLED — `replaced` and `cancelled` stay on `TreatmentService`
  (the line) and are applied to every row of it; `done` / `active` come from the
  row's own công đoạn. `stageRowStatus()` is the single place this is decided,
  and it reproduces every observed row. If a line is ever seen with some rows
  `replaced` and others not, the flag has to move onto `TreatmentStage`.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — "Danh sách công đoạn", the PUT payload
Control: the exact request body of PUT /v1/patient-stages/{id}/stage-service-items
Reason: The endpoint was read from the reference's bundle, which gives the verb
  and the path but not the shape of the body. Seeing the body would mean ticking
  a box on production, which writes — the reference's own success toast proves
  it.
Action taken: NONE — the bundle was read as a static asset and no box was ticked.
BlueDental: ASSUMPTION — the body is
  { items: [{ catalogServiceStageId, isCompleted }] }, the **whole** list rather
  than the one step that moved. The endpoint's plural name and the response
  (which returns every item) both point that way, and it is what lets one call
  both tick and untick. UpdateStageServiceItemsDto is the single place to
  correct.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — "Danh sách công đoạn", ticking an unchosen step
Control: whether the history row can tick a step the công đoạn did not take
Reason: Every công đoạn observable on staging listed only steps it already
  carried, so the two models — "the row shows every step the service declares"
  and "the row shows only the ones chosen on the form" — cannot be told apart by
  reading. Choosing a step on production would write.
Action taken: NONE.
BlueDental: MODELLED — chosen on the form, ticked off later. UpdateServiceItems
  refuses a step the công đoạn does not carry (BlueDental:Treatment:0025) rather
  than quietly adding it, so a wrong guess fails loudly instead of writing junk.
  If the reference turns out to list every step on the row, that guard is the one
  thing to relax.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — "Danh sách công đoạn", the money side
Control: earningId, earningAmount, isCreatedEarning, valueType, isMarketingSalary,
  and the line's progress
Reason: Not unobservable — deliberately out of scope. treatment-lines shows each
  step carrying a commission (earningByStage, and a step declared as either a
  fixed value or a percentage), and the tick mutation invalidates the payment
  queries, so ticking a step moves the doctor's pay. That reaches payroll, which
  this pass does not touch. The project owner was told before the work started.
Action taken: The observed fields are recorded here; nothing was built for them.
BlueDental: NOT IMPLEMENTED — CatalogServiceStage.Value is stored and carried to
  the front end as ServiceStepDto.Value, unused. A step's tick has no effect on
  money yet, and progress is not reported on the line.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} (Hồ sơ) — "Tạo tái khám", the form behind a row's Tái Khám
Control: the single "Danh sách công đoạn" checkbox on that form
Reason: The entry is synthesised in the browser, not fetched — the row mapper
  builds it from the finished công đoạn's Nội dung điều trị
  (`stageChecklist: a ? [{ id: `${e.id}-re-examination-stage`, label: a,
  checked: !1 }] : []`, chunk 0568b3ed70779de1.js, read 2026-09-07). Unlike the
  listing, where the box is `disabled`, the form's box is live and its handler
  goes through the form's generic `updateItem`. Whether the tick reaches the
  server would only show on Lưu, which writes a tái khám on the reference — so
  it was not pressed. Nothing in `POST /v1/patient-stages/.../re-examination`'s
  observed shape carries a checklist, and the id it would send
  (`<stageId>-re-examination-stage`) is not a real `stageServiceId`, so the
  likeliest answer is that the tick is decorative.
Action taken: NONE — no save was attempted on the reference.
BlueDental: the box is tickable and its state is local to the form; `save()` in
  `useFollowUpForm` does not send it. If the reference turns out to persist it,
  the field has to be modelled first — `PatientReExamination` has no checklist.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /taxonomy/service (Danh mục → Dịch vụ, tab "Cài đặt") and every screen
  that reads a service's `isImageRequired`
Control: the checkbox "Yêu cầu hình ảnh khi điều trị"
Reason: The flag itself is observed — it is in the reference's own service
  dialog and it rides on the service payload (`service.isImageRequired`, see
  business-features.md §3). What it *does* was never observed. The first build
  guessed: it made a công đoạn refuse `Hoàn thành` until a picture was attached,
  and said so as a stated assumption (commit e835c45). The project owner then
  checked the reference on 2026-09-07 and reported the opposite — Hoàn thành
  ticks with no image at all — so that guess was wrong and the block is gone
  (R-287). Proving what the flag *does* gate would mean ticking Hoàn thành on a
  production công đoạn of a service that carries it, which is a write.
Action taken: NONE — no completion was attempted on the reference. The negative
  half of the answer came from the project owner's own reading of their screen,
  not from a write of ours.
BlueDental: the flag is carried onto the công đoạn (`TreatmentStage
  .IsImageRequired`) and shown as a hint only — a "Cần ảnh" tag on the stage
  panel and a warning alert on the advise form. Nothing blocks. Do not re-add a
  block without an observation; if the reference turns out to warn rather than
  refuse, the hint is already the right shape.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/:id?tab=consulting → nút "Danh mục" → dialog "Thư viện ảnh
  lâm sàng" (staging + production)
Control: dialog khi CÓ dữ liệu tư vấn; nút "Cuộn" / "Space + kéo" và bảng vẽ
  ở chế độ "Toàn màn hình"
Reason: Tài khoản staging bị 403 ở `GET /api/v1/taxonomy/?group=consulting_data`
  nên chỉ quan sát được trạng thái rỗng ("0 nhóm chủ đề", "Chưa có dữ liệu tư
  vấn"). Toàn bộ giao diện khi có chủ đề/nội dung (pill chủ đề đang chọn, chip
  màu theo thứ tự, tờ nội dung zoom 125%, toolbar) được dựng từ mã nguồn bundle
  (`0568b3ed70779de1.js` staging / `1e310f97e86db7ec.js` production), chưa
  thấy bằng mắt. Chế độ toàn màn hình dùng `react-zoom-pan-pinch` với hai chế độ
  "Cuộn" / "Space + kéo"; BlueDental chưa làm chế độ kéo, chỉ có cuộn.
Action taken: NONE — không bấm gì trên production; staging chỉ mở/đóng dialog
  rỗng.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/:id?tab=consulting (staging + production)
Control: "Cập nhật phiếu dịch vụ" (click dòng Phiếu tư vấn) và "Cập nhật Chẩn
  Đoán" (click dòng Phiếu chẩn đoán)
Reason: Chỉ quan sát được form mở ra với dữ liệu phiếu; không lưu trên
  production. Phía BlueDental hiện `PUT patient-advises/{id}` bỏ qua Note /
  nhân sự / răng / dịch vụ, và `PUT patient-diagnoses/{id}` không đổi được
  DiagnosisId (select "Chẩn đoán" trên form cập nhật bị khoá vì thế). Staging
  ở chế độ cập nhật hiện thêm một ô "Chẩn đoán 2" trống, production chỉ có
  nút "+". BlueDental theo production.
Action taken: NONE — không bấm lưu trên production; staging chỉ mở/đóng form.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/:id?tab=consulting → "Thư viện ảnh lâm sàng" → bút vẽ
Control: nút X đỏ "Tắt chế độ vẽ" (hiện khi đóng popover mà vẫn đang vẽ)
Reason: Từ bundle bản gốc chỉ thấy nút gọi cùng handler với "Tắt chế độ vẽ"
  trong popover; chưa quan sát được bản gốc có xoá nét đã vẽ khi tắt hay
  giữ lại. BlueDental xoá nét (như viewer Hình ảnh). Điều kiện hiện nút theo
  bundle là `đang vẽ && popover đóng`, không phụ thuộc đã có nét hay chưa.
Action taken: NONE — không vẽ trên production.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}?tab=labo → Xem chi tiết ("Thông tin chung") and its print
      sheet "PHIẾU ĐẶT HÀNG LABO" (staging, 2026-09-08)
Control: modal row "Loại phục hình"; sheet rows "Lựa chọn dịch vụ" and
      "Loại phục hình"
Reason: On the one order observed, "Loại phục hình" in the modal and both
  "Lựa chọn dịch vụ" and "Loại phục hình" on the sheet showed the same text
  ("test"), so whether the two are one field or two (labo service vs. a
  separate restoration type) could not be told apart. No order with distinct
  values was available and none was created on the reference.
Action taken: NONE
BlueDental: both render `laboServiceName` (the material's taxonomy group);
  revisit if a reference order ever shows two different values.
---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /labo/mau-labo → Xem ("Thông tin chung"), Trạng thái select
      (staging, 2026-09-24)
Control: saving `lateDelivery` (Giao trễ) or `replaced` (Đã thay thế)
Reason: No staging order carried either code, so the badge tone the table
  gives them was never measured; the Lưu round-trip with a status change was
  not issued on staging either (a real order would have changed). BlueDental
  maps them to the neutral and the green tones respectively.
Action taken: NONE (observed the select's options only)
---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /labo/mau-labo → Xem ("Thông tin chung"), Tải ảnh
Control: which collection the saved pictures land in
Reason: the reference reads `imageLabos` into the modal and `images` into the
  table's "File phòng khám gửi về" lightbox; every staging order has both
  empty, so whether a picture saved from the modal reaches the folder column
  could not be seen. BlueDental keeps one collection (`images`, PatientImage
  rows with `LaboOrderId`) that feeds both.
Action taken: NONE
---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chẩn đoán & Tư vấn → "Chọn ảnh hiển thị"
Control: kéo một thẻ sang **ngày khác**
Reason: `onDragEnd` của bản gốc thoát ngay khi
  `source.droppableId !== destination.droppableId`, nên thao tác đó không làm
  gì. Không rõ đây là chủ ý hay là thiếu sót — mỗi ngày là một `Droppable`
  riêng nên giao diện vẫn *cho* kéo qua.
Action taken: NONE — không kéo thả trên bản gốc (một lần thả là một `PUT`).
BlueDental: giống vậy — mỗi ngày một `DndContext` riêng, nên một thẻ chỉ có thể
  thả giữa các thẻ cùng ngày với nó; giao diện không mời gọi thao tác vô nghĩa.
  Xem `ConsultingImageDay` (dialog) và `PatientImageSortableRow` (tab Hình ảnh).

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chẩn đoán & Tư vấn → tab báo giá ("BG 1")
Control: bản báo giá vừa tạo có được **lưu** lại không
Reason: Chủ dự án đã chỉ rõ luồng: `Tạo báo giá` hỏi xác nhận, rồi mở một tab
  "BG n" bên cạnh "Phiếu tư vấn" chứa các dòng vừa tick. Phần chưa biết là bản
  báo giá đó có nằm lại trên server hay không — tải lại trang thì tab còn không,
  có số phiếu/trạng thái riêng không. Muốn biết phải bấm tạo trên bản gốc rồi
  tải lại, tức là một lần ghi.
Action taken: NONE — không bấm tạo trên bản gốc; luồng ở trên do chủ dự án cung
  cấp ảnh chụp.
BlueDental (cập nhật 2026-09-09): **đã lưu** — aggregate `PatientQuote`
  (`bd_patient_quotes`), endpoint `api/v1/app/patient-quotes`. Tab báo giá sống
  qua reload. Shape là **của BlueDental**, không phải đo từ bản gốc: chỉ lưu tập
  dòng tư vấn, thứ tự và tick — **không** lưu giá, tiền tính lại từ chính các
  dòng mỗi lần đọc. Số "BG n" do server đánh, đếm kể cả bản đã xoá mềm, nên xoá
  "BG 1" không làm bản sau lấy lại số 1.
  Vẫn chưa biết: bản gốc có số phiếu riêng cho báo giá không, có trạng thái
  không, có lưu giá tại thời điểm báo giá (giá "đóng băng") không. Nếu đo lại
  thấy bản gốc đóng băng giá thì đây là **khác biệt về hành vi**, không chỉ là
  thiếu trường — sửa thì thêm cột giá vào `PatientQuoteLine`.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chẩn đoán & Tư vấn → bảng "Phiếu tư vấn"
Control: kéo grip sắp xếp khi bảng đang ở trang 2 trở đi
Reason: Bản gốc phân trang bảng này 20 dòng/trang. Không rõ thứ tự nó lưu là
  **toàn bộ** danh sách hay chỉ trong trang đang xem, và kéo một dòng ở trang 2
  lên trang 1 có được không — muốn biết phải thả thật, mỗi lần thả là một lần ghi.
Action taken: NONE — không kéo thả trên bản gốc.
BlueDental: `PUT patient-advises/reorder` nhận vị trí **theo toàn bộ danh sách**
  của bệnh nhân (client cộng `skipCount` của trang vào), và server đánh số lại
  1..N quanh dòng được chuyển. Kéo qua trang thì giao diện không mời — mỗi trang
  chỉ kéo trong phạm vi các dòng đang hiện.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chẩn đoán & Tư vấn → tab báo giá ("BG n") → "Voucher áp dụng"
Control: voucher đã chọn có riêng cho từng bản báo giá không
Reason: Hai ảnh chụp chủ dự án cung cấp (BG 1 và BG 2 sau khi sao chép) đều ở
  trạng thái `Chọn voucher` chưa chọn gì, nên không thấy được: chọn voucher ở
  `BG 1` rồi sang `BG 2` thì bản gốc còn giữ hay bỏ. Muốn biết phải chọn thật
  trên bản gốc.
Action taken: NONE — chỉ đọc ảnh chụp.
BlueDental: **số tiền** thì đúng theo tab (`usePlanVoucher` tính lại `gross`
  theo bộ dòng và tick của tab đang mở), nhưng **id voucher đã chọn dùng chung**
  giữa các tab. Nếu đo lại thấy bản gốc tách riêng thì thêm `voucherIds` vào
  `AdviseQuote` trong `useAdviseQuotes` — chỗ nối gọn trong đúng hook đó.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Header menu / mọi màn hình khi đăng nhập bằng tài khoản **không** phải admin
Control: mục menu và nút hành động mà vai trò không có quyền
Reason: Chỉ có tài khoản admin trên bản gốc, nên không quan sát được bản gốc
  **ẩn** hay **vô hiệu hoá** mục menu / nút khi vai trò thiếu quyền, và màn hình
  mở bằng địa chỉ gõ tay hiện gì (403, chuyển hướng, hay trang trống). Muốn biết
  phải sửa quyền của một vai trò trên bản gốc — là ghi dữ liệu.
Action taken: NONE — không đổi quyền trên bản gốc.
BlueDental: theo quyết định chủ dự án 2026-09-22 — **ẩn** mục menu / nhóm không
  có quyền (`useVisibleNav`), địa chỉ gõ tay hiện Result 403 "Không có quyền
  truy cập" (`PermissionRoute`), Tổng quan mở cho mọi tài khoản. Nút hành động
  trên từng trang chưa gating (Phase 2 — `docs/testing/features/role-permissions.md`).

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Kế hoạch điều trị → modal "In bệnh án"
Control: nút `In bệnh án` ở chân modal
Reason: Là lệnh in thật trên hệ thống đang chạy. Không quan sát được nó gọi API
  (ghi nhận lượt in / sinh PDF phía server) hay chỉ `window.print()` phía client.
Action taken: NONE — không bấm trên bản gốc.
BlueDental: in phía client — cùng cách hai bản in đã có (`DiagnosisPrintDialog`,
  `TreatmentHistoryPrintDialog`): một bản sao của tờ được portal ra `document.body`
  dưới `.pd-print-sheet`, `body.pd-printing` giấu phần còn lại, rồi `window.print()`.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Kế hoạch điều trị → modal "In bệnh án" → tờ xem trước
Control: danh tính bệnh nhân trên tám biểu mẫu còn lại
Reason: Không phải điều chưa quan sát được — đã đọc `contentHtml` của cả chín
  file (`GET /patient-medical-record/clinic-files`, chỉ đọc) và thấy rõ tám file
  khai `data-medical-record-field="…patient.…"`: ngoài tờ bìa còn có tên, ngày
  sinh, tuổi, giới tính, nghề nghiệp, quốc gia, địa chỉ, số thẻ BHYT, điện thoại
  (`Bệnh án ngoại trú`), và các cụm tương tự ở `Bệnh án chỉnh nha`,
  `Phiếu tư vấn…`, `Giấy đồng ý…`, `Phiếu phẫu thuật…`, `Phiếu theo dõi…`,
  `Phiếu chăm sóc`. Chỉ `Phiếu Tư Vấn Tổng Quát` là không có ô nào.
Action taken: Ghi nhận, chưa dựng.
BlueDental: mới điền cho **tờ bìa** (mã, họ tên, ngày sinh, tuổi, giới tính,
  địa chỉ). `Bệnh án ngoại trú` vẫn in chỗ giữ chỗ `(dữ liệu bệnh nhân)` và các
  dòng chấm. Lý do hoãn: tờ đó là `features/taxonomy/MedicalRecordSheet` — dùng
  chung với trình soạn mẫu ở Danh mục, nơi **không có** bệnh nhân nên chỗ giữ chỗ
  là đúng; sửa nó rơi vào mục 17 CLAUDE.md (phải chạy lại 38 spec Danh mục trên
  bản build production). Việc riêng, không gộp vào đợt tooltip/modal in.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Bệnh án → đầu khung xem trước
Control: ô chọn "Bác sĩ"
Reason: Là một select có tìm kiếm, liệt kê nhân viên. Không quan sát được chọn
  một người thì tờ đổi gì — muốn biết phải chọn thật trên hồ sơ đang chạy, mà
  select này rất có thể ghi (bản gốc điền tên bác sĩ vào các ô ký của phiếu
  đồng ý khi in từ Kế hoạch điều trị: `surgery-consent.text.1`/`.16` và
  `consultation.text.3`/`.52`/`.53`/`.57` đều lấy `consultationDoctorName`).
Action taken: NONE — không chọn.
BlueDental: dựng đúng ô chọn cho khớp giao diện, chưa nối vào ô nào của tờ.
  Khi đo được thì chỗ nối gọn trong `useSheetFieldValues` — thêm bốn/hai id đó
  vào bộ giá trị tự động.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Bệnh án → thẻ phiếu trong mục lục
Control: ô tick "Phiếu … có tem", và nút "Đồng bộ phiếu" ở thanh dưới
Reason: Đọc bundle thấy nút "Đồng bộ phiếu" chỉ có `disabled: !checked.size` và
  **không có handler nào** — tức bản gốc cũng chưa nối. Tick có được lưu lên
  server hay chỉ sống trong phiên thì không quan sát được: muốn biết phải tick
  thật rồi tải lại trang, mà tick có thể ghi.
Action taken: NONE — không tick trên bản gốc.
BlueDental: tick giữ trong state của tab (không lưu), và nút "Đồng bộ phiếu"
  luôn disabled — cùng lý do bản gốc để vậy.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Bệnh án → "Toàn bộ"
Control: bản gốc xếp các phiếu thế nào khi xem tất cả
Reason: Chỉ mới thấy nút và biết nó đổi "In biểu mẫu" thành popover chọn phiếu.
  Chưa đối chiếu ảnh chụp chế độ này (khoảng cách giữa phiếu, có tiêu đề xen
  giữa hay không, có cho sửa không).
Action taken: Ghi nhận, chưa đo.
BlueDental: xếp dọc mỗi phiếu một tài liệu, **chỉ đọc** (bỏ `contenteditable`),
  cách nhau bằng khoảng của khung giấy.

---

## SỰ CỐ GHI LÊN BẢN GỐC — 2026-09-09 13:44

Vi phạm `.claude/rules/00-reference-readonly.md`.

Đã tạo **một** phiếu bệnh án trên staging:

- Hồ sơ: `6a93fcc4ffbf57994e7b54e4` (HN8521), chi nhánh CHI NHANH A
- Biểu mẫu: `file-3` — "Bệnh án chỉnh nha", hiện ra là **Bản 02**
- `POST /api/v1/patient-medical-record/files/6a93fcc4ffbf57994e7b54e4` → **201**
- Mục lục bản gốc đổi từ "9 biểu mẫu" thành "10 biểu mẫu"

Nguyên nhân: đang đo màu của thẻ đang chọn, dùng
`row.querySelector('.space-y-2 > div > button')` để bấm mở thẻ. Selector đó
không trúng thẻ mà trúng **hàng tiêu đề biểu mẫu**, nơi nút đầu tiên là
**"Thêm"** — nên cú bấm tạo phiếu.

Không tự xoá: xoá là một lệnh ghi thứ hai, rule cấm đúng điều đó. Chờ chủ dự án
quyết định.

Quy tắc rút ra, áp dụng từ nay khi mở bản gốc:

- Chỉ bấm qua `ref` lấy từ accessibility snapshot, hoặc qua `aria-label` đã đọc
  và đối chiếu trước. **Không bấm qua selector theo vị trí/cấu trúc**
  (`:nth-child`, `> div > button`, `.first()`), vì cấu trúc không nói cho ta
  biết cái nút đó làm gì.
- Muốn đo trạng thái "đang chọn" của một danh sách: chụp ảnh, hoặc đọc
  `getComputedStyle` của trạng thái **đang có sẵn**. Không tự tạo trạng thái đó
  bằng cách bấm.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Bệnh án → ô ngày ("Ngày thực hiện" / "Ngày tư vấn")
Control: nửa còn lại của việc chọn ngày
Reason: Đọc bundle thấy ngày không chỉ được in vào tờ — nó còn là tham số truy
  vấn. Bảng cấu hình khai `diagnosisFieldKeyGroups`, `generatedRowAttribute` và
  `generatedFieldPrefix` cho từng mẫu, và component gọi `patientDiagnoses` theo
  `fromDate`; riêng `file-4` và `file-7` gọi thêm
  `patient-timeline?type=stage&startTime=…`. Tức là ngày **sinh ra các dòng
  chẩn đoán / công đoạn** trên tờ. Muốn quan sát đủ hình dạng dữ liệu đó phải
  chọn ngày thật trên hồ sơ đang chạy, mà chọn ngày rất có thể ghi.
Action taken: NONE — không chọn ngày trên bản gốc.
BlueDental: ô ngày dựng đúng năm mẫu, đúng nhãn, in vào `dateFieldKeys` và lưu
  cùng phiếu. Từ 2026-10-14 (R-942) ngày còn lọc chẩn đoán in vào ô "Chẩn đoán"
  (từ ngày đó trở đi; không có thì lấy tất cả) — `useSheetDiagnoses`. Phần sinh
  dòng từ công đoạn **chưa dựng**; chỗ nối là
  `useSheetFieldValues` cộng một bước mọc dòng như `applyStoredRows` đang làm.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chi tiết kế hoạch điều trị → ô "Tạm ứng" (đầu trang và cột trong bảng)
Control: trường nào của `payment` được in ra
Reason: Trên phiếu quan sát được (DT33, một dòng `created` đã thu đủ), payload
  `GET /patient-treatments/{id}` trả `paidUncompleted: 1000000` **và**
  `prepaid: 1000000` — hai trường bằng nhau, nên con số hiển thị không phân biệt
  được chúng. Muốn phân biệt phải có một phiếu đã hoàn tất một phần rồi mới thu,
  mà dựng ra tình huống đó trên bản gốc là ghi dữ liệu.
Action taken: NONE — không tạo phiếu, không thu tiền trên bản gốc.
BlueDental: đọc `paidUncompleted` ("Đã thu của phần chưa hoàn tất"), vì đó là
  nghĩa của chữ "tạm ứng" và vì `prepaid` trong rollup của ta là tiền giữ hộ
  khách ở mức bệnh nhân, không thuộc về một phiếu. Nếu sau này quan sát được
  phiếu có hai số khác nhau, đổi ở `PlanDetailHead.STATS` và `advanceOn`.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chi tiết kế hoạch điều trị → menu trạng thái của dòng dịch vụ
Control: khi nào mục "Hoàn thành" xuất hiện
Reason: Trên dòng trạng thái `created` của bản gốc, menu chỉ có **hai** mục —
  "Chuyển đổi" và "Hủy dịch vụ". Bản của ta luôn hiện đủ ba. Chỉ quan sát được
  đúng một trạng thái; muốn biết luật đầy đủ phải có dòng `in_progress` /
  `warranty` … trên bản gốc, hoặc phải tự chuyển trạng thái một dòng — tức là
  ghi.
Action taken: NONE — không đổi trạng thái dòng nào trên bản gốc.
BlueDental: giữ nguyên ba mục cho tới khi quan sát được thêm một trạng thái nữa.
  Chỗ sửa là `menuItems()` trong `ServiceStatusPill.tsx`.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chi tiết kế hoạch điều trị → dialog "Chuyển đổi dịch vụ"
Control: điều gì xảy ra với **công đoạn** của dòng bị đóng, và dòng "Giảm giá"
  của khối "THÔNG TIN THANH TOÁN"
Reason: Payload `treatment-services` của bản gốc cho thấy mọi `patientStages`
  của dòng đã chuyển đổi cũng mang `status: "replaced"` — nhưng
  `TreatmentStageStatus` của ta chỉ có `Pending/InProgress/Completed`, không có
  trạng thái tương ứng, và không quan sát được bản gốc làm gì với công đoạn
  **đang dở**. Với dòng "Giảm giá": lúc mở dialog chưa chọn dịch vụ thì mọi số
  đều bằng 0, nên không phân biệt được nó là hằng 0 hay là `giá gộp − số tiền
  nhập ở ô "Thanh toán"`. Cả hai chỉ chốt được bằng cách bấm **Lưu** trên bản
  gốc — đúng thứ rule cấm.
Action taken: NONE — chỉ mở dialog để đo giao diện, không bấm Lưu.
BlueDental: công đoạn của dòng bị đóng **giữ nguyên trạng thái**; "Giảm giá"
  hiển thị `giá gộp − số tiền tính`, khớp với cách BE ghi phần chênh thành giảm
  giá tiền trên dòng mới. Xem `convertMoney.ts` và `TreatmentPlan.ConvertService`.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Hồ sơ bệnh nhân → tab "Hóa đơn" (`?tab=invoice`)
Control: toàn bộ nội dung tab
Reason: Tab này **chỉ có trên bản production**; staging không có nó. Và trên
  production nó cũng chưa được dựng: bộ chuyển tab của bản gốc là một chuỗi
  ternary qua `profile · consulting · treatment-plan · appointment · image ·
  labo · prescription · care · debt-history`, `invoice` không khớp cái nào nên
  rơi vào nhánh mặc định — một khung viền đứt in "Nội dung đang được hoàn
  thiện.". Không bảng, không toolbar, không gọi API nào để mà đọc hợp đồng.
Action taken: NONE — chỉ mở trang và đọc, không bấm gì trên production.
BlueDental: giữ **bảng hóa đơn của riêng ta** (Mã hóa đơn · Ngày tạo · Tổng tiền
  · Đã thanh toán · Còn lại · Trạng thái · Thu tiền) theo quyết định của chủ dự
  án ngày 2026-09-22. Đây là phần **mở rộng**, không phải bản clone; khi nào bản
  gốc dựng thật thì phải đo lại từ đầu.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: Hồ sơ bệnh nhân → tab "Lịch sử dư nợ" (`?tab=debt-history`)
Control: bốn trong sáu loại giao dịch
Reason: Bệnh nhân quan sát được trên staging chỉ có hai dòng, cả hai đều là
  `refund`. Bốn loại còn lại (`topup`, `use`, `withdraw`, `replace`, `cancel`)
  đọc được **tên** từ gói JavaScript đã publish nhưng **không thấy dữ liệu
  thật**: muốn thấy phải nạp tiền / tiêu tiền / huỷ dịch vụ trên bản gốc, tức là
  ghi. Riêng `withdraw` ("Rút dư nợ") thì BlueDental không có thao tác nào tương
  ứng — không rõ bản gốc rút bằng màn nào.
Action taken: NONE — không tạo giao dịch nào trên bản gốc.
BlueDental: suy ra từ dữ liệu đã có (xem bảng trong
  docs/clone/pages/patient-detail.md, Tab 10). `withdraw` **không bao giờ được
  phát ra**; enum vẫn khai để khi nào có thao tác rút thì chỉ cần thêm ở server.
  Con số quan sát được khớp đúng một trường hợp: hai phiếu hoàn của bệnh nhân
  ST8490 bằng đúng `totalRefund` 400.000 của hồ sơ.


UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId} — "Chi tiết phiếu"
Control: tab `TIẾP TỤC BẢO HÀNH`
Reason: The reference has a **third** tab BlueDental does not build yet.
  Measured 2026-09-22 from its published chunk (a GET on a static asset; nothing
  was clicked or typed on the reference):

    e5 = useMemo(() => {
      const e = [];
      Y && e.push({ value: "add",              label: "THÊM CÔNG ĐOẠN",     count: ex.length });
      Q && e.push({ value: "continue",         label: "TIẾP TỤC CÔNG ĐOẠN", count: eb.length });
      J && e.push({ value: "continueWarranty", label: "TIẾP TỤC BẢO HÀNH",  count: eq.length });
      return e;
    }, [ex.length, Q, J, Y, eb.length, eq.length]);

  Each tab is gated by an **ability** (Y / Q / J), not by whether its list has
  rows; losing the current tab falls back add → continue → continueWarranty.
  What fills `eq` — which lines count as "continue the warranty" — could not be
  read off the bundle, and finding out by hand would have meant saving on the
  reference.
Action taken: NONE

RESOLVED 2026-09-24 — the owner asked for the warranty flow to be worked on
  staging record HN8510, which showed what fills `eq`: open warranty công đoạn
  (`status === created`, not `disabled`, `isGuarantee`). BlueDental builds all
  three tabs now; see docs/clone/pages/patient-detail.md, "Survey 2026-09-24".
  The note below is the state before that.

BlueDental: two tabs only (`add`, `continue`). What IS known and already cloned:
  the per-tab save label (`Lưu công đoạn` / `Tiếp tục công đoạn` /
  `Tiếp tục bảo hành`, R-457), the guarded close shared by ✕ and Hủy (R-456),
  and the checklist → Nội dung điều trị sync (R-464). Also recorded, not copied:
  the reference's own dirty check spans only `[...ex, ...eb]` and ignores the
  warranty list.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId} → Chuyển đổi dịch vụ (staging.nfcdental.com, 2026-09-24)
Control: khối "Dịch vụ đang có phiếu Labo…" + nút "Hủy phiếu Labo"; chốt
  "Dịch vụ có đơn labo chưa hoàn tất, không thể huỷ." trên POST …/cancel
Reason: khảo sát ghi trên staging chỉ đi qua phiếu `created` (bị chặn) và
  `canceled` (được qua). Chưa rõ (1) `delivered` / `replaced` có tính là "đã
  hoàn tất" để qua chốt không; (2) lưu Chuyển đổi thành công có đụng
  `statusClinic` của phiếu đã xong không; (3) CSS của khối và nút (chỉ có
  accessibility snapshot, không đo computed style).
Action taken: NONE thêm trên staging (đã huỷ 1 phiếu test của bệnh nhân DEV
  TEST để quan sát PUT …/update-status). Local: chốt coi Received, Completed,
  Rejected, Replaced là đã xong; khối dùng `tp-btn tp-btn--danger`, chữ
  14px/22px, gap 12px — chờ đo lại.

---

UNKNOWN_REFERENCE_BEHAVIOR

Page: /taxonomy (mọi tab) → nút "Nhập" và dialog "Nhập … từ Excel" (2026-09-24)
Control: nút "Nhập" cạnh "Xuất" trên đầu bảng mục; dialog 3 bước Chọn file →
  Kiểm tra → Nhập; file mẫu; file lỗi.
Reason: **không có trên bản gốc** (app.nfcdental.com không có chức năng nhập
  danh mục từ Excel). Đây là yêu cầu riêng của BA cho BlueDental để nạp dữ liệu
  vào hệ thống mới, không phải clone — không có gì để quan sát hay so ảnh.
  Bố cục dialog dùng lại khung dialog Danh mục (`app-dialog`), nút đặt cạnh
  "Xuất" theo cùng kích cỡ; Steps/Upload.Dragger/Result là AntD mặc định.
Action taken: NONE trên bản gốc. Local: dựng theo quyết định của chủ dự án
  (xem `docs/testing/features/taxonomy.md` § Nhập từ Excel). Bệnh án mẫu để sau
  theo yêu cầu; Thẻ hồ sơ và Phương thức thanh toán không cần.

Page: /patient/{id} — "Chi tiết phiếu" → Bảo hành → "Tạo bảo hành"
Control: the teeth offered on a line split into several chains
Reason: The reference offers the **line's** teeth (`treatmentService.content`)
  with the source công đoạn's preselected. The project owner's rule (2026-09-24)
  is the **root** công đoạn's teeth. On the fixture the root covered the whole
  line, so both read the same; on a line whose teeth were started in separate
  chains (21 in one, 13 in another) they would differ, and finding out would
  mean writing another warranty on staging.
Action taken: NONE — BlueDental follows the owner's rule
  (`warrantyCandidates` / `StageTeethPolicy.EnsureWarranty`), falling back to the
  line's teeth for a warranty written before roots were recorded.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} — "Chi tiết phiếu"
Control: the service line's own status once a warranty is raised on a finished line
Reason: The dialog asks for lines in `created / inProgress / guarantee`, so the
  reference has a `guarantee` line status, but on the fixture the line stayed
  `in-progress` throughout and nothing observed moved it to `guarantee`.
Action taken: NONE — BlueDental re-opens a finished line to InProgress while a
  warranty công đoạn of it is open, and closes it again when that is finished.

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} — "Chi tiết phiếu" (server side)
Control: what `POST patient-stages` / `…/continue` refuse
Reason: The reference checks the teeth, the open warranty and the warranty
  period in the browser; whether its server refuses the same when called
  directly was not tested (it would take deliberate bad writes on staging).
Action taken: NONE — BlueDental's server enforces them (Treatment:0030–0036).

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — dialog "Chọn Dịch Vụ", bảng dịch vụ
Control: cột Đơn giá / Số lượng của một dòng đã tick
Reason: bundle 2026-09-24 cho thấy bản gốc lấy Số lượng = số răng của phiếu
        (`aM`: mã răng > 2 và ≠ 10, đếm không trùng; không có răng thì 1) cho
        mọi dòng, không có ô sửa số lượng, và Đơn giá không sửa được. Local vẫn
        cho sửa giá, số lượng mặc định 1. Chưa đổi vì là thay đổi nghiệp vụ,
        chờ chủ dự án quyết.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/<id>?tab=consulting — "Xoá phiếu chẩn đoán"
Control: xoá một phiếu đã có dịch vụ tư vấn bên dưới
Reason: bản gốc gọi `DELETE patient-diagnoses/{id}`; server của nó làm gì với
        các dòng tư vấn của phiếu (xoá theo, giữ, hay từ chối) không đọc được
        từ bundle và không được thử trên bản gốc. BlueDental xoá mềm phiếu, giữ
        nguyên các dòng tư vấn, và từ chối phiếu đã điều trị (0010).
Action taken: NONE


UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service — "Đồng bộ danh mục dịch vụ" → nút "Đồng bộ" (2026-09-25, staging)
Control: `POST /v1/clinic-integration/sync/{branchId}/service-catalog`
Reason: đây là lệnh ghi (gửi danh mục sang hệ thống đối tác "System"), nên
        không bấm. Không đọc được server của bản gốc gửi gì sang đối tác, lấy
        gì làm "đã đồng bộ", khi nào một dịch vụ là "Trùng mã" / "Cảnh báo" /
        "Bỏ qua", và `failed` được tính thế nào. BlueDental tự định nghĩa hợp
        đồng với đối tác (docs/clone/api.md § Clinic integration) và coi "đã
        đồng bộ" = đối tác đã nhận đúng payload hiện tại (dấu vân tay SHA-256).
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: (không có màn nào) — cấu hình kết nối đối tác `/v1/connections`
Control: tạo kết nối, sửa thông tin đăng nhập, "handshake", bật/tắt cờ đồng bộ
Reason: bundle staging 2026-09-25 có đủ hook (`useCreateClinicConnection`,
        `useClinicConnectionHandshake`, `useUpdateClinicConnectionSyncFlags`,
        `useUpdateClinicConnectionCredentials`) và các toast ("Đã lưu cấu hình
        kết nối", "Kết nối thành công", "Chưa kết nối được, vui lòng thử lại",
        "Đã cập nhật cấu hình đồng bộ") nhưng quét cả 105 chunk của mọi route
        (kể cả `/clinics`, trang chi tiết phòng khám của SuperAdmin) không có
        màn nào gọi chúng. Tài khoản `nhakhoa.duchanh@gmail.com` bị
        `/api/auth/login` trả 401 nên không vào được khu SuperAdmin để xem.
        Payload body của các lệnh này không đọc được.
Action taken: NONE — BlueDental có API tương ứng (`api/v1/app/connections`),
        chưa có giao diện; cấu hình qua API/Swagger với quyền
        `BlueDental.SystemAdmin.ClinicConnections`.

UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service — trạng thái kết nối
Control: giá trị `status` ngoài `"active"`, và phản hồi `flags` khi chi nhánh chưa có kết nối
Reason: chỉ quan sát được `{status:"active", invoiceSyncEnabled:true,
        serviceCatalogSyncEnabled:true}` trên chi nhánh CHI NHANH A. BlueDental
        dùng `none` / `pending` / `active` / `failed`.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service — mã dịch vụ tự sinh
Control: bảng chữ, độ dài, phạm vi duy nhất của mã
Reason: 7/8 mã quan sát là 5 ký tự chữ hoa/thường + số (`VLE8y`, `HxHQ4`,
        `C5c1h`, `fQGoB`, `LVxcj`, `MXGQe`, `zLv5w`); `SV0001` có vẻ nhập tay.
        BlueDental sinh 5 ký tự [A-Za-z0-9], duy nhất trong danh mục dịch vụ của
        chi nhánh (không phân biệt hoa thường, kể cả dòng đã xoá). Dịch vụ cũ
        không có mã giữ nguyên "Chưa có mã", như bản gốc.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /taxonomy/service — quyền của nút đồng bộ
Control: tài khoản không có quyền sửa dịch vụ có thấy nút không
Reason: bundle chỉ gate nút theo cờ đồng bộ. BlueDental ẩn nút khi tài khoản
        không có `catalogService.update` và server từ chối (403), để không có
        một nút lúc nào bấm cũng lỗi.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: đồng bộ hoá đơn `POST /v1/clinic-integration/sync/invoice`
Control: `useSyncInvoiceToSystem`, cờ `invoiceSyncEnabled`
Reason: hook có trong bundle nhưng không màn nào gọi (2026-09-25). BlueDental
        lưu cờ `invoiceSyncEnabled` nhưng chưa có đồng bộ hoá đơn.
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/{id}?tab=profile — bảng lịch sử điều trị, chip "Tất cả"
Control: dòng phiếu chẩn đoán có được gộp vào "Tất cả" (và vào tổng
         "Hiển thị n trên n điều trị") hay chỉ hiện dưới chip "Các chẩn đoán"
Reason: staging (2026-09-28, HN8509) chỉ được chụp với chip "Các chẩn đoán"
        đang chọn (1 dòng CD05); ảnh chip "Tất cả" của cùng bệnh nhân chưa có.
        BlueDental hiện dòng chẩn đoán dưới chip "Các chẩn đoán" mà thôi;
        các chip khác giữ danh sách điều trị như trước (R-589).
Action taken: NONE

UNKNOWN_REFERENCE_BEHAVIOR
Page: /patient/{id}?tab=profile — bảng lịch sử điều trị, dòng phiếu chẩn đoán
Control: icon tiền (Thao tác) vẽ mờ trên dòng chẩn đoán
Reason: ảnh staging 2026-09-28 cho thấy icon mờ nhưng chưa bấm để biết nó
        `disabled` thật hay vẫn mở "Tạo phiếu thanh toán" (phiếu chẩn đoán không
        có dòng dịch vụ để thu). BlueDental để nút `disabled`.
Action taken: NONE

## Voucher — lượt dùng khi mở kế hoạch điều trị (2026-09-28, BA mục 24)

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id} tab Chẩn đoán & Tư vấn → Thêm kế hoạch điều trị (staging.nfcdental.com)
Control: `POST /voucher/apply` (bản gốc gọi sau khi tạo kế hoạch)
Reason: (1) `perCustomerLimit` có được `apply` kiểm hay không — chưa thử vì cần
        tạo nhiều kế hoạch cho cùng một khách trên staging; (2) có đường hoàn
        lượt khi kế hoạch bị huỷ/xoá hay không — trang kế hoạch bản gốc không
        có nút huỷ/xoá cấp kế hoạch (nút "…" là tờ in), huỷ dòng dịch vụ duy
        nhất **không** hoàn lượt; (3) `apply` từ chối voucher hết lượt / hết
        hạn / khác chi nhánh với thông báo gì.
Action taken: BlueDental tự chọn — redeem trong cùng transaction với mở phiếu;
        `perCustomerLimit` đếm số phiếu của bệnh nhân đã mang voucher đó (kể cả
        phiếu đã huỷ, vì bản gốc không hoàn lượt) → `Promotions:0010`; các từ
        chối khác → `Promotions:0007`; không có hoàn lượt. Xem R-590.

## Chi tiết kế hoạch — voucher cấp phiếu trên cột dòng dịch vụ (2026-09-28, R-604)

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId} tab Chi tiết
Control: cột "Tổng giảm giá" / "Thành tiền" của dòng dịch vụ khi kế hoạch có `appliedCoupons`
Reason: chưa có ảnh/response bản gốc của một kế hoạch mang voucher mở ở tab Chi tiết —
        không biết bản gốc chia voucher xuống dòng, hay để dòng in giá trước voucher.
Action taken: NONE trên bản gốc. BlueDental in phần voucher/giảm giá phiếu đã chia
        (`effectiveAmount − chargedAmount`) vào "Tổng giảm giá" và trừ khỏi "Thành tiền",
        để các dòng cộng lại khớp danh sách và Doanh thu dự kiến (yêu cầu chủ dự án).
RESOLVED 2026-09-28 (staging, chỉ đọc): bản gốc **có** chia — dòng mang `khdtVoucher`
        (voucher KHDT) và `khdtDiscount` (giảm KHDT), cộng vào "Tổng giảm giá", Thành tiền
        đã trừ; tooltip in bốn dòng "Giảm dịch vụ / Voucher dịch vụ / Giảm KHDT / Voucher
        KHDT". Tooltip hai dòng của R-604 đã thay bằng bốn dòng ấy (R-605).

## Chi tiết kế hoạch — sửa đơn giá dòng dịch vụ (staging 2026-09-28)

UNKNOWN_REFERENCE_BEHAVIOR

Page: /patient/{id}/treatment-plan/{planId} tab Chi tiết
Control: bút "Chỉnh sửa" → ô Đơn giá → ✓ (`PATCH /v1/treatment-services/{id}` với `amount`)
Reason: không gõ/lưu trên staging. Chưa biết: (1) server có tính lại `khdtVoucher`
        (voucher % của kế hoạch) khi đơn giá giảm không — dòng quan sát giữ
        100.000 sau khi sửa, nhưng voucher áp trước lúc sửa; (2) kế hoạch nhiều
        dòng có chia lại `khdtDiscount`/`khdtVoucher` sau khi một dòng đổi giá
        không; (3) `discountValue` lưu theo đơn vị hay theo tổng khi số lượng > 1
        (dòng quan sát có số lượng 1: 90.000 = 90.000); (4) server có chặn
        `amount > originalPrice` hay chỉ client chặn.
Action taken: NONE. Đã đọc response GET và bộ dựng cột/handler ✓ trong JS công khai;
        xem `pages/treatment-plan-detail.md` mục "giá gốc và bốn khoản giảm".

## Hóa đơn điện tử EasyInvoice — còn mở (2026-10-01, không phải hành vi bản gốc)

UNKNOWN_REFERENCE_BEHAVIOR — tích hợp riêng của BlueDental; các điểm dưới đây chưa có tài liệu/HSM để xác minh:

- Mã hình thức thanh toán `CX` (khác TM/CK) — SoftDreams chấp nhận giá trị nào cho "TM/CK"; đang gửi `TM/CK` cho phiếu trộn.
- Hóa đơn nhiều thuế suất: XML builder chỉ gửi **một** VAT cho cả HĐ (theo cấu hình chi nhánh).
- Ngoại tệ: chỉ gửi VND.
- `importAndPublishInv` lên một Ikey đã có nháp: ghi đè nháp hay báo trùng — sandbox không có HSM (lỗi 196) nên chưa đo.
- Mã trạng thái 2–6 khi hủy/thay thế/điều chỉnh HĐ đã phát hành: đã ánh xạ theo tài liệu DLL không chính thức
  (5 → Đã hủy, 3 → Bị thay thế, 4 → Bị điều chỉnh, 1/2/6 → Đã phát hành), chưa thấy trên REST.
- Email người mua: tài liệu DLL có `<Email>`/`<EmailCC>` (cần `CusCode`) — chưa gửi, chưa thử. CCCD vẫn chưa rõ thẻ.
- Form Cấu hình gốc có **App ID**, **Tính thuế theo dịch vụ**, **Tính thuế theo kỳ**: BlueDental lưu cả ba nhưng không
  dùng — chưa biết bản gốc dùng chúng làm gì (thuế đang chọn theo từng dòng trong hộp thoại HĐ: CX / KCT).
- Đổi tài khoản chi nhánh khi còn nháp ở tài khoản cũ: nháp cũ nằm lại portal cũ (BlueDental không xoá được — không có API xoá nháp).

Action taken: NONE (ghi lại; không gọi gì lên production).

## Bác sĩ nghỉ — ô chọn bác sĩ (2026-10-02, F-47, không phải hành vi bản gốc)

UNKNOWN_REFERENCE_BEHAVIOR — yêu cầu riêng của BA; các điểm sau chưa được BA chốt:

- Hẹn tái khám từ thẻ tiếp nhận để trống bác sĩ → server gán bác sĩ của thẻ, kể cả
  khi người đó OFF ngày tái khám (không chặn ở server — theo quyết định "chỉ ẩn").
- `useDentistList` khi không có ai `isDentist` thì lấy 8 nhân viên đầu làm dự phòng;
  nếu mọi nha sĩ đều OFF ngày đó, ô chọn sẽ hiện nhân viên không phải nha sĩ.
- Ô chọn bác sĩ ở "Thêm vào kế hoạch" của thẻ tư vấn chưa lọc (ngoài phạm vi 5 màn BA nêu).
- Sửa nhân viên chỉ làm mới cache `["staff"]`, không làm mới key `receptionDoctors` (có sẵn từ trước).
- Chẩn đoán và công đoạn KHĐT lọc theo **hôm nay** (form không có ô ngày).

Action taken: NONE (ghi lại; không gọi gì lên production).

## Lịch hẹn — view Ngày dạng timeline ngang (2026-10-03, không phải hành vi bản gốc)

UNKNOWN_REFERENCE_BEHAVIOR — yêu cầu riêng của BA; các điểm sau là giả định, BA chưa chốt:

- "Sắp xong" = còn ≤10 phút tới giờ kết thúc dự kiến; "Quá giờ" = đang khám mà đã qua giờ kết thúc.
- Màu tuỳ chọn (`Color`) của lịch hẹn không dùng trên timeline — màu theo trạng thái.
- Lịch Trễ hẹn vẫn hiện (mờ, gạch ngang). Lịch **Đã huỷ** thì BA đã chốt là không hiện (R-673).
- Lịch hẹn ngoài 07:00–20:00 làm khung nới ra tới giờ chẵn gần nhất.
- Bác sĩ OFF mà vẫn còn lịch ngày đó vẫn có hàng.
- Khung giờ 07:00–20:00 là hằng số chung cho mọi chi nhánh, chờ master data ca làm.

Action taken: NONE (ghi lại; không gọi gì lên production).

## Lịch hẹn — chặn đặt lịch ngoài giờ làm của bác sĩ (2026-10-06, R-742, quyết định của BA)

UNKNOWN_REFERENCE_BEHAVIOR — bản gốc có chặn hay không chưa quan sát được (thử phải lưu một lịch hẹn trên production — cấm). Luật đang chạy là quyết định của BA ("ngoài giờ làm việc khóa luôn, không cho book"). Các điểm sau là giả định, BA chưa chốt:

- Không có bản ghi Lịch làm việc ngày đó → ca mặc định 08:00-12:00, 13:00-17:00 cho mọi chi nhánh (chưa có cấu hình giờ mở cửa theo chi nhánh).
- Lịch tạm chưa gán bác sĩ không bị kiểm; sửa lịch chỉ kiểm lại khi đổi giờ hoặc đổi bác sĩ.
- Khách walk-in ở Tiếp nhận ngoài ca cũng bị chặn — phải mở ca ở Lịch làm việc trước.

Action taken: NONE (ghi lại; không gọi gì lên production).

## Combo dịch vụ (2026-10-06, review P0510 — không phải hành vi bản gốc)

UNKNOWN_REFERENCE_BEHAVIOR — yêu cầu riêng của BA; các điểm sau là giả định, BA chưa chốt
(chi tiết: `docs/clone/pages/combo.md`):

- **Thực thu khi "Sau thuế"** làm theo đúng công thức review: Giá combo − Tiền thuế. Con số
  này là giá **chưa** VAT, trái với nhãn "Thực thu (Đã gồm VAT)" — cần BA xác nhận. Dịch vụ
  lẻ thì "Sau thuế" cho Thực thu = giá đã gồm VAT.
- **Giá combo** chỉ là tổng các dòng (Σ Thành tiền × SL) nên ô hiển thị chỉ đọc; mockup vẽ
  dấu `*` như ô nhập.
- Thành phần **"SP" (sản phẩm, vd. Gel tẩy trắng)** trong mockup chưa làm — review ghi
  "đổ danh sách dịch vụ đã tạo trong master data", nên combo chỉ gồm dịch vụ.
- "Chọn combo" xoá **mọi** dịch vụ lẻ đã tick (đọc đúng chữ review), kể cả dịch vụ không
  thuộc combo đó.
- Combo vẫn hiện như một dịch vụ ở các ô chọn dịch vụ khác (kế hoạch điều trị, labo, …) —
  chỉ "Chọn Dịch Vụ" tách hai tab.
- Mã combo sinh bằng cùng bộ sinh mã dịch vụ (mockup ghi "CB-TT01").
- Gợi ý chỉ xét tối đa 100 combo còn sống của chi nhánh.
- Chip "Tất cả" đầu dải nhóm ở mockup "Chọn Dịch Vụ" không có chú thích đỏ → giữ như cũ
  (không có chip "Tất cả").

Action taken: NONE (ghi lại; không gọi gì lên production).

## Lịch hẹn hủy / Complain / Lý do huỷ (2026-10-06, bug list #16 — không phải hành vi bản gốc)

UNKNOWN_REFERENCE_BEHAVIOR

Page: CSKH (`/cskh-grouping`), Lịch hẹn (dialog Cập nhật lịch hẹn)
Control: tab "Lịch hẹn hủy", tab "Complain", ô "Lý do hủy"
Reason: bản gốc không có hai tab này (yêu cầu checklist 2.6/2.7); chưa quan sát được bản gốc
có bắt nhập lý do khi đổi trạng thái sang Đã huỷ hay không — thao tác đó ghi dữ liệu.

Giả định (chờ BA chốt):

- Tab Lịch hẹn hủy lọc theo **ngày huỷ**, không theo giờ hẹn.
- "Quá trình xử lý" complain = nhân viên phụ trách + kết quả Thành công/Thất bại + ghi chú;
  ghi chú kết quả sửa cùng trường với nội dung complain (không có lịch sử từng bước xử lý).
- Complain không gắn với lịch hẹn/điều trị nào, chỉ gắn khách hàng.
- Lý do huỷ là ô chữ tự do; loại lý do (`CancellationReason`) vẫn mặc định "khách yêu cầu".

Action taken: NONE (ghi lại; không gọi gì lên production).

---

## VAT của dịch vụ vào kế hoạch / phiếu thu / HĐĐT (bug list mục 15, 2026-10-06)

UNKNOWN_REFERENCE_BEHAVIOR

Page: Kế hoạch điều trị → Tạo phiếu thanh toán; Hóa đơn (HĐĐT)
Control: số tiền phải thu và % thuế từng dòng
Reason: bản gốc chỉ quan sát được thuế ở dialog Danh mục; payload kế hoạch / phiếu thu không có
trường thuế, HĐĐT mở "Chưa xuất", thuế 0. Bản gốc có cộng VAT vào số khách trả hay không thì
chưa quan sát được (phải lập phiếu thu thật).
Action taken: NONE trên production. BlueDental theo yêu cầu chủ dự án (2026-10-06): khách trả
gồm VAT — mỗi dòng chụp "% thuế" của dịch vụ khi vào phiếu, thuế = (thành tiền sau mọi giảm
giá) × %, số còn nợ / tối đa phiếu thu / HĐĐT tính gồm VAT. Doanh thu báo cáo vẫn chưa VAT.

Còn mở:
- **Hóa đơn nhiều mức thuế**: XML có `VATRate` từng dòng nhưng một HĐ nhiều mức chưa thử với
  EasyInvoice → server vẫn từ chối (`EInvoicing:0016`), HĐ phiếu điều trị tách mỗi mức thuế một
  dòng; người dùng bỏ chọn dòng khác mức. Cần thử trên sandbox rồi mới mở.
- **KKKNT** chưa có mã riêng đã thử → gửi như KCT (-1); cả hai đều không tính thuế.
- ~~**Đơn giá thập phân**~~ — **ĐÃ RÕ 2026-11-19**: HĐ phiếu thu trả một phần gửi `ProdPrice`
  2 chữ số lẻ (R-1258 vòng 3). Chủ dự án gửi ảnh HĐ trên EasyInvoice: chỉnh nha 2 Hàm, đợt
  9.050.000 VAT 10 % → Đơn giá in "4.113.636,5", Thành tiền 8.227.273, thuế 822.727, tổng
  9.050.000 — EasyInvoice nhận và in đúng số lẻ, cột 6 = 4 × 5 khớp. Đợt 9.000.000 → 2 × 4.090.909.
- **Dữ liệu cũ**: migration `TreatmentServiceTaxRate` gán thuế cho dòng của phiếu **chưa có phiếu
  thu nào**; phiếu đã thu tiền giữ nguyên (không phát sinh nợ VAT cho tiền đã tất toán).
- Phiếu thu cũ (trước thay đổi) của dòng có thuế: HĐĐT của phiếu đó vẫn tách thuế ra từ số đã
  thu theo thuế dòng — với các phiếu đã thu thì dòng không có thuế (NULL) nên không đổi gì.
- "Doanh thu dự kiến" ở đầu chi tiết kế hoạch đọc `payment.totalPrice`, nay gồm VAT.

---

## Lịch quá giờ không đến tự chuyển Trễ hẹn (bug list mục 17, 2026-10-06)

UNKNOWN_REFERENCE_BEHAVIOR

Page: Lịch hẹn, Tiếp đón, Hồ sơ khách hàng › Lịch hẹn
Control: trạng thái lịch hẹn sau khi quá giờ mà khách không đến
Reason: bản gốc có trạng thái "Trễ hẹn" nhưng thời điểm nó tự chuyển (ngay giờ hẹn, sau giờ kết
thúc, hay cuối ngày) và việc còn tiếp đón được khách đến muộn hay không thì phải chờ một lịch thật
quá giờ trên production mới thấy — không quan sát được trong phiên đọc.
Action taken: NONE trên production. BlueDental theo chủ dự án (2026-10-06): **qua giờ hẹn là
Trễ hẹn ngay**, không chờ. Worker `MissedAppointmentWorker` mỗi 15 giây chuyển lịch Đã hẹn / Đã xác
nhận có `slot_start <= now` mà chưa check-in sang Trễ hẹn (`NoShow`), ghi lịch sử nguồn "Hệ thống",
rồi đẩy `AppointmentsChanged` (chỉ branch id) qua hub `/signalr/notifications` để màn đang mở tải
lại — không cần F5. Tab CSKH "Đặt lịch không đến" bỏ 5 phút chờ (`MissedAfter = 0`) cho khớp.
Khách Trễ hẹn đến muộn vẫn check-in được (`CheckIn` nhận `NoShow`).

---

## PHIẾU THU — "Số tiền còn lại" khi thu nhiều lần (F-56, 2026-10-07)

UNKNOWN_REFERENCE_BEHAVIOR

Page: Hộp thoại "Hóa đơn" (Tài chính › Thanh toán, Kế hoạch điều trị) → Phát Hành → PHIẾU THU
Control: dòng "Số tiền còn lại" / "Viết bằng chữ" trên phiếu thu
Reason: tính năng riêng của BlueDental theo BA, bản gốc không có. BA mới chốt "Số tiền còn lại =
Tổng phiếu điều trị − Thanh toán (thành tiền sau thuế)"; chưa định nghĩa khi một phiếu điều trị thu
nhiều lần (trừ số thu lần này hay trừ luỹ kế các lần đã thu), và logic sau khi xác nhận thanh toán
BA sẽ gửi sau.
Action taken: NONE trên production. BlueDental tạm tính `max(0, Tổng phải trả của phiếu − số tiền
các dòng đang tick)` (`PaymentReceiptContent.RemainingAmount`); nguồn là phiếu thu không gắn phiếu
điều trị thì "Tổng" = số đã thu của phiếu thu đó. Đổi công thức khi BA chốt.

---

## Đơn thuốc — danh mục ICD-10 và thuốc gợi ý theo phác đồ (F-58, 2026-10-08)

UNKNOWN_REFERENCE_BEHAVIOR

Page: Hồ sơ bệnh nhân › Đơn thuốc → "Thêm/Cập nhật đơn thuốc", khối "Chẩn đoán"
Control: ô "Gõ mã ICD-10, tên bệnh hoặc số răng để thêm…", cột "Thuốc gợi ý theo phác đồ",
nút "+ Thêm vào đơn" và "Thêm thuốc của tất cả chẩn đoán"
Reason: thiết kế riêng của BlueDental theo mock BA `P0710.drawio`, bản gốc không có. BlueDental chưa
có danh mục ICD-10 và chưa có phác đồ (chẩn đoán → thuốc), nên chưa có dữ liệu để tìm hoặc gợi ý.
Action taken: NONE trên production. BlueDental chỉ dựng phần giao diện. Ô tìm hiện "Chưa liên kết
danh mục ICD-10" kèm link mở panel; cột gợi ý hiện "Chưa có phác đồ (chờ ICD-10)"; hai nút bị khóa
và có tooltip giải thích. Panel "Danh mục ICD-10" hiện chỉ có nhóm "Phiếu điều trị". Nối dữ liệu khi
BA giao danh mục ICD-10 và phác đồ.

---

## Màn hình đợi — "Chuyên khoa" của quầy (F-45, 2026-10-09)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/queue` (thẻ quầy, trang quầy, TV) và form "Thêm/Sửa quầy"
Control: dòng "Chuyên khoa" dưới tên bác sĩ trên mockup BA
Reason: tính năng riêng của BlueDental, bản gốc không có màn hình này. BlueDental chưa có danh mục
chuyên khoa và hồ sơ nhân sự không có trường chuyên khoa, BA chưa nói lấy từ đâu.
Action taken: NONE trên production. Không dựng — thẻ chỉ hiện "BS. <tên>". Làm khi BA chốt nguồn dữ liệu.

---

## Hẹn lại - Chưa chốt ngày (2026-10-09, mock chủ dự án `save/P0910_3.drawio`)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/reception` (panel "Chọn lịch hẹn tiếp theo") và `/cskh-grouping` (tab mới)
Control: nút "Hẹn lại - Chưa chốt ngày", tab CSKH cùng tên
Reason: yêu cầu riêng của chủ dự án, bản gốc không có. Mock chỉ nói "bỏ qua field bắt buộc, lưu
lịch hẹn, ghi nhận sang CSKH" và "đổ data từ bước trên".
Action taken: NONE trên production. Các điểm BlueDental tự chọn, chờ chủ dự án xác nhận:
- Phiếu **ở lại** tab sau khi đã chốt ngày thật; cột "Lịch hẹn sắp tới" cho biết đã chốt.
- Tab lọc theo ngày bấm nút, không theo ngày khám.
- Ghi chú tối đa 300 ký tự (giới hạn của Nội dung phiếu CSKH), còn ghi chú lịch hẹn có ngày là 500.

## Yêu cầu xuất HĐ — các mặc định BlueDental tự chọn (F-71, 2026-10-12)

UNKNOWN_REFERENCE_BEHAVIOR

Page: tab Hóa đơn của hồ sơ bệnh nhân (`/patient/:id?tab=invoice`) và trang công khai `/invoice-request/:token`
Control: danh sách "Yêu cầu xuất HĐ", QR trên PHIẾU THU, form THÔNG TIN XUẤT HÓA ĐƠN
Reason: tính năng riêng của BlueDental theo mockup và drawio của BA; bản gốc không có. Mockup chưa nói các điểm dưới đây.
Action taken: NONE trên production. Đã làm theo mặc định sau, chờ BA xác nhận:
- Hạn xử lý = lúc gửi + 24 giờ. Lúc "Cần bổ sung" thì hiện "Chờ khách bổ sung", không đếm trễ.
- Link QR sống 30 ngày; hết hạn thì in lại phiếu sẽ ra link mới.
- "Phụ trách" = người bấm Xử lý / Cần bổ sung / Hoàn tất; trước đó hiện "Chưa phân công". Chưa có màn phân công.
- "Cần xử lý" = Chờ xử lý + Đang xử lý + Cần bổ sung.
- Nhãn "MỚI" = Chờ xử lý và gửi chưa tới 24 giờ.
- QR 20 mm, đặt ở trái 182 mm / trên 120 mm trên mẫu A5 ngang (chờ BA gửi vị trí trên mẫu thật).
- "Cần bổ sung": khách **không** gửi lại được qua QR cũ (mỗi link gửi một lần). Nhân viên liên hệ khách rồi Sửa yêu cầu, yêu cầu quay về Chờ xử lý.
- Chưa có thông báo (Zalo/email/chuông) khi khách gửi, và chưa có màn tổng hợp mọi bệnh nhân.
- Form công khai không ghi ngược thông tin vào hồ sơ bệnh nhân; dữ liệu chỉ nằm trong yêu cầu.

UNKNOWN_REFERENCE_BEHAVIOR

Page: tab Chẩn đoán & Tư vấn (`/patient/:id?tab=consulting`), chân "TỔNG KẾ HOẠCH" → "Voucher áp dụng"
Control: voucher "Theo dịch vụ" (`scopeTarget = service`) khi chọn cho kế hoạch điều trị (R-949, 2026-10-15)
Reason: BA chỉ nói "voucher chỉ giảm cho dịch vụ/nhóm dịch vụ được chọn". Cách tính khi kết hợp chưa quan sát được trên bản gốc (phải lưu phiếu mới thấy).
Action taken: NONE trên production. Chủ dự án đã chốt 3 điểm (2026-10-15):
- Voucher dịch vụ trừ trước, trên đúng các dòng có dịch vụ hoặc nhóm dịch vụ nằm trong `targetIds`; giảm giá của phiếu và voucher kế hoạch tính trên phần còn lại.
- Một voucher trúng nhiều dòng chỉ tốn 1 lượt; số tiền chia cho các dòng theo giá trị dòng, phần lẻ do làm tròn dồn vào dòng lớn nhất.
- Voucher dịch vụ và voucher kế hoạch dùng chung được; voucher độc quyền thì đứng một mình, tính cả hai loại.
Mặc định BlueDental tự chọn, chưa có xác nhận:
- `minOrderValue` và `maxDiscountAmount` của voucher dịch vụ tính trên tổng các dòng nó nhắm, không tính trên cả phiếu.
- Hai voucher dịch vụ cùng nhắm một dòng thì voucher chọn sau tính trên phần dòng còn lại; thứ tự chọn được lưu (`Position`).
- Huỷ dòng thì mất phần giảm của dòng đó, nhưng lượt dùng voucher không được trả lại (giống voucher kế hoạch, BA mục 24).

## Bệnh án — Enter trong một ô (2026-10-16)

UNKNOWN_REFERENCE_BEHAVIOR

Page: Chi tiết bệnh nhân → Bệnh án → mẫu 5 (staging)
Control: phím Enter / Shift+Enter / Backspace trong các ô của tờ phiếu
Reason: đã đo được Enter khi khối bên dưới là đoạn văn có ô / không có ô và khi ở trong ô bảng (xem pages/patient-detail.md "Bệnh án — Enter trong một ô"). Còn chưa biết:
- Shift+Enter;
- Enter khi khối ngay dưới là một bảng có ô;
- Enter trong ô "Vị trí" của bảng răng sứ (lần thử không đặt được con trỏ vào ô);
- cách xoá một dòng đã thêm.
BlueDental: Shift+Enter để trình duyệt xuống dòng trong ô; bảng ngay dưới không được tính là "khối có ô" (Enter thêm dòng mới); Backspace / Delete trong một dòng đã thêm đang trống thì xoá dòng đó (quyết định của owner, 2026-10-16).
Action taken: NONE (chỉ thao tác DOM, không lưu, mọi request ghi bị chặn)

## CSKH — Template tin nhắn và trang Tạo/Sửa mẫu (F-76, R-1008, 2026-10-22, BA P2110)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/cskh-grouping?tab=template`, `/cskh-grouping/templates/new`, `/cskh-grouping/templates/:id` (develop)
Control: tab "Template tin nhắn", trang soạn mẫu (img_08)
Reason: tính năng riêng của BlueDental theo `P2110.drawio` của BA; bản gốc không có, không có gì để quan sát. Ảnh img_08 không nói các điểm dưới đây. Xem `pages/cskh-messaging.md`.
Action taken: NONE trên production. Khác img_08 theo quyết định của chủ dự án (2026-10-22):
- SMS / Email có pill "Chưa kết nối gửi", vì chỉ Zalo gửi thật (quyết định 1).
- Mẫu Zalo = mẫu ZNS đã duyệt + tên và mục đích riêng; không soạn nội dung tự do (quyết định 2).
- Màu và font theo thiết kế v2 (quyết định 9), không theo bảng màu trong ảnh.
Mặc định BlueDental tự chọn, chưa có xác nhận của BA:
- Bộ biến có 16 biến (xem `../testing/features/cskh-message-template.md`), BA vẽ 29. Không có "Tên gọi ngắn"; cách xưng hô dùng `{xung_ho}`.
- Gợi ý khi gõ `{` theo thứ tự thư viện (Khách hàng → Lịch hẹn → Điều trị → Hệ thống), nên Ngày sinh đứng trước Ngày hẹn; chỉ khớp đầu một từ (`ng` không ra `{ten_khach_hang}`).
- Chưa có nhãn nhỏ "SMS" trên ô nội dung.
- Lưu nháp chỉ cần tên; Lưu mẫu cần mục đích và nội dung (Zalo: mẫu ZNS và đủ tham số bắt buộc).
- Độ dài tối đa: SMS 1000, Zalo 2000. Bộ đếm hiện độ dài sau khi thay biến bằng dữ liệu khách mẫu.
- Khách mẫu cho phần Xem trước: khách thật của chi nhánh, ưu tiên khách có lịch hẹn sắp tới.
- Sửa mẫu thì không đổi được kênh. Nhân bản tạo bản nháp "- bản sao" cùng kênh.
- Mở tab thì đồng bộ trạng thái mẫu Zalo; Zalo lỗi thì giữ trạng thái cũ và báo trên tab.
- Cột "Đã gửi" đếm các lần gửi đã tới khách.
- Bảng sắp theo kênh, rồi trạng thái, rồi tên.

## CSKH — Gửi tin nhắn (F-77, R-1009, 2026-10-22, BA P2110)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/cskh-grouping/send` (develop)
Control: màn Gửi tin nhắn (`Send.dc.html`), nút SMS / Zalo trên từng dòng CSKH, nút "Gửi tin nhắn chăm sóc" trên 10 tab
Reason: tính năng riêng của BlueDental theo `P2110.drawio` và mock `3 · Gửi tin nhắn` của BA; bản gốc không có, không có gì để quan sát. Mock không nói các điểm dưới đây. Xem `pages/cskh-messaging.md`.
Action taken: NONE trên production. Khác mock theo quyết định của chủ dự án (2026-10-22):
- SMS / Email chọn được nhưng không gửi được: pill "Chưa kết nối gửi", nút gửi khoá, server trả `Tools:0018` (quyết định 1).
- Không có nguồn "Tệp tải lên" (quyết định 7).
- Không có thẻ Đã xem / phản hồi (quyết định 8).
- Khách thiếu biến bắt buộc (hoặc tham số ZNS bắt buộc) bị bỏ qua: thêm chip "thiếu dữ liệu biến" và dòng "Dữ liệu biến" trong Kiểm tra trước khi gửi (quyết định 3).
- Xóa chỉ bỏ khách khỏi lần gửi này, có hoàn tác (quyết định 4).
- Màu và font theo thiết kế v2 (quyết định 9).
Mặc định BlueDental tự chọn, chưa có xác nhận của BA:
- Thanh ngày Ngày / Tuần / Tháng + ngày, giống bảng CSKH; mock chỉ có Tháng.
- Không có link "Tạo lần gửi khác cho nhóm này bằng kênh khác".
- Chi phí dự kiến = giá ZNS của mẫu × số tin; Zalo không trả giá thì ghi "Chưa rõ".
- Bấm gửi thì hỏi lại một lần (nút "Có").
- Dòng Lịch tạm của khách chưa có hồ sơ không có nút SMS / Zalo. Dòng nhóm chỉ có nút SMS.
- Nút "Gửi tin nhắn chăm sóc" hiện với quyền Xem; vào màn Gửi chỉ xem được, không có nút gửi.
- Tối đa 5000 khách một lần gửi (`Tools:0025`).
- Ô "Không gửi lại cho khách đã nhận mẫu này trong 30 ngày" mặc định bật.
- Gửi thử tới số điện thoại của tài khoản đang đăng nhập; không ghi vào nhật ký gửi, không tính vào "Đã gửi".
- Lần gửi hẹn giờ: nội dung điền lại bằng dữ liệu lúc gửi, không phải lúc hẹn.
- Tham số ZNS chỉ được nêu tên khi không có biến nào giải thích chỗ thiếu.

## CSKH — Thống kê CSKH (F-78, R-1011, 2026-10-22, BA P2110)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/dashboard/cskh` (develop), mục "Thống kê CSKH" trong nhóm header Tổng quan
Control: thanh chọn thời gian (`PeriodRangePicker`), lọc Kênh / Mẫu, 3 thẻ số, cột theo ngày, Theo kênh, Hiệu suất theo mẫu, Lịch sử gửi, Người nhận, Xuất báo cáo Excel
Reason: tính năng riêng của BlueDental theo img_31 / img_32 / img_33 trong `P2110.drawio`; bản gốc không có, không có gì để quan sát. Ảnh BA không nói các điểm dưới đây. Xem `pages/cskh-messaging.md` và `docs/testing/features/cskh-message-stats.md`.
Action taken: NONE trên production. Khác ảnh BA theo quyết định của chủ dự án (2026-10-22):
- Không có thẻ Đã xem / mở và Khách phản hồi, không có cột Xem / mở, Phản hồi, không có trạng thái "Đã xem" / "Đã mở": 3 thẻ số thay cho 5 (quyết định 8).
- SMS / Email vẫn có trong Theo kênh và nút lọc, số luôn 0 và "Thành công —" (quyết định 1).
- `PeriodRangePicker` chỉ dùng ở trang này (quyết định 11). Màu theo thiết kế v2 (quyết định 9).
Mặc định BlueDental tự chọn, chưa có xác nhận của BA:
- "So sánh kỳ trước" bật sẵn. Kỳ trước = cùng số ngày, kết thúc ngay trước ngày bắt đầu (không phải "tháng trước" theo lịch).
- Thẻ Thất bại có dòng phụ "N% số tin đã gửi"; thẻ Tin đã gửi ghi "Kỳ trước chưa có tin" khi kỳ trước bằng 0.
- Chỉ tính tin đã thử gửi; thời điểm một tin = lúc gửi, không có thì lúc lượt bắt đầu, rồi giờ hẹn, rồi lúc tạo.
- Người nhận và Lịch sử gửi lấy cả lượt **tạo** trong kỳ (điều kiện HOẶC), nên lượt hẹn giờ hiện từ ngày tạo, ghi "Đã hẹn giờ".
- Mẫu đã xoá chỉ còn trong ô lọc nếu từng được dùng, nhãn "{tên} (đã xoá)".
- SĐT ở Người nhận và trong file Excel che theo quyền "Ẩn số điện thoại" như mọi màn khác; khi bị che, tìm theo SĐT chỉ khớp khi gõ đủ số.
- Tìm Người nhận theo tên (không dấu) hoặc SĐT; không tìm theo email.
- Cột theo ngày: chỉ cột cao nhất và cột hôm nay có số; nhãn trục X thưa dần theo bề ngang. Kỳ dài hơn 62 ngày thì cộng theo tháng.
- Kỳ tối đa 1830 ngày (`Tools:0027`, nút Áp dụng khoá kèm "Chọn tối đa 1830 ngày").
- File Excel tối đa 50.000 người nhận; 4 sheet Theo ngày, Theo mẫu, Lịch sử gửi, Người nhận.
- Mọi bảng có phân trang, tối đa 100 dòng một trang.
- Stub Zalo của e2e từ chối mọi số `0399…` (-108) để có tin Thất bại thật; Zalo thật không có quy tắc này.

## CSKH — Chiến dịch đã gửi + Kết quả lần gửi (F-79, R-1020, 2026-10-23, BA P2210 phần B)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/cskh-grouping?tab=campaign` và `/cskh-grouping/campaigns/:id` (develop)
Control: danh sách lần gửi, nút Tạm dừng / Lịch sử, "+ Tạo chiến dịch", trang Kết quả lần gửi (thẻ số, thanh, lý do, bảng từng khách, Xuất Excel danh sách lỗi)
Reason: tính năng riêng của BlueDental theo phần B của `P2210.drawio`; bản gốc không có, không có gì để quan sát. Ảnh BA không nói các điểm dưới đây. Xem `pages/cskh-messaging.md` và `docs/testing/features/cskh-message-campaigns.md`.
Action taken: NONE trên production. Theo quyết định của chủ dự án / BA (2026-10-23):
- Bỏ cột "Chiến dịch" và "Tên chiến dịch"; Template là cột đầu.
- Bỏ "Gọi điện" / "Xử lý tiếp". Không có "Đã xem".
- Tạm dừng = Option 2 của BA: tin đã đi giữ nguyên, phần còn lại không bao giờ đi, không có "gửi tiếp".
- R12 "Sai định dạng số" là lý do bị loại riêng; R05 gộp trùng số: làm.
- **R13** (đã ghi nhớ không có Zalo): chưa quyết, chưa dựng gì.
Mặc định BlueDental tự chọn, chưa có xác nhận của BA:
- Gửi xong (ngay hoặc hẹn giờ) màn Gửi tin nhắn quay về tab Chiến dịch đã gửi.
- Tạm dừng một lần hẹn giờ chưa chạy = huỷ lần đó (Cancelled), hiện "Đã dừng" như lần đang chạy bị dừng.
- Thời điểm của tin thất bại không có lúc gửi = lúc lần gửi bắt đầu.
- Thời điểm trong bảng từng khách: giờ:phút:giây nếu cùng ngày với lần gửi, khác ngày thì có cả ngày.
- Ngày giờ ở danh sách: "dd/MM HH:mm", năm chỉ hiện khi khác năm nay.
- Chi phí chỉ tính tin gửi được; tin thất bại hiện 0 đ, bị loại / chờ / dừng hiện "—".
- R05: hồ sơ mang tin là hồ sơ đầu khi xếp theo tên (vi-VN, không phân biệt hoa thường).
- Lần gửi cũ (trước F-79) không lưu người bị loại: chỉ có số đếm và một dòng ghi chú.
## CSKH — Hộp thư Zalo + Lịch sử chăm sóc (F-80, R-1021, 2026-10-23, BA P2210)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/cskh-grouping?tab=inbox` và `/patient/:id?tab=care` (nhánh `wip/zalo-inbox-f79`)
Control: Hộp thư Zalo (danh sách, chat, Nhận xử lý / Chuyển cho / Nhả, mẫu ZNS, tag, ghi chú) và tab Chăm sóc KH (Mở chat Zalo, Gửi tin, Lịch sử chăm sóc khách hàng)
Reason: tính năng riêng của BlueDental theo `P2210.drawio`; bản gốc không có, không có gì để quan sát. Ghi chú BA không nói các điểm dưới đây. Xem `docs/testing/features/zalo-inbox.md`.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
- Giữ hội thoại 15 phút theo ghi chú BA ("sau 15p"); ảnh mock ghi "Tự nhả sau 10 phút". Tính lại 15 phút sau mỗi lần trả lời; hết hạn tự coi là trống, không có job dọn.
- Chỉ người đang giữ trả lời, gửi ZNS, chuyển, nhả. "Chuyển cho" chỉ hiện khi chính mình giữ.
- Tag lưu theo hội thoại, không dùng danh mục Thẻ hồ sơ (để không đụng `/taxonomy`). Tối đa 10 tag × 30 ký tự.
- Ai có quyền xử lý cũng sửa / xoá được ghi chú của người khác; log ghi ai làm.
- Ghi chú ở chat và ở hồ sơ là cùng một dữ liệu ("đồng bộ với cái ghi chú ở khung chát").
- Mẫu ZNS: ZNS là mẫu Zalo đã duyệt, chỉ thay tham số, không có văn bản sửa được, nên **không** chèn vào ô soạn tin. Chọn mẫu hiện thẻ xem trước đổ dữ liệu khách dưới khung chat; chọn mẫu khác thì thay (nhánh "xoá cái cũ" của BA). Gửi tới SĐT của hồ sơ liên kết.
- Gửi ZNS từ hộp thư chỉ cần `cskhInbox.update`, không cần `cskhSend.create`.
- Tin tư vấn chỉ trong 48 giờ kể từ tin cuối của khách (quy định của Zalo, khớp mock); quá hạn chỉ gửi ZNS.
- Liên kết user Zalo → hồ sơ: SĐT khách chia sẻ khớp đúng 1 hồ sơ, hoặc webhook ZNS đã nhận, hoặc chọn tay. Hai hồ sơ cùng SĐT thì không tự liên kết.
  - R-1026 (2026-10-24), **chủ dự án đã chốt**: chỉ tự nối, không đè liên kết sẵn có. SĐT lấy thêm từ webhook `user_submit_info`; mỗi lượt Đồng bộ hỏi lại `user/detail` cho hội thoại chưa nối và chưa có SĐT, không giới hạn. Hội thoại chưa nối được thử khớp lại mỗi lần đi qua, nên hồ sơ tạo sau cũng được nối.
  - Khớp ≥ 2 hồ sơ: không gợi ý, để task sau. Nút Tạo hồ sơ / Đặt lịch hẹn và SĐT người giám hộ: task khác.
- Một OA nối nhiều chi nhánh: tin vào chi nhánh nối sớm nhất.
- "Đã liên hệ / Chưa liên hệ" theo 90 ngày chỉ tính tin CSKH gửi thành công (ZNS / SMS / email, trả lời chat), theo ghi chú BA. Dòng chữ trong mock có nhắc "gọi được": không tính cuộc gọi.
- Tóm tắt chi phí theo năm dương lịch (giờ phòng khám). Bộ lọc ngày chỉ áp cho dòng thời gian, mặc định tất cả thời gian.
- Cuộc gọi khớp theo SĐT hồ sơ (`CallLog` không có `PatientId`). "Hội thoại Zalo" trong tóm tắt đếm số tin nhắn chat, ghi là "Tin nhắn chat Zalo".
- Không làm: nút "Gọi điện" (BA chỉ yêu cầu 2 nút; app chưa có click-to-call), khối "Lịch sử chăm sóc" ở cột phải Hộp thư, dòng "Không nhận tin (R08)", dòng hệ thống "Phát sinh đợt điều trị mới".
- Màn hình tự lấy lại theo chu kỳ (danh sách 10 giây, chat 5 giây); chưa có SignalR.
- Màu, font theo thiết kế v2, không theo bảng màu ảnh BA.
Giả định về Zalo chưa kiểm được với OA thật: webhook ZNS đã nhận có `recipient.id` = user_id; echo `oa_send_text` mang đúng `message_id` mà `message/cs` trả về; `src` = 0 là tin OA gửi trong API hội thoại; R-1026: webhook `user_submit_info` có `sender.id` = user_id, `recipient.id` = OA id, `info.phone` = SĐT khách gửi (đọc phòng thủ; sai dạng thì log tên field), sự kiện này đã được bật trong cấu hình Webhook của app, và OA Đức Hạnh đọc được `shared_info.phone` qua `user/detail`.
  - **Đã kiểm trên production 2026-10-24: chưa đọc được.** `bd_integration_call_logs`: cả 14 lần gọi `user-detail` (23/10 13:19 → 24/10 16:24) đều thất bại với `App has not registed this api (-212)`. App Zalo chưa được cấp quyền API lấy thông tin người dùng. Vì vậy hội thoại không có tên ("Zalo …xxxx" khi danh sách hội thoại cũng không có tên), không có ảnh, không có SĐT, và R-1026 không nối được hội thoại nào. Các API hội thoại (`chat-recent`, `chat-history`) vẫn chạy.
  - **Sau khi kết nối lại OA (24/10 17:20, gói Tăng trưởng, ô "Quản lý thông tin OA" đã tích): vẫn `-212`.** `oauth-exchange` và `oa-info` thành công lúc 17:20, `user-detail` vẫn thất bại tới 17:21 (23 lần trong 3 giờ). Token mới vẫn bị từ chối, nên lỗi không nằm ở token hay code. App Zalo chưa được mở API `/v3.0/oa/user/detail` → phải xử lý phía Zalo. Trong lúc chờ: nối tay, hoặc dựa vào webhook `user_submit_info` (không cần `user/detail`).
  - **Nguyên nhân (developers.zalo.me › Đăng ký sử dụng API › Official Account API):** nhóm "Quản lý thông tin OA" chỉ có "Lấy thông tin người dùng (**API v2.0**)" là đã duyệt. BlueDental gọi bản **v3.0** `/v3.0/oa/user/detail`, và bản này nằm trong nhóm "Quản lý người dùng" — nhóm này **chưa bật / chưa nộp duyệt**. Cách xử lý: bật nhóm "Quản lý người dùng" → bấm "Nộp xét duyệt" → chờ Zalo duyệt → kết nối lại OA → Đồng bộ.
  - Sau khi bật nhóm "Quản lý người dùng", `user/detail` đã trả lời trên production. Khách chưa chia sẻ thì `shared_info.phone = 0`; R-1027 đọc số này thành "chưa có".
- R-1028 (2026-10-24), thẻ xin SĐT `request_user_info`. **Chủ dự án đã chốt**: gửi đúng 1 lần, ngay khi khách vừa đến; không chặn khách nhắn tin. Những điểm chưa kiểm được với OA thật:
  - Zalo có nhận thẻ ngay sau `follow` / `user_click_chatnow` khi khách chưa nhắn chữ nào không (thẻ là tin tư vấn, cần khách tương tác trong 48 giờ). Nếu Zalo từ chối, lượt gửi được trả lại và thẻ đi khi khách nhắn tin đầu tiên.
  - Dạng payload: `follow` đọc `follower.id`, `user_click_chatnow` đọc `user_id`, cả hai kèm `oa_id`; đọc theo tài liệu Zalo, sai dạng thì host log tên field.
  - Echo `oa_send_template` để template ở `message.payload` hay `attachments[].payload` (code đọc cả hai).
  - API lịch sử chat trả thẻ với `message_id` / `type` nào. Ca hiếm "gửi xong mà lưu lỗi": Đồng bộ sẽ đọc thẻ thành một câu trả lời thường.
  - Cấu hình Webhook của app Zalo phải tích `follow` và `user_click_chatnow`; không tích thì thẻ chỉ đi khi khách nhắn tin đầu.

UNKNOWN_REFERENCE_BEHAVIOR

Page: Tiếp nhận (`/reception`)
Control: the last stat chip "Chuyển đổi"
Reason: On the reference it reads as a Lịch tạm turned into a real booking
(`transferFromTempt`). BlueDental never counted it, so it always showed 0. BA
(AnTran, 2026-10-26) asked to rename it "Đã hẹn lại" and to count the
appointments closed with "Hẹn tái khám".
Action taken: NONE on the reference. This is a deliberate departure (R-1039):
- The chip counts `Outcome = Revisit`, excluding cancelled visits.
- It counts dated and undated ("Hẹn lại - Chưa chốt ngày") revisits alike.
- Clicking it filters the board.
- "Đã hẹn tiếp" is not counted.
- The calendar page's own "Chuyển đổi" chip follows the same rule. Owner, 2026-10-26: "đổi theo luôn". The owner also accepts that "Đã hẹn" and "Đã hẹn lại" sit side by side.
The choices on cancelled and undated revisits are still to be confirmed by BA.

## P2610 phase 4 — Ký phiếu thu trên iPad (F-81, R-1048, 2026-10-27, BA P2610)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/sign` (iPad), `/settings?tab=ipad` (Kết nối iPad), panel iPad trên `/billing/receipts/:id`
Control: ghép iPad, màn PHIẾU THU trên iPad (2 ô xác nhận, Ký tên, Yêu cầu xuất hóa đơn), Gửi tới iPad / Gửi lại / Hủy phiên & sửa phiếu / Yêu cầu khách ký lại
Reason: tính năng riêng của BlueDental theo `P2610.drawio`; bản gốc không có màn ký trên iPad. Xem `docs/testing/features/receipt-ipad-signing.md`.
Action taken: NONE trên production. Chủ dự án đã chốt: trang web riêng `/sign`, ghép theo chi nhánh, một phiên mở mỗi chi nhánh, iPad bận thì thu ngân chờ hoặc hủy phiên rồi gửi, đầu trang chỉ logo + tên chi nhánh. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
- Phiếu mới tự gửi lên iPad khi chi nhánh có iPad đang rảnh. iPad bận thì không tự thay phiếu đang chờ.
- Một chi nhánh ghép được nhiều iPad. Mọi iPad của chi nhánh hiện cùng một phiếu; iPad nào ký trước thì tính.
- Mã ghép nằm sau `#` trong đường dẫn, nên không đi tới server log. iPad lưu mã trong trình duyệt (localStorage); xoá dữ liệu trình duyệt thì phải ghép lại. Server chỉ giữ SHA-256 của mã.
- Thu hồi iPad có hiệu lực ngay ở lần gọi kế tiếp; iPad hiện "iPad chưa được kết nối", không mở màn đăng nhập.
- Chữ ký lưu dạng ảnh PNG, mã hoá AES-256-GCM bằng khoá `ReceiptVault:Key`. Mất khoá = mất chữ ký đã lưu. Chưa có xoay khoá.
- Câu chữ hai ô xác nhận và dòng "Xác thực" trên màn iPad lấy theo ảnh mock, chưa có bản chữ chính thức.
- Yêu cầu xuất hóa đơn trên iPad: Doanh nghiệp giống form của nhân viên; Cá nhân hỏi Họ và tên, Số điện thoại, Số CCCD, email (không bắt buộc). Danh sách trường Cá nhân là giả định.
- Ký lại: xoá chữ ký cũ, quay về bước ký (không phải bước kiểm tra lại 2 ô).
- Sửa phiếu / hủy phiếu / xuất phiếu thì đóng phiên. Chỉ khi xuất, iPad hiện "Đã xuất phiếu thu" 15 giây rồi về màn chờ.
- Chưa có panel kế toán: xuất phiếu vẫn qua nút ✓ tạm (`POST patient-payments/{id}/issue`).

## P2610 phase 5 — Kế toán kiểm tra & xuất phiếu thu (F-81, R-1049, 2026-10-27, BA P2610)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/billing/receipts/:id` (panel "Kế toán kiểm tra & xuất phiếu thu"), `POST patient-payments/{id}/export`, `GET patient-payments/{id}/receipt-file`
Control: Hình thức ký (Ký số / Không ký số), "Xuất phiếu thu" / "Ký số và xuất phiếu thu", "In phiếu thu" sau khi xuất
Reason: tính năng riêng của BlueDental theo `P2610.drawio`; bản gốc không có bước xuất phiếu thu có chữ ký khách. Xem `docs/testing/features/receipt-export.md`.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
- Chỉ xuất được khi khách đã ký trên iPad trong phiên đang mở (chưa ký → `0112`). Không có đường xuất không cần chữ ký khách.
- Ký số chưa làm (phase 7): lựa chọn hiện nhưng bị khoá, API trả `0113`. Không chọn sẵn hình thức nào; chưa chọn thì nút xuất bị khoá.
- File xuất dùng mẫu PHIẾU THU `.docx` của F-56 (không phải tờ phiếu trên màn hình), chữ ký đặt ngay trên tên Người nộp tiền, tối đa 50 × 18 mm, giữ tỉ lệ.
- Ngày lập phiếu trên file = ngày (giờ phòng khám) lúc ghi phiếu, không phải ngày xuất.
- PDF/A-2b qua Gotenberg; SHA-256 tính trên PDF gốc, lưu cùng phiếu. File lưu ở MinIO `receipts/{chi nhánh}/{id}.pdf.enc`, mã hoá AES-256-GCM bằng cùng khoá `ReceiptVault:Key` với chữ ký. Mỗi lần đọc kiểm tra lại SHA-256; sai → `0115`, thiếu file → `0114`.
- Xuất xong: phiên iPad đóng (iPad hiện "Đã xuất phiếu thu"), file mở ở tab mới, "In phiếu thu" từ đó in đúng file đã lưu.
- Phiếu đã xuất rồi bị hủy vẫn giữ file (chưa có quy định xoá).
- Phiếu xuất bằng đường tạm `/issue` của phase 2–4 (chỉ có trên máy dev, chưa lên staging) không có file; "In phiếu thu" của chúng vẫn dựng lại từ mẫu. Đường `/issue` đã bỏ.

UNKNOWN_REFERENCE_BEHAVIOR

Page: Header — Global Search Modal (Ctrl+K)
Control: the result list shown after typing 2+ characters
Reason: Observing it means typing into the reference's search field. Results
would also show real customers' names and phones, so the result format and
where a hit leads were never observed.
Action taken: NONE. BlueDental's own design (R-1053, owner 2026-10-27, "cách 1"):
- One block per group (Bệnh nhân, Lịch hẹn, CSKH, Nhân viên), each with a count and at most 5 rows.
- A Lịch hẹn row opens the patient's appointment tab.
- The CSKH hint names only the customer, not "nội dung".
See docs/clone/components.md § Global Search Modal.

## Hồ sơ bệnh nhân — Nhiều hồ sơ dùng chung một số điện thoại (F-82, R-1057, 2026-10-28, BA P2710_02)

UNKNOWN_REFERENCE_BEHAVIOR

Page: dialog Tạo / Chỉnh sửa hồ sơ (ô Điện thoại) và `/patient/:id?tab=profile` (khối "Người dùng chung SĐT", thẻ người giám hộ)
Control: badge "N hồ sơ" / "N giám hộ", danh sách "Những người đang dùng số điện thoại này", khối "Liên kết người dùng chung SĐT", nút + "Thêm người dùng chung số điện thoại", chevron › trên thẻ thành viên và thẻ người giám hộ
Reason: tính năng riêng của BlueDental theo `P2710_02.drawio`. Bản gốc không có nên không có gì để quan sát. Các quyết định đã chốt nằm ở `docs/testing/features/patient-shared-phone.md`. Mock và ghi chú BA không nói những điểm dưới đây.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
- Danh sách tự mở khi kết quả về. Esc hoặc bấm ra ngoài thì đóng; bấm badge thì mở lại. Mở từ nút + ở tab Hồ sơ thì danh sách đóng sẵn, vì người dùng đã chọn "người dùng chung" rồi.
- Chữ không có trong mock:
  - badge "N giám hộ" khi số chỉ khớp người giám hộ;
  - "Hồ sơ này dùng chung số này" ở chân danh sách khi sửa hồ sơ;
  - "Chọn quan hệ để lưu." dưới khối liên kết;
  - "Chưa có hồ sơ nào khác dùng số này." khi khối Người dùng chung SĐT trống.
- Nhãn "… của …" của mỗi người: lấy quan hệ với Chủ số trước, không có thì lấy quan hệ với người khác cùng số. Nguồn là cả bảng quan hệ lẫn khai báo người giám hộ đã gắn hồ sơ. Tên trong nhãn là tên gọi (chữ cuối của họ tên), như mock ("Con của Hùng").
- "của …" luôn có sẵn một người: hồ sơ đang xem nếu mở từ nút +, không thì Chủ số (nếu đủ điều kiện), không nữa thì người đầu tiên đủ điều kiện. Đổi quan hệ làm người đang chọn không còn đủ điều kiện thì chuyển sang người khác theo cùng thứ tự đó.
- "Khám gần nhất" là cùng số liệu với cột "Lần khám gần nhất" của trang Bệnh nhân.
- Dòng trên trang chi tiết hiện tuổi (năm nay − năm sinh); dòng trong danh sách của dialog hiện giới tính + ngày sinh, như mock.
- Trùng tên cũng bỏ qua khoảng trắng thừa (cùng với hoa thường; dấu vẫn tính).
- Người giám hộ được nhận diện theo CCCD (bỏ khoảng trắng, không phân biệt hoa thường). CCCD đã thuộc một hồ sơ khác trong chi nhánh thì dòng giám hộ VẪN hiện; chọn rồi Lưu thì bị từ chối `0012` (BA: "CCCD đã tồn tại thì báo lỗi"). Người giám hộ đã được tạo hồ sơ từ dòng này thì có `LinkedPatientId` nên không hiện nữa. Chỉ tìm trong 50 hồ sơ mới nhất có người giám hộ dùng số đó.
- Thông tin chép từ người giám hộ sang form: họ tên, CCCD, ngày sinh, giới tính, email, nghề nghiệp, địa chỉ (lấy địa chỉ bệnh nhân nếu người giám hộ "cùng địa chỉ"). Không chép ngày/nơi cấp CCCD.
- Liên kết ghi đè quan hệ đã khai giữa hai người đó trong tab Mối quan hệ (một cặp chỉ giữ một dòng).
- Nút + cần quyền `patient.create`, và bị ẩn với tài khoản bị "Ẩn số điện thoại" hoặc hồ sơ chưa có số.
- Chevron › mở trang chi tiết ở tab mặc định của trang (Chẩn đoán & Tư vấn), không nhảy thẳng tới tab Hồ sơ.
- Tổng dư nợ cả nhóm cộng cả chính hồ sơ đang xem. Không có quyền "Chi phí › Xem" thì tiền hiện `*********`, cùng dấu che với trang Bệnh nhân.
- Sửa hồ sơ, giữ nguyên số nhưng đổi tên: vẫn kiểm trùng tên với người khác cùng số (`0035`).
- Một số, nhiều cách gõ: số Việt Nam thiếu số 0 (9–10 chữ số) hoặc có `84` / `+84` / `0084` phía trước được hiểu là cùng một số và lưu dạng `0…`; số nước ngoài lưu dạng E.164 (`+61…`), gõ `0061 …` cũng vậy. Số nước ngoài gõ kèm số 0 đầu của quốc gia đó (`0` + số quốc gia) KHÔNG được coi là cùng số. Hàng lưu trước R-1057 thiếu 0 hoặc có 84 vẫn được tìm ra, không sửa dữ liệu cũ.
- Ở tab Hồ sơ, khối Người giám hộ đứng trên khối Người dùng chung SĐT (như mock). Tiêu đề khối giữ chữ thường như các khối khác của tab, mock viết hoa "NGƯỜI DÙNG CHUNG SĐT".

## P2910_02 — In phiếu thu ký tay & chữ ký kế toán (F-84, R-1081, 2026-10-29, BA P2910_02)

UNKNOWN_REFERENCE_BEHAVIOR

Page: `/billing/receipts/:id` (panel Trạng thái, stepper, PHIẾU THU), iPad `/sign`, `/invoice-request/:token`
Control: nút "In phiếu thu" + popup xác nhận, "Hủy phiên & sửa phiếu", radio Hình thức ký số (Ký điện tử / Token điện tử / Ký tay trực tiếp), khung vẽ / tải ảnh chữ ký kế toán, "Dùng chữ ký này", log phiếu thu
Reason: tính năng riêng của BlueDental theo `P2910_02.drawio`. Bản gốc không có nên không có gì để quan sát. Các quyết định đã chốt nằm ở `docs/testing/features/receipt-paper-sign.md`. Mock và ghi chú BA không nói những điểm dưới đây.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
- iPad hiện màn "đã in phiếu" 30 giây rồi về màn chờ, giống màn "Đã xuất phiếu thu".
- In phiếu thu lần nữa: giữ giờ in và thu ngân của lần đầu, không ghi thêm dòng log; vẫn in lại bản nháp.
- "Hủy phiên & sửa phiếu" và sửa phiếu (PUT) đều lấy phiếu về trạng thái chưa in giấy và ghi log "Lấy lại" (`PaperTakenBack`). Sau đó có thể gửi iPad lại hoặc in lại.
- Khách ký giấy: "lúc khách ký" = giờ in phiếu (không có cách nào biết giờ khách ký thật trên giấy).
- Hình thức ký số chọn sẵn Ký điện tử (mock tô sẵn ô này).
- Chữ ký điện tử thuộc từng tài khoản, không theo chi nhánh. Đổi chữ ký thì thay chỗ cũ; phiếu đã xuất giữ ảnh cũ vì đã in vào PDF, log ghi lúc lưu chữ ký.
- Ảnh tải lên: chọn được ảnh ≤ 2 MB, trình duyệt thu về khung 600 × 200 PNG; server chặn ở 200 KB (`0118`).
- Log phiếu thu: chỉ có API (`GET receipt-signing/{id}/log`, quyền Payment.Read), chưa có màn hình xem. Log chỉ lưu id + thời gian, tên người đọc lúc xem, không lưu PHI. Phiếu đã hủy (xoá mềm) vẫn đọc được log.
- Log gồm 4 loại dòng: In để ký giấy, Lấy lại, Xuất, Hủy. In bản nháp không ghi như một file vì không lưu file nào.
- "Mã hoá hết": mọi PDF/A đã xuất đều mã hoá AES-256-GCM (đã có từ P2610 phase 5), chữ ký khách và kế toán cũng lưu mã hoá. Bản nháp in không lưu nên không cần mã hoá.
- Token điện tử vẫn khoá (phase 7, `0113`).
- Log chống sửa (R-1082, chủ dự án đồng ý cách đề xuất, chỉ làm ở BE):
  - Mỗi dòng log có số thứ tự trong phiếu và con dấu HMAC-SHA256 nối với dòng trước. Khoá HMAC suy ra từ `RECEIPT_VAULT_KEY` bằng HKDF.
  - API log trả thêm `intact`, `unsealedCount` và `verified` cho từng dòng.
  - Trigger PostgreSQL từ chối mọi UPDATE / DELETE / TRUNCATE trên `bd_payment_receipt_logs`.
  - Dòng ghi trước R-1082 (chỉ có ở develop / staging / local) được đánh số theo thời gian và để nguyên không dấu. Chúng chỉ được nằm trước dòng có dấu đầu tiên.
  - Chưa mã hoá theo cột, vì log chỉ có id + thời gian. Mã hoá ổ đĩa và backup để sau.
  - Chưa có màn hình báo log bị sửa.

## P2910_03 — Quy trình Labo mới (F-85, R-1083, 2026-10-30, BA P2910_03)

UNKNOWN_REFERENCE_BEHAVIOR

Page: hồ sơ bệnh nhân → tab Labo, popup Labo 3 bước (Đặt hàng / Nhận hàng & kiểm tra / Bảo hành), LỊCH SỬ ĐIỀU TRỊ, phiếu điều trị → cột Phiếu Labo, `/labo/mau-labo`
Control: Hủy phiếu (tab 1), Chi phí phát sinh, Thời hạn bảo hành, khoá ô Hoàn thành công đoạn, thao tác ở dòng Bảo hành, tên phòng khám trên thẻ, Lần BH
Reason: quy trình riêng của BlueDental theo `P2910_03.drawio`, bản gốc vẫn dùng phiếu Labo cũ nên không có gì để quan sát. Các quyết định chủ dự án đã chốt nằm ở `docs/testing/features/labo-workflow.md`. Mock, ghi chú BA và sơ đồ trạng thái không nói những điểm dưới đây.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
1. Nháp → Đã hủy: sơ đồ trạng thái không có mũi tên này, nhưng footer tab Đặt hàng có "Hủy phiếu". Phiếu Nháp bấm Hủy phiếu vẫn sang Đã hủy và ở lại danh sách; icon xoá ở danh sách thì xoá mềm phiếu Nháp (chỉ Nháp, `Labo:0030`).
2. Chi phí phát sinh: chỉ hiện "0 đ", ô xám disabled, không lưu.
3. Ngày hết hạn bảo hành = ngày bắt đầu + N tháng (cùng ngày của tháng đích; ngày 31 rơi vào tháng ngắn thì lùi về ngày cuối tháng).
4. Phiếu tạo từ tab Labo (không gắn công đoạn) khoá ô Hoàn thành của mọi công đoạn cùng dịch vụ có ngày điều trị từ ngày tạo phiếu trở đi.
5. Phiếu ở Bảo hành không có thao tác thêm trên danh sách (BA chưa vẽ). Kích hoạt thêm răng: Xem → tab Bảo hành.
6. Tên phòng khám trên thẻ bảo hành xem trước lấy từ thông tin chi nhánh, không viết cứng "Nha Khoa Đức Hạnh Premium".
7. Lần BH luôn 0 cho tới đợt Tiếp nhận bảo hành.
8. Mẫu Giao Trễ / Mẫu Chưa Nhận ở `/labo` chia theo ngày: hạn giao trước hôm nay là trễ, hạn hôm nay vẫn là chưa nhận (chủ dự án chốt 2026-10-30). Nháp và Đã hủy chỉ hiện ở Tất cả.
9. Dữ liệu cũ: phiếu Hoàn thành cũ có mọi răng Đạt, ngày Đạt = ngày nhận (hoặc ngày sửa cuối); phiếu đã nhận cũ có lần nhận 1. Phiếu con cũ (Làm tiếp công đoạn / Bảo hành) vẫn xem được, không tạo mới.

## P3110 — Labo + Bảo hành (F-86, 2026-10-31, BA P3110)

UNKNOWN_REFERENCE_BEHAVIOR

Page: popup Labo bước 3 Bảo hành (Kích hoạt bảo hành từng răng)
Control: Ảnh thẻ bảo hành Mặt trước / Mặt sau (REQ-E1), panel Thông tin thẻ / Lịch sử (REQ-E2)
Reason: quy trình riêng của BlueDental theo `P3110.drawio`; bản gốc không có ảnh thẻ bảo hành nên không có gì để quan sát. Kế hoạch + quyết định: `docs/wip/p3110-labo-warranty-plan.md`.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
1. Ảnh thẻ chỉ gửi cùng lúc bấm "Kích hoạt bảo hành"; răng đã kích hoạt **chưa** thêm / thay / xoá ảnh thẻ được (BA chỉ vẽ ô ảnh trong form kích hoạt). Ảnh đã lưu xem lại ở cột "Ảnh thẻ" của bảng thẻ (bấm để phóng to).
2. Mỗi mặt một ảnh; định dạng và giới hạn dung lượng như ảnh hồ sơ (`validateImageFile`).
3. Ảnh thẻ không lẫn vào ảnh phiếu Labo (dải ảnh Đặt hàng, popup chi tiết, nút hồ sơ ở danh sách).
4. P2910_03 mục 6 (tên phòng khám trên thẻ xem trước) không còn áp dụng: REQ-E2 bỏ panel Thông tin thẻ.

UNKNOWN_REFERENCE_BEHAVIOR

Page: phiếu điều trị — tab Bảo hành; Chi tiết phiếu — tab TIẾP TỤC BẢO HÀNH (P3110 B/F)
Control: Bảo hành dịch vụ (kích hoạt thẻ nha khoa), Thẻ bảo hành áp dụng, Dịch vụ bảo hành · Labo, cột Bảo hành của bảng dịch vụ
Reason: tính năng riêng của BlueDental theo `P3110.drawio`; bản gốc không có tab này. Giả định G16–G25 ở `docs/wip/p3110-labo-warranty-plan.md` §4, tóm tắt ở `docs/testing/features/plan-warranty.md`.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
1. (G23) Công đoạn bảo hành chỉ mở được khi dòng còn ít nhất một thẻ hợp lệ (thẻ nha khoa `EndDate ≥ hôm nay` hoặc răng Labo đã kích hoạt còn hạn). Trước P3110 dùng số ngày bảo hành của danh mục tính từ ngày điều trị — dòng chưa kích hoạt thẻ nay **không** tạo công đoạn bảo hành được nữa.
2. (G16) Ngày hoàn thành của dòng = ngày điều trị muộn nhất của các công đoạn thường đã hoàn thành; dòng hoàn thành tay lấy ngày sửa cuối. Ngày bắt đầu thẻ không được trước ngày này.
3. (G18–G20) Bảng tình trạng / thẻ không phân trang; thời hạn ghi theo chip đã chọn ("1 năm", "6 tháng"), thẻ "Theo danh mục" ghi "{n} ngày"; dòng phụ sự kiện kích hoạt = `BS. {bác sĩ} · {thời hạn}`.
4. (G21) Ô thẻ bên trái ghi "Nha khoa" (m415 vẽ "Dịch vụ").
5. (G22) "Bác sĩ hỗ trợ" = trường nhân sự thứ hai đã có trên form công đoạn.
6. (G24) Popup "Tạo bảo hành" cũ bị bỏ: nút "Bảo hành dịch vụ" ở lịch sử và icon bảo hành ở bảng điều trị của hồ sơ đều sang tab Bảo hành của phiếu.
7. (G25) Dropdown Labo: dòng 1 nhà cung cấp, dòng 2 `{vật liệu} R.. · Hạn ..`.
8. Chip cột Bảo hành ghi "Nha khoa · Đã kích hoạt" (không ghi số thẻ; m390 vẽ "Nha khoa 2 thẻ").
9. (G6) Thẻ nha khoa chưa huỷ / sửa được sau khi kích hoạt.

UNKNOWN_REFERENCE_BEHAVIOR

Page: bảng dịch vụ phiếu điều trị, LỊCH SỬ ĐIỀU TRỊ, popup Labo bước 1 Đặt hàng / bước 2 Nhận hàng & kiểm tra (P3110 A/C/D)
Control: "Xem tất cả ›", Dùng chung thông số, nhóm Lỗi theo răng, Trả hàng bị lỗi / Trả toàn bộ
Reason: tính năng riêng của BlueDental theo `P3110.drawio`. Bảng đầy đủ G1–G15 ở `docs/wip/p3110-labo-warranty-plan.md` §4.
Action taken: NONE trên production. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
1. (G1) "Xem tất cả ›" mở tab Labo của hồ sơ bệnh nhân trong tab trình duyệt mới.
2. (G2/G8) Dùng chung: thông số và ảnh của dòng chung gắn cho mọi răng; phiếu cũ hiện thông số cấp phiếu cho mọi răng.
3. (G7) Nút "Trả hàng bị lỗi" màu tím theo note BA, dù m306/m307 vẽ đỏ.
4. (G9–G13) Thu gọn nhóm Lỗi chỉ ẩn phần nhập; "Không đạt n/n → trả toàn bộ" chỉ khi mọi răng của phiếu Lỗi; răng Đạt lần trước khoá `Đạt lần k · chờ lắp / đã lắp dd/mm`; Trả toàn bộ mở lại mọi răng; "Đã trả: n lần" tính luôn lần sắp bấm.
5. (G14/G15) Ô màu cạnh "Răng N" là chip ngà cố định; lần kiểm tra sau điền sẵn mô tả lần trả gần nhất, không điền sẵn ảnh.

UNKNOWN_REFERENCE_BEHAVIOR

Page: phiếu điều trị — Chi tiết phiếu / LỊCH SỬ ĐIỀU TRỊ; tab Bảo hành (F-88, BA 2026-11-02)
Control: Hoàn thành / Tạo Labo trên công đoạn có Ngày điều trị cũ hơn; "Xóa công đoạn"; "Bảo hành dịch vụ" khi Labo chưa xong
Reason: quy tắc riêng của BlueDental theo BA (chat 2026-11-02). Bản gốc gộp bảo hành Labo vào trạng thái dịch vụ — BlueDental cố ý tách (xem `pages/labo.md` §Deliberate divergences). Tài liệu: `docs/testing/features/labo-workflow.md` §F-88.
Action taken: NONE trên production. BA đã chốt: khoá theo ngày điều trị mới nhất **trong một dòng dịch vụ** (không theo răng); dòng cũ vẫn Tải ảnh / sửa Nội dung / Ghi chú; ngày quá khứ vẫn nhập được; admin được xoá dòng tạo nhầm. Mặc định BlueDental tự chọn, **chưa có xác nhận của BA / chủ dự án**:
1. Dòng bị khoá ẩn "Tạo Labo" (server cũng chặn `Treatment:0063`).
2. Nhiều dòng cùng ngày mới nhất: đều mở.
3. Dòng đã được "Tiếp tục" (superseded) vẫn tính vào ngày mới nhất.
4. Công đoạn bảo hành Labo không khoá và không bị khoá.
5. "Xóa công đoạn" = quyền mới "Công đoạn › Xóa", chỉ admin; răng trả về công đoạn trước, dòng dịch vụ tính lại; chặn khi còn phiếu Labo chưa huỷ (`0064`) hoặc khi đã có công đoạn tiếp nối / bảo hành dựa trên nó (`0065`); ảnh giữ lại trong Hình ảnh của bệnh nhân.

UNKNOWN_REFERENCE_BEHAVIOR

Page: hồ sơ bệnh nhân → thẻ LỊCH HẸN GẦN NHẤT → Bác sĩ chỉ định (F-99, BA 2026-12-01)
Control: Bác sĩ chỉ định and the booking dialogs that fill it in
Reason: a BlueDental feature requested by the BA, with no counterpart observed on the reference. Spec: `docs/testing/features/patient-designated-dentist.md`.
Action taken: NONE on production. BlueDental's own defaults, **not yet confirmed by the BA or the project owner**:
1. When another doctor stands in for the designated one, the designation is NOT updated automatically. It stays until someone changes it on the card.
2. The Labo booking dialog keeps the Labo order's dentist and does not use the designated one.
3. Lịch tạm and editing an existing booking are not filled in.

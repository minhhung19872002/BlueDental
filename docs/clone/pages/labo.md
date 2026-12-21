# Labo — /labo

Reference: `https://app.nfcdental.com/labo/mau-labo?branchId=<id>`
Observed: 2026-08-27 (read-only session; no production record was created, edited or deleted)
Screenshots + extracted bundles: `reference-private/survey-labo/`

Every fact below is either seen in the running page or read out of the shipped
client bundle (`_next/static/chunks/fdc1fdcd4a190d4f.js`, which holds all six
Labo sub-pages, plus `2678e47ff7b8593c.js` for the tab table and
`371d50d53d0310c9.js` for the print sheet). Where a behaviour could only be
proven by mutating production it is marked `UNKNOWN_REFERENCE_BEHAVIOR`.

---

## 1. Route & shell

`/labo` redirects to `/labo/mau-labo`. Six sub-routes, each its own URL:

| # | id | Label | Permission subject |
|---|----|-------|--------------------|
| 1 | `mau-labo` | Mẫu Labo | `laboTemplate` |
| 2 | `supplier` | Nhà cung cấp Labo | `laboSupplier` |
| 3 | `bite` | Khớp cắn Labo | `laboBite` |
| 4 | `finish-line` | Đường hoàn tất | `laboFinishLine` |
| 5 | `nhip` | Kiểu nhịp Labo | `laboRhythm` |
| 6 | `service-material` | Dịch vụ - vật liệu | `laboMaterial` |

- A tab is rendered **only** when `can(policySubject, "read")`. Tabs are not
  disabled — they are absent.
- Each tab link carries the **whole current query string** forward, so
  `branchId` and the date-mode params survive a tab switch.
- Tab bar: `border-b #DCE3EE`, white, `px-5`; tab `px-4 py-3.5`, `13.5px`,
  `font-medium`; active = `bg #E7F0FB`, `text #2671D8`, `font-semibold`, plus a
  2px bottom bar `#2671D8` with rounded top corners. Row scrolls horizontally.

---

## 2. `/labo/mau-labo` — Mẫu Labo

The reference has **no create button on this screen.** Labo orders are created
from the patient's Labo tab / treatment plan. This screen lists, filters,
exports, and lets you open one order to change its status and attach photos.

### 2.1 Toolbar

Left: `Ngày | Tuần | Tháng` segmented switch + period control.
Right: `Xuất Excel` — rendered only when `can("laboTemplate","export")`.

The period control has two states:

- **No mode chosen** (default): a single disabled button reading
  `Chọn thời gian`, no date filter is sent.
- **A mode chosen**: replaced by a stepper — `‹` · `<calendar icon> label` · `›`.
  Labels: `27/08/2026` (day), the week range (week), `08/2026` (month).
  Arrow aria-labels: `Ngày trước`/`Ngày kế tiếp`, `Tuần …`, `Tháng …`.

Mode + anchor live in the URL, namespaced by tab id:
`?mau-labo_dateMode=day&mau-labo_date=2026-08-27`.
Page and page size use the same `mau-labo_`-prefixed convention.

### 2.2 Status filter tabs

| Tab | value | sent as |
|-----|-------|---------|
| Tất Cả Mẫu | `all` | *(no `status` param)* |
| Mẫu Chưa Nhận | `chua-nhan` | `status=created` |
| Mẫu Giao Trễ | `giao-tre` | `status=lateDelivery` |
| Mẫu Đã Nhận Hàng | `da-nhan` | `status=delivered` |

Clicked for real on staging (2026-09-24, bodies in
`reference-private/survey/staging/labo-filter-*-2026-09-24.json`): each tab
is an exact status match and nothing more. Of 24 orders, `created` returned
14 — including ones whose `estimatedDeliveryDate` lay months in the past, so
no date rule moves a row to "giao trễ" — `lateDelivery` returned 0 and
`delivered` 3; `canceled` and `replaced` orders show under Tất Cả Mẫu only.
BlueDental maps its `sampleFilter` onto the same statuses (R-530).

Beside them, two 240px comboboxes:

- **Chọn khách hàng** — server-searched, paged (`hasNext`), clearable, search
  icon; option label is `[<patientCode>] - <name>`; sends `patientId`.
- **Chọn bác sĩ** — clearable; sends `staffId`.

Both use the floating-label outlined field: the placeholder rises into the
border as a legend when the field is focused or filled, and the dropdown has
its own `Tìm kiếm` box at the top.

### 2.3 List request

```
GET /api/v1/orders
  ?page=1&perPage=20
  &branchId=<id>
  &orderBy=createdAt:desc            # availableOrderBy: createdAt, updatedAt, estimatedDeliveryDate
  [&status=created|lateDelivery|delivered]
  [&patientId=<id>] [&staffId=<id>]
  [&startTime=<iso>&toTime=<iso>]
```

Date-range construction (exactly as the bundle builds it):

| mode | startTime | toTime |
|------|-----------|--------|
| day | the anchor date, `toISOString()` | the **same** value |
| week | start of week | end of week (`23:59:59.999` local) |
| month | 1st of month, local midnight | last day of month, local midnight |

Day mode really does send an identical `startTime` and `toTime`; month mode
really does end at the last day's midnight rather than its end. Both are
reference quirks, not transcription mistakes.

### 2.4 Table — 11 columns (re-surveyed on staging, 2026-09-23)

`min-width: 1400px`; the `Thao tác` column is sticky to the right (width 80,
centred) and cannot be hidden. Column settings are disabled on this table.

The first survey (2026-08-27) counted nine columns and a view-only action cell.
Staging on 2026-09-23 shows **eleven**: a leading `Mã phiếu labo` and a
`Phiếu điều trị` column, and three row buttons instead of one.

| # | Header | minWidth | Content |
|---|--------|----------|---------|
| 0 | Mã phiếu labo | 160 | `code` (`LABO_DTS53`), plain text |
| 1 | Nhà cung cấp / Ngày tạo | 180 | `labo.name` (medium, `#1B2A41`) over `createdAt` as `DD/MM/YYYY` (12px, muted) |
| 2 | Tên khách hàng | 200 | `[code] - name`, a link to the patient, primary colour, underline on hover |
| 2b | Phiếu điều trị | 160 | `treatmentPlan.code`, a link to the plan |
| 3 | Ngày gửi / Tình trạng mẫu | 200 | `createdAt` as `DD/MM/YYYY HH:mm` over the **sample** status badge |
| 4 | Ngày giao / Trạng thái Labo | 200 | `estimatedDeliveryDate` as `DD/MM/YYYY HH:mm` over the **labo** status badge |
| 5 | Bác sĩ chỉ định | 160 | `staff.name` |
| 6 | Vật liệu | 140 | `material.name` |
| 7 | Răng | 120 | `toothContents[]` joined, run through the FDI display formatter |
| 8 | File phòng khám gửi về | 200 | A folder button, gold `#F5C518` (filled, stroke 1.5, size 24), disabled when the order has no images; opens a lightbox gallery over `order.images[]` |
| 9 | Thao tác | 80 | Three icon buttons, no edit and no delete: an eye **"Xem"** (the detail modal of §2.6), a plus **"Tiếp tục công đoạn"** (the child dialog of §2.9, `type: continue`) and a shield **"Bảo hành"** (§2.9, `type: warranty`). The plus is **hidden when `treatmentService.status === "done"`** — a labo order on a finished treatment line cannot be continued; the eye and the shield stay. Checked against the 20 staging rows on 2026-09-24: every row without the plus has a `done` line, every row with it has not. The bundle's exact rule (read on 2026-09-24, same on the patient's Labo tab): eye always; when `can("treatmentLabo","create")` the shield is always rendered and the plus only while `!isTreatmentServiceDone(order)` — the order's own `status` / `statusClinic` never enter it (a "Đã huỷ" order keeps all three) and no button is ever disabled |

Note: "Ngày gửi" is `createdAt`, not a separate sent-date field.

Local (BA 2026-12-21, R-1394): the folder column's title reads **File** (76px,
just the folder), Răng is 180px so eight teeth sit on one line, and the cells
are back to the ordinary 13px table text (R-1232's 15px bold stays only on the
patient's Labo tab). The ten columns fill the 1489px card at 1600px with no
horizontal scroll, so the sticky Thao tác no longer covers the folder.

Empty state: `Không có dữ liệu`.
Pagination: page sizes 5 / 10 / 20 (default) / 25 / 50 / 100; footer reads
`Hiển thị <from>–<to> trên <count> mẫu labo`; `Trước` / page numbers / `Sau`.

### 2.5 The two status dimensions

The reference tracks **two** independent statuses over the same ten codes.

| code | `status` → Trạng thái Labo | `statusClinic` → Tình trạng mẫu |
|------|---------------------------|--------------------------------|
| `created` | Đơn hàng mới | Mẫu mới |
| `received` | Đã nhận | Đã nhận |
| `processing` | Đang xử lý | Đang xử lý |
| `completed` | Hoàn thành | Đã hoàn thành |
| `delivered` | Đã nhận hàng | Đã giao |
| `canceled` | Đã huỷ | Đã huỷ |
| `guarantee` | Bảo hành | Bảo hành |
| `continue` | Tiếp tục công đoạn | Tiếp tục công đoạn |
| `lateDelivery` | Giao trễ | Giao trễ |
| `replaced` | Đã thay thế | Đã thay thế |

Badge tone (the two columns use **different** rules):

| column | red | green | grey |
|--------|-----|-------|------|
| Tình trạng mẫu (`statusClinic`) | guarantee, replaced, canceled | completed, delivered, continue, lateDelivery | the rest |
| Trạng thái Labo (`status`) | canceled, guarantee | created, received, completed | the rest |

Badge palette: red `bg #FCE9EC / text #E5484D`, green `bg #E6F4EA / text
#1F9254`, grey `bg #F0F2F5 / text #1B2A41`.

Both default to `created` when the field is null.

### 2.6 Order detail modal — "Thông tin chung"

Opened by the row's view action. Size `md`, header has a bottom rule.
Section headings are 16px, semibold, **uppercase**, `#1B2A41`. Each row is a
label/value pair with a fixed 140px label column at 14px.

Two-column grid of four blocks:

1. **Thông tin chung** — Bác sĩ chỉ định · Khách hàng · Ngày sinh
2. **Thông tin labo** — Nhà cung cấp · Ngày gửi · Ngày nhận dự kiến
3. **Thông số labo** — Vật liệu · Đường hoàn tất · Khớp cắn · Kiểu nhịp ·
   Chỉ định · Ghi chú
4. **Chi tiết phiếu** — Dịch vụ điều trị · Loại phục hình · Răng · Màu chi tiết
   · Số lượng, then a **Trạng thái** heading and a select

The **Trạng thái** select offers only five of the ten codes:

`created` Đơn hàng mới · `delivered` Đã nhận hàng · `canceled` Đã huỷ ·
`lateDelivery` Giao trễ · `replaced` Đã thay thế

It is disabled unless `can("laboTemplate","update")`.

Below the grid, a photo area: a 110×110 dashed `#2671D8` tile labelled
`Tải ảnh` (`Đang tải` while uploading), then a removable thumbnail grid.
Upload folder `labo/mau-labo`, **max 5 images, max 5 MB each**, `image/*`,
multiple. Files are uploaded first and only then saved with the order.

Footer, right-aligned:

| Button | Style | Gate |
|--------|-------|------|
| In Phiếu Labo | outline, printer icon | always |
| Tạo Lịch Hẹn Mới | secondary, calendar icon | `can("appointment","create")` |
| Lưu | primary, save icon, min-width 100, spinner while saving | `can("laboTemplate","update")` |

Save sends `PUT /v1/orders/{id}` with body `{ status, imageLaboIds }` — **only**
the status and the attachments; nothing else on this screen is editable. Toast
`Cập nhật phiếu Labo thành công`. Full contract in `docs/clone/api.md` §Labo.

**Cancel guard:** choosing `canceled` when the order's current labo status is
not `Đơn hàng mới` is refused client-side with the toast
`Chỉ được huỷ đơn hàng mới`. The check compares the *displayed label*, so it
only passes for an order still in `created`.

"Tạo Lịch Hẹn Mới" opens the schedule modal pre-filled with the order's
patient (`[code] - name`), its doctor, and now as the start time.

### 2.9 Row dialogs — "Làm tiếp công đoạn" and "Bảo hành" (staging, 2026-09-23/24)

The plus and the shield open the same form the patient tab's child pills open
(`docs/clone/pages/patient-detail.md`, Labo tab), but **without** the three
pills and without the parent-order picker: the row *is* the parent, so the
header opens straight on the locked facts. Title "Làm tiếp công đoạn" or
"Bảo hành", 24px/600, modal 772 wide, radius 16, a single **Lưu** in the footer.

Header, two columns of 40px controls (radius 8, border `#cbd5e1`):

| Field | State | Measured |
|---|---|---|
| Tên khách hàng \* | the patient **picker**, disabled, showing `code - name` | magnifier + chevron kept; the value span is `text-label/50` (rgb 90 107 130 at 50%); trigger bg `#f3f6fa`, border `#cbd5e1`, opacity 1, cursor not-allowed |
| Kế hoạch điều trị \*, Dịch vụ điều trị \*, Số phiếu Labo \*, Số lượng \* | plain inputs, disabled | text rgb(90 107 130) **full strength**, bg `#f3f6fa`, border `#cbd5e1`, opacity 1, height 40 |
| Ngày gửi \* / Giờ gửi \* | prefilled with now | date text rgb(27 42 65); the time field keeps its label **floated on the border** over an `HH:mm` placeholder even when filled |
| Nhà cung cấp \* | picker | required message under it when empty |
| Ngày nhận dự kiến \* / Giờ nhận \* | empty | the time label floats over the `HH:mm` hint from the start — it never drops into the field |

Local (audit 2026-09-24): the date and time pairs post as one stamp each
(`sentAt`, `dueAt`); the reference's `labo.validation.expectedDateTimeAfterSent`
is `Patient:Labo:DueAfterSent` under both due fields, and the server refuses the
same case with `Labo:0013`. Kind and status labels are keyed
(`Patient:Labo:Sample:*`, `Patient:Labo:Status:*`) so the English mode no longer
shows Vietnamese pills.

Body: the radios **Theo vật liệu cũ** / **Thay đổi vật liệu mới**; under the
first, a summary "Dịch vụ hiện tại: …" and "Vật liệu: …" — 24px below the
radios, 16px between the two lines, the value 16px after its bold label
(14px/21px). Then **Răng:** with "Chọn tất cả" reading **words first, box
second** (13px text, the 20×20 box 8px after it) and one chip per tooth
(min-width 36, padding 4px 13px, radius 4, filled in the primary when picked),
12px row gap. Then Màu răng, Đường hoàn tất, Số lượng (locked), Kiểu nhịp,
Khớp cắn, Nội dung, and the Tải ảnh well. Lưu posts the child order exactly
as the patient tab's pill does (`docs/clone/api.md` §Labo, `kind` 2 / 3).

### 2.7 Print sheet — PHIẾU ĐẶT HÀNG LABO

`react-to-print`, document title `phieu-labo-<orderNumber>`, rendered from a
hidden off-screen node. `orderNumber` is derived, not stored:
`LABO_` + the last 8 characters of the id, uppercased.

Header: title, the code, `Ngày D tháng M năm YYYY`, a clinic block
(Phòng khám · Địa chỉ · ĐT · Email, taken from the print-info store) and a
customer block (Mã KH · Khách hàng · Ngày sinh · Bác sĩ chỉ định).

Body, two columns:

- **Thông tin đơn hàng** — Nhà cung cấp · Ngày gửi · Ngày nhận dự kiến
- **Thông số chung** — Lựa chọn dịch vụ · Dịch vụ điều trị · Loại phục hình

Then **Chi tiết phục hình**, itself two columns:

- Vật liệu · Đường hoàn tất · Khớp cắn · Kiểu nhịp
- Số răng · Màu sắc chi tiết · Số lượng · Nội dung chỉ định

Footer: a right-aligned signature block — `Người đặt hàng` / `(Ký xác nhận)` /
64px of space / the name. Missing values print as `—`.

Section headings: 13px, bold, uppercase, `letter-spacing .04em`, 1px bottom
rule `#e2e8f0`. Label/value rows: bold label with a colon, 8px gap.

Two further print titles exist in the locale bundle but are not reachable from
this screen: `PHIẾU TIẾP TỤC CÔNG ĐOẠN LABO` and `PHIẾU BẢO HÀNH LABO`.

### 2.8 Excel export

`Xuất Excel` re-requests the list **without** `page`/`perPage` (all rows, same
filters) and writes file `mau-labo`, sheet `Mẫu Labo`, with **10** columns —
the paired columns split apart, and no file/action column:

Nhà cung cấp · Ngày tạo · Tên khách hàng · Ngày gửi · Tình trạng mẫu ·
Ngày giao · Trạng thái Labo · Bác sĩ chỉ định · Vật liệu · Răng

---

## 3. `/labo/supplier` — Nhà cung cấp Labo

### 3.1 List

```
GET /api/v1/labos/list?branchId=<id>&search=<q>&orderBy=updatedAt:desc&page=1&perPage=20
```

Search is **server-side**, debounced 400 ms, capped at 100 characters, and
resets to page 1. Previous data is kept while refetching.

Row DTO: `id, name, phoneNumber, contactPerson, email, taxCode, address, city,
district, ward, addressFull, code, logoFileId, logoPath, clinicId, branchId,
isDeleted, createdAt/By, updatedAt/By`.

`city`/`district`/`ward` are Vietnamese administrative **codes** as strings
(e.g. `79`, `766`, `27001`); `addressFull` is composed by the server.

### 3.2 Toolbar & table

Search box max-width 320px, placeholder `Tìm kiếm Labo`, search icon.
`Tạo nhà cung cấp` (primary, plus icon) — only when
`can("laboSupplier","create")`, and a branch must be selected.

Table `min-width: 1100px`, actions sticky right, width 70, centred.

| Header | minWidth | Notes |
|--------|----------|-------|
| Tên labo | 240 | muted colour when `isDeleted` |
| Số điện thoại | 160 | `-` when empty |
| Email | 220 | `-` when empty |
| Địa chỉ | 320 | `addressFull` falling back to `address`, else `-` |
| Lần cập nhật cuối | 170 | `DD/MM/YYYY` — **date only** |
| Thao tác | 70 | Chỉnh sửa + Xoá; **both hidden when `isDeleted`** |

Empty state: `Không tìm thấy nhà cung cấp Labo`.
Footer noun: `nhà cung cấp`.

### 3.3 Dialog — Tạo / Sửa nhà cung cấp

Titles: `Tạo nhà cung cấp` / `Sửa nhà cung cấp`. Size `md`, ruled header.

- A 96px round avatar (`bg #D6DCE5`, user glyph when empty) with
  `Tải ảnh lên` / `Thay ảnh`, plus a red `Xóa ảnh` once set.
  Upload: folder `labo/supplier`, **1 image, 5 MB**, type `avatar`.
- Row of 3: **Tên nhà cung cấp\*** · **Email\*** · Số điện thoại
- Row of 2: Người liên hệ · Mã số thuế
- Row of 3: Tỉnh/ Thành phố · Quận/ Huyện · Xã/ Phường — searchable selects
  with a search icon; district disabled until a province is picked, ward until
  a district is; changing a province clears district **and** ward, changing a
  district clears the ward.
- Full width: Địa chỉ (street only — the table's column concatenates the rest)

Validation:

| Field | Rule |
|-------|------|
| name | trim, 2–100, **required** |
| email | trim, valid email (TLD not checked), ≤100, **required** |
| phone | sanitised on input, max 15, numeric input mode, pattern-checked, optional |
| contactPerson | trim, 2–100, optional |
| taxCode | ≤100, optional |
| address | ≤100, optional |
| province/district/ward | optional |

`Lưu` is disabled while busy or while name **or** email is blank — which is why
it is grey on a fresh Create dialog.

Address cascade endpoints:
`GET /api/v1/country/province`,
`GET /api/v1/country/province/{code}/district`,
`GET /api/v1/country/district/{code}/ward`.

### 3.4 Delete

Confirm modal titled `Xác nhận`, body
`Bạn có chắc muốn xoá nhà cung cấp này không?`

Toasts: `Tạo nhà cung cấp labo thành công` · `Cập nhật nhà cung cấp labo thành
công` · `Đã xoá nhà cung cấp labo`; failures use
`Không thể tạo/cập nhật/xoá nhà cung cấp labo`.

---

## 4. `/labo/bite`, `/labo/finish-line`, `/labo/nhip`

These three are **one component** with different parameters, and they are
backed by the shared taxonomy collection — the same one `/taxonomy` uses.

| Route | categoryLabel | `group` | label (lowercase) | subject |
|-------|---------------|---------|-------------------|---------|
| bite | Khớp cắn Labo | `joint` | khớp cắn | `laboBite` |
| finish-line | Đường hoàn tất | `line` | đường hoàn tất | `laboFinishLine` |
| nhip | Kiểu nhịp Labo | `bridge` | kiểu nhịp | `laboRhythm` |

Every string is derived from those two words:

- search placeholder `Tìm kiếm {label}`
- create button `Tạo {label}`
- dialog title `Tạo {label}` / `Sửa {label}`, field label `Tên {label}`
- empty state `Không tìm thấy {categoryLabel lowercased}`

### 4.1 List

```
GET /api/v1/taxonomy/list?group=<group>&branchId=<id>&search=<q>&orderBy=createdAt:desc&page=1&perPage=20
```

Newest first — the `order` field is stored but **not** used to sort this
screen, and there is no drag-reordering here (unlike `/taxonomy`).

### 4.2 Table — 3 columns

`min-width: 600px`, actions sticky right, width 70, centred.

| Header | minWidth |
|--------|----------|
| *(categoryLabel)* | 280 |
| Cập nhật gần nhất | 200 — `DD/MM/YYYY HH:mm`, **with time** |
| Thao tác | 70 — Chỉnh sửa + Xoá |

Footer noun: `mục`.

### 4.3 Dialog

Size `sm`, one required text field, max 100 characters, `Lưu` disabled while
blank. Errors: `Tên phân loại là bắt buộc`,
`Tên phân loại không được vượt quá 100 ký tự`.

Create sends `{ name, group, branchId, order: max(order on page) + 1 }`.
Update sends `{ taxonomyId, name, group, branchId, order: <unchanged> }`.

Delete confirm: title `Xác nhận`, body `Bạn có chắc muốn xoá mục này không?`

---

## 5. `/labo/service-material` — Dịch vụ - vật liệu

Two panes: `grid-cols-[280px_1fr]`, 16px gap. Below the `lg` breakpoint the
left pane collapses into a 300px left drawer opened by a `Chọn nhóm` link
(align-left icon, primary, 13.5px semibold).

### 5.1 Left pane — classification groups

```
GET /api/v1/taxonomy/?group=serviceMaterial&branchId=<id>&orderBy=order:asc&perPage=20&includeCount=true
```

Cursor-paged and **infinite-scrolled** — more load when the scroll position is
within 80px of the bottom. Deleted groups (`isDeleted`) are filtered out
entirely. Groups are then sorted by `order` ascending client-side.

Panel: `rounded-xl`, `border-line`, white, scrolls. A sticky `Thêm Mới` primary
button spans the full width at the top (only with `laboMaterial.create`).
A translucent spinner covers the panel while it loads.

Group row: 36px tall, `rounded-lg`, `px-3`, 13px medium, folder icon + truncated
name. Active row `bg #E7F0FB` / `text #2671D8`; otherwise hover `bg #F6F8FB`.
Pencil and bin icons are `opacity-0` until hover, and pinned visible on the
active row; pencil needs `laboMaterial.update`, bin needs `laboMaterial.delete`.

Clicking the active group **deselects** it and shows all materials again.

Group dialog is the shared category-group modal with the branch field hidden —
two fields, `Tên phân loại*` and `Mức độ ưu tiên` (default `0`). Titles are just
`Tạo` and `Sửa`.

Group delete confirm: `Bạn có chắc muốn xoá nhóm <b>{name}</b> không?`

### 5.2 Right pane — materials

```
GET /api/v1/taxonomy/service-materials/list?branchId=<id>[&taxonomyId=<groupId>]&search=<q>&page=1&perPage=20
```

Search debounced 400 ms, max 100 characters, resets to page 1.

Item DTO: `id, name, alias, taxonomyId, taxonomy { id, name }, taxonomyName,
clinicId, order, isDeleted, createdAt/By, updatedAt/By`.

Toolbar: `Tạo vật liệu` (primary, plus) then a search box, max-width 360px,
placeholder `Tìm kiếm`.

| Header | minWidth | Notes |
|--------|----------|-------|
| Vật liệu | 220 | muted when `isDeleted` |
| Nhóm phân loại | 200 | group name, `-` if the group is gone |
| Cập nhật gần nhất | 180 | `DD/MM/YYYY HH:mm` |
| Thao tác | 70 | sticky right; tooltip'd round icon buttons `Chỉnh sửa` / `Xoá` |

Deleted materials **stay in the table**, greyed and inert:
`bg #F6F8FB opacity-55 pointer-events-none`, with no action buttons.

Empty state: `Không có dữ liệu`. Footer noun: `vật liệu`.

Material dialog: size `sm`, two columns — `Vật liệu*` (max 100) and
`Phân loại dịch vụ*` (searchable select over the groups, pre-filled with the
selected group). `Lưu` needs both. Titles `Tạo vật liệu` / `Sửa vật liệu`.
This one `Lưu` carries no save icon.

Material delete confirm: `Bạn có chắc muốn xoá vật liệu <b>{name}</b> không?`

Toasts: `Tạo dịch vụ vật liệu thành công` · `Cập nhật dịch vụ vật liệu thành
công` · `Đã xoá dịch vụ vật liệu`.

---

## 6. Cross-cutting behaviour

- **Branch scope.** Every request carries `branchId` from the URL. Before any
  create/update the app runs a "a branch must be selected" guard and aborts if
  none is.
- **Permissions** gate tab visibility, the create buttons, the row actions, the
  status select and the save button — per subject, per action
  (`read`/`create`/`update`/`delete`/`export`).
- **Soft delete** is visible, not hidden: suppliers and materials keep their
  rows and lose their buttons. Only service-material *groups* disappear.
- **Search** is always a server round-trip, debounced 400 ms, capped at 100
  characters, and always resets to page 1.
- After any mutation the labo caches **and** the shared select-option cache are
  invalidated, so pickers elsewhere pick the change up.
- Two taxonomy groups exist for labo that this screen never shows:
  `material` (Vật liệu Labo) and `tooth` (Màu răng).

---

## 7. Vocabulary from the locale bundle

Validation messages the order form uses (patient-side, listed here because they
define the field set behind the read-only detail modal):

| Key | VI |
|-----|-----|
| `labo.validation.providerRequired` | Vui lòng chọn nhà cung cấp. |
| `labo.validation.materialRequired` | Vui lòng chọn vật liệu. |
| `labo.validation.doctorRequired` | Vui lòng chọn bác sĩ chỉ định. |
| `labo.validation.serviceRequired` | Vui lòng chọn dịch vụ Labo. |
| `labo.validation.treatmentPlanRequired` | Vui lòng chọn kế hoạch điều trị. |
| `labo.validation.treatmentServiceRequired` | Vui lòng chọn dịch vụ điều trị. |
| `labo.validation.teethRequired` | Vui lòng chọn ít nhất một răng. |
| `labo.validation.toothColorRequired` | Vui lòng nhập màu răng. |
| `labo.validation.quantityRequired` | Vui lòng nhập số lượng. |
| `labo.validation.sentTimeRequired` | Vui lòng chọn giờ gửi. |
| `labo.validation.receiveTimeRequired` | Vui lòng chọn giờ nhận. |
| `labo.validation.expectedDateRequired` | Vui lòng chọn ngày nhận dự kiến. |
| `labo.validation.expectedDateTimeAfterSent` | Ngày và giờ nhận dự kiến phải sau ngày và giờ gửi. |
| `labo.validation.contentMax` | Nội dung không được vượt quá 1000 ký tự. |

Order kinds (`labo.tab.*`): Tất cả · Đơn hàng mới · Tiếp tục công đoạn ·
Bảo hành — matching the local `LaboOrderKind` enum.

English labels exist for the whole `labo.*` namespace and are extracted to
`reference-private/survey-labo/locale-labo-keys.json` for the i18n work.

---

## 8. UNKNOWN_REFERENCE_BEHAVIOR

| # | Page | Control | Reason | Action taken |
|---|------|---------|--------|--------------|
| 1 | mau-labo | Row view action, detail modal with real data | The surveyed branch has zero labo orders; the layout above is read from the bundle, never seen rendered | NONE |
| 2 | mau-labo | The file-gallery lightbox | Needs an order with images | NONE |
| 3 | mau-labo | `Xuất Excel` output | Downloading would be safe but the branch has no rows to export | NONE |
| 4 | mau-labo | What the server does when `status` is set to `replaced`/`lateDelivery` | Would require mutating a production order | NONE |
| 5 | all tabs | Delete behaviour and whether a deleted row can be restored | Deleting is forbidden on the reference | NONE |
| 6 | supplier | Server-side validation messages | Would require submitting the form | NONE |
| 7 | service-material | Whether the group panel supports drag-reordering | Dragging would persist a new order; the group dialog's `Mức độ ưu tiên` field suggests ordering is numeric only | NONE |
| 8 | mau-labo | Whether the order create/edit form lives only on the patient screen | Not opened this session | NONE |
| 9 | plan detail → Chuyển đổi (staging 2026-09-24) | Whether a `delivered` / `replaced` order counts as "finished" for the "đơn labo chưa hoàn tất" guard | Only `created` (blocked) and `canceled` (allowed) were exercised; the other codes need orders in those states | Local treats Received, Completed, Rejected, Replaced as finished |
| 10 | plan detail → Chuyển đổi (staging 2026-09-24) | Whether saving a conversion itself touches `statusClinic` of finished orders | No conversion was saved with a finished order on the line | NONE |
| 11 | plan detail → Chuyển đổi (staging 2026-09-24) | CSS of the "Dịch vụ đang có phiếu Labo…" block and its "Hủy phiếu Labo" button | Only the accessibility snapshot was captured, no computed styles | Local: `tp-btn tp-btn--danger`, 14px/22px text, 12px gap — to measure |

---

## 9. BlueDental implementation

Built 2026-08-27. `/labo/:section` is six real routes, the tab row is
`PageTabBar`, and each tab brings its own screen in
`features/labo/components/`. The page component is the tab row and nothing else.

### Shared chrome

Every Labo table is the catalog chrome the Danh mục and Vật tư screens already
wear — `.bd-cat-body` / `.bd-cat-card` in `src/styles/index.css`, the shared
`DataTable`, `LetterAvatar` rows, group chips, and a pager pinned to the bottom
of the card with `countedTotal`. Labo grew no table style of its own, so a row,
a pinned action column and a footer pager behave the same on every screen.

`countedTotal` moved from `features/taxonomy/` to `utils/` on the way: three
features now count with it, and a feature may not reach into another feature's
folder.

### What each tab does

| Tab | Data | State |
|-----|------|-------|
| Mẫu Labo | `/v1/app/labo-orders` | Period picker, four filters, patient and doctor pickers, Xuất Excel — all applied by the server. No create button, as the reference has none. The three sample filters are exact status filters as on staging — chưa nhận = Draft/Sent/InProgress, giao trễ = LateDelivery only, đã nhận = Received/Completed (R-530); the Excel "Hẹn trả" column is written in the clinic's UTC+7 (R-522) |
| Nhà cung cấp Labo | `/v1/app/labo-suppliers` | Full dialog, server-side search, composed address column |
| Khớp cắn Labo | taxonomy `labo_bite` | Done |
| Đường hoàn tất | taxonomy `labo_finish_line` | Done |
| Kiểu nhịp Labo | taxonomy `labo_rhythm` | Done |
| Dịch vụ - vật liệu | taxonomy `labo_material` + `/v1/app/labo-materials` | Group panel beside the material table, both server-driven |

The three simple catalogs are one component, `LaboCatalogScreen`, parameterised
by the group and the noun — the way the reference builds them. Their rows carry
no priority, so the server's "priority, then newest first" ordering resolves to
newest first, which is the order the reference lists them in.

**Every search on every tab is a server round-trip**, debounced 400 ms, capped
at 100 characters, and resets to page one. Nothing is filtered in the browser:
a client-side filter would only ever search the page already fetched.

### The period picker

`LaboPeriodPicker` has the reference's two states: until a mode is chosen there
is one disabled `Chọn thời gian` button and no date filter is sent; choosing
Ngày / Tuần / Tháng swaps it for a stepper around the period, whose label is the
picker's own input so clicking it opens a calendar.

The window is sent as `fromDate` / `toDate` in whole local days, both inclusive.
This is deliberately **not** the reference's own construction: its day mode
sends an identical `startTime` and `toTime`, and its month mode stops at the
last day's midnight, so both drop part of the range they name. §2.3 records what
the reference does; BlueDental sends the window the label promises.

### Defects this work found and fixed

- `labo-suppliers` and `labo-materials` had no HTTP route at all. ABP's
  conventional controllers do not produce the `api/v1/app/...` prefix the client
  uses, so both tabs were answering 404 to the browser.
- `GetLaboOrderListInput.SampleFilter` was declared but never applied, so the
  four filters above the table did nothing, and `GetStatsAsync` counted by a
  different rule again. Both now read the same two rules.
- `LaboOrder` was missing seven properties that migration `ExpandLaboOrder` had
  already created columns for (`Kind`, the five catalog ids, `AttachmentUrl`).
- `LaboBiteType`, `LaboFinishLine`, `LaboRhythmType`, `LaboSupplier` and
  `LaboMaterial` all carried **no `ClinicBranchId`**, so a row created in one
  branch was visible from every other. The first three are gone, replaced by the
  branch-scoped taxonomy; the other two gained one.
- `LaboMaterial` hung off a supplier and carried a free-text `Category`. The
  reference's item hangs off a classification group and carries only
  `taxonomyId` — its groups are named after labs but are separate records from
  the supplier list, which the differing spellings on the reference prove.
- Every dialog in the app clipped the focus ring under its last field: the modal
  body scrolls and had no bottom padding, so a focused field read as cut in
  half. It now keeps 4px, and the footer gives the same 4px back so nothing
  else moved.
- The supplier logo had columns but no way to fill them. It now uploads to
  MinIO through `POST /v1/app/labo-suppliers/{id}/logo` and is served back
  through the API rather than by a public URL — the shape the staff avatar
  already uses. The record saves first, because a new supplier has no id to
  hang a file off yet.
- The Mẫu Labo table read "—" for the customer, the dentist and the material on
  every row. An order stores ids and the DTO's name fields were never filled, so
  the filters above the table worked — they filter by id — while the columns
  they filter on stayed empty. `LaboAppService` now resolves all four names in
  one read per kind, and the seeded orders point at their supplier and material
  records rather than only carrying a name in free text.

### Deliberate divergences

| Reference | BlueDental | Why |
|-----------|------------|-----|
| Underlined tab row | Pill tabs (`PageTabBar`) | The app switches sub-screens with pills everywhere else |
| Group panel is a bare list under a full-width "Thêm Mới" | The shared `GroupPanel` — title, count, search, "+" | Danh mục and Vật tư use it; a third kind of group panel would be the odd one out. It also gains a server-side group search the reference's panel has not got |
| Rows carry a square initial | No avatar column | Asked for: the reference's Labo tables carry none, and the name reads cleaner without one |
| Logo well is the reference's own | The staff dialog's well — round preview that is itself the picker, "Tải ảnh lên" + "Xóa ảnh" under it | Asked for: one upload affordance across the app beats a second one that only Labo wears |
| Address is province → district → ward | Province → ward | `new-vn-provinces`, which the whole app is already on, is the post-merger two-level division. There is no district level to offer |
| `Bạn có chắc muốn xoá mục này không?` | The row's name in bold, plus "không thể hoàn tác" | The shared `ConfirmDeleteDialog` — and what the reference itself asks on its material and group deletes |
| Tab links carry the whole query string | Links carry only the path | The branch is restored from app state on arrival, so the behaviour matches |
| Ten status codes in two dimensions | `LaboStatus` grown to eight (`LateDelivery = 7`, `Replaced = 8`) so the detail select can offer the reference's five; `statusClinic` is `LaboOrderKind` (New / ContinueStage / Guarantee / **Canceled = 4**) | The reference never edits `statusClinic` by hand — it only ever moves to `canceled` from the Chuyển đổi dialog (§"statusClinic" below), so the kind covers every value the reference actually writes |
| Modal titles 24px | 16px | The app's modal convention (`patient-detail.md` §Labo) |
| Blue accent on chips, tabs and the primary button | The app's indigo | Owner's 2026-09-07 rule for these dialogs |
| `PUT /v1/orders/{id}` `{ status, imageLaboIds }` after separate media uploads | One `PUT /api/v1/app/labo-orders/{id}/detail` as `multipart/form-data` carrying `status`, `keepImageIds[]` and the new `pictures[]` | Same one-request rule as R-315; the pictures are `PatientImage` rows with `LaboOrderId`, read back as `images[]` |
| A magnifier on each chip strip opens a "Tìm dịch vụ" popover | **Vật liệu** only: a search box always shown after the label (R-1062). Lựa chọn dịch vụ has no search | Owner's request 2026-10-28 ("thêm thanh tìm kiếm vật liệu"), in Đặt mới and in the row dialogs' Thay đổi vật liệu mới. The box filters the group's loaded materials blind to case and marks (`matchesSearch`). A choice that is filtered out stays chosen, and the box clears when the group changes |
| Supplier names are plain text; the supplier dialog has no colour | **Màu nhãn** section at the foot of Tạo / Sửa nhà cung cấp: Mặc định (grey `#64748B`), eight presets, a custom `<input type=color>` and a preview badge. The name then reads as a solid badge in that colour — white text, dark on a pale colour — on Nhà cung cấp Labo, Mẫu Labo and the patient's Labo tab (R-1072) | BA request 2026-10-29 ("Thêm lựa chọn màu nhãn… k thì mặc định xám"). Not observed on the reference, nothing to compare against. Stored as `#RRGGBB` upper case on `LaboSupplier.LabelColor`; anything else is 400 / `Labo:0014`. An order that only carries a typed lab name (no `SupplierId`) stays grey |
| A Labo warranty is part of the service: an open one keeps the service line in progress | A Labo-warranty công đoạn never moves the service line, open or closed; "Bảo hành dịch vụ" waits until no Labo order of the line is unfinished (`Treatment:0062`) (F-88, R-1122) | BA 2026-11-02: the lab's warranty is a third party's, a sub-status of the service; the clinic's service warranty is the line's final lock. Found on staging, where an open Labo warranty left a finished line "Đang điều trị" with no "Bảo hành dịch vụ" button |

### Mẫu Labo — the Thao tác column and its three dialogs (2026-09-24)

Built on the working tree over `0b81072` (uncommitted at the time of writing):

- `laboOrderColumns.tsx` renders the eleven columns of §2.4; `LaboRowActions`
  (`order-dialogs/laboOrderCells.tsx`) carries the eye / plus / shield with the
  eye named "Xem" here and "Xem chi tiết" on the patient tab. Since R-531 the
  cell itself applies `canContinueLaboOrder` (`laboApi.ts`) — plus hidden when
  `treatmentServiceStatus === 3` (Done) — so Mẫu Labo and the patient's Labo
  tab share one rule; the containers only decide whether the plus / shield
  handlers exist at all (`useAbility("treatmentLabo").canCreate`).
- The two child dialogs moved from the patient feature to
  `features/labo/components/order-dialogs/` (`LaboChildDialog`, `LaboChildForm`,
  `LaboChildHeader`, `LaboDeliveryFields`, `LaboToothRow`, `LaboMaterialChoice`,
  …), opened through `?laboModal=continue-process|warranty&laboRowId=` by
  `LaboOrderDialogHost`. The patient tab imports them from there.
- `LaboDetailDialog` takes `mode: LaboDetailMode` (`laboDetailMode.ts`):
  `{ variant: "patient" }` or `{ variant: "orders", canUpdate,
  canCreateAppointment }`. On Mẫu Labo it carries `LaboStatusSelect` (five
  options, `disabled` without `canUpdate`), `LaboPictureWell` (tiles from
  `images[]` plus new files; `readOnly` without `canUpdate` keeps the strip but
  drops the Tải ảnh well and the remove corners), "Tạo Lịch Hẹn Mới"
  (`AppointmentEditorModal` prefilled with the row's patient and dentist, only
  with `canCreateAppointment`) and **Lưu** (only with `canUpdate`) through
  `useLaboDetailEditor` (one multipart PUT, toast "Đã lưu phiếu Labo"); the
  cancel guard toasts `Chỉ được huỷ đơn hàng mới` client-side, and
  `LaboOrder.ChangeStatus` refuses the same server-side with
  `BlueDental:Labo:0012`. `LaboDetailFooter` renders "In Phiếu Labo" always and
  **no Đóng** on Mẫu Labo, as staging; the patient tab's variant is read-only
  (no select, no pictures) and ends in Đóng.
- Permission gates, matched to staging's bundle on 2026-09-24 (R-532):
  Xuất Excel = `laboTemplate:export`; plus and shield = `treatmentLabo:create`
  (`LaboOrdersScreen` reads `useAbility("treatmentLabo").canCreate`, not the
  labo ability's create); Tạo Lịch Hẹn Mới = `appointment:create`; select,
  well and Lưu = `laboTemplate:update` (passed down from `LaboPage`). The
  letterhead behind "In Phiếu Labo" comes from `useBranchInfo`, which now
  reads `GET clinic-branches/accessible` (any signed-in user) instead of
  `GET clinic-branches/{id}` (needs `branchManager.read`), so the print button
  is enabled for a labo reader too. `e2e/labo-orders-permissions.spec.ts`
  walks the four leaves on a real restricted dentist.
- `FloatingField` gained `alwaysFloat` for the `HH:mm` time fields;
  `labo-order-dialog.css` holds the locked-field colours, the words-first
  "Chọn tất cả" and the summary spacing of §2.9.

### `statusClinic` — how the reference actually moves it (staging, 2026-09-24)

Written survey on staging (`reference-private/survey/staging/labo-statusclinic-cancel-2026-09-24.json`).
There is no screen that edits "Tình trạng mẫu"; it changes in exactly one place:

- The plan page lists lines with `include=labOrders[id,statusClinic,status]`.
- `POST /api/v1/treatment-services/{id}/cancel` on a line whose order is still
  `created` answers **400** `Dịch vụ có đơn labo chưa hoàn tất, không thể huỷ.`
  (toast; the confirm dialog stays open).
- The Chuyển đổi dialog's left column ends with the block
  "Dịch vụ đang có **phiếu Labo**, vui lòng **hủy phiếu Labo** trước khi thay
  đổi dịch vụ." and a "Hủy phiếu Labo" button; Lưu is disabled meanwhile.
- The button opens "Xác nhận hủy phiếu Labo" (Đóng / Xác nhận; "Tất cả Phiếu
  Labo liên quan sẽ chuyển sang trạng thái 'Hủy'" / "Hành động này không thể
  hoàn tác."). Xác nhận issues
  `PUT /api/v1/orders/{orderId}/update-status {"status":"canceled","statusClinic":"canceled"}`
  per order, no toast; afterwards both pills read "Đã huỷ" and the three
  counters drop the order.

BlueDental (uncommitted, R-527..R-529): `LaboOrderKind.Canceled = 4`,
`LaboOrder.IsUnfinished`, `CancelForServiceChange()`,
`BlueDental:Treatment:0029` on `cancel` / `convert`, `TreatmentServiceDto.labOrders[]`,
`POST /api/v1/app/patient-treatments/{id}/services/{lineId}/cancel-labo-orders`,
`ConvertLaboBlock` in `plan-detail/convert/`. Unknowns 9–11 in §8.

### Still to build

1. **Dịch vụ - vật liệu** — soft-deleted materials staying in the table, greyed
   and inert, the way the reference leaves them.

### Known, not fixed

`FloatingField` passes `onOpenChange` to every child, which React warns about
when the child is a plain `Input`. It predates this work, fires on every dialog
in the app that pairs the two, and the component is shared with the finished
Danh mục screen — so it wants its own change with that screen's suite run
against it.

## 10. P2910_03 — quy trình Labo mới (F-85, R-1083, 2026-10-30)

**BA requirement, not the reference.** BA `P2910_03.drawio` replaces the
Labo order flow in BlueDental; app.nfcdental.com still runs the order
described in §1–§9, so from here on BlueDental deliberately differs from it.
Decisions, statuses, guards, data and tests are in
`docs/testing/features/labo-workflow.md`; assumptions taken without the BA
are in `docs/clone/unknowns.md` (P2910_03).

What in §1–§9 no longer describes BlueDental:

- The hand status select (`LaboStatusSelect`), the detail footer and the
  `PUT {id}/detail` status write are gone. Statuses are Nháp / Đã gửi Labo /
  Chờ kiểm tra / Trả hàng / Hoàn thành / Đã hủy / Bảo hành (+ Hết hạn bảo hành,
  computed); Giao trễ and Replaced are no longer stored.
- The child-order dialogs (Làm tiếp công đoạn, Bảo hành) and their plus /
  shield row actions are gone; old child orders still open read-only.
- Every entry point — tab Labo, "Tạo Labo" on a công đoạn, the plan column,
  the `/labo` eye — opens one 3-step dialog: Đặt hàng / Nhận hàng & kiểm tra /
  Bảo hành.
- `/labo` Mẫu Labo: status pill instead of the select; the sample chips are
  recomputed from the new statuses and the due day (table in the feature
  doc).
- The order form fields, chip strips (Vật liệu search R-1062), supplier label
  colour (R-1072) and print sheet are kept as cloned.

## 11. P1011 — Vật liệu & loại phục hình (F-92, R-1199, 2026-11-11)

**BA requirement, not the reference.** BA `P1011.drawio` reworks §5 and the
F-91 Phiếu yêu cầu. app.nfcdental.com still has the §5 screen.

What in §5 no longer describes BlueDental:

- The tab `/labo/service-material` is named **Vật liệu & loại phục hình**.
- Groups:
  - ~~There are exactly three fixed groups per branch, seeded the first time the
    list is read: `TOAN_SU` Toàn sứ, `HOP_KIM` Hợp kim and `KHAC_TREN_IMPLANT`
    Phục hình khác trên implant.~~ **Superseded by R-1340 (BA, 2026-11-30):** the
    three fixed groups are dropped and no longer seeded. Migration
    `RemoveFixedLaboServicesR1340` soft-deleted the empty ones and turned any
    that held a Vật liệu (even a deleted one) into an ordinary added Dịch vụ
    (`IsSystem = false`, `SubGroup = "DICH_VU"`), so old orders keep the name.
  - ~~There is no "Thêm" button, and no pencil or bin on a group.~~ (P1311 added
    group CRUD — see F-96 below.)
  - Groups made before P1011 stay in the database, because old orders still
    name their materials, but neither the screen nor the slip lists them.
  - The right pane's head shows the group name (its code chip dropped in R-1340) and the
    hint "Vật liệu = dòng trên phiếu · Loại phục hình = cột ô tích trên phiếu".
- Material dialog (kept as a modal; the owner, 2026-11-11):
  - Fields: Mã\*, Tên vật liệu\*, Nhóm vật liệu\* and Trạng thái (Đang dùng /
    Ngừng).
  - Mã is unique within the branch, ignoring case and outer spaces:
    `Labo:0046` when missing, `Labo:0047` "Mã vật liệu {code} đã tồn tại."
  - Materials made before P1011 have no Mã until someone edits them.
  - The F-91 "Có lựa chọn Trên implant" checkbox is gone; the group now decides
    the columns.
- Material table:
  - Columns: Mã (mono) + Vật liệu, Trạng thái, Cập nhật gần nhất, Thao tác.
  - Trạng thái is a switch in the row (`PUT labo-materials/{id}/active`).
  - The search matches Mã as well as the name, on the server.
- Phiếu yêu cầu, Loại phục hình:
  - The three groups sit side by side in three columns.
  - Toàn sứ and Hợp kim each have a plain column and a Trên implant column.
  - Phục hình khác trên implant has one column, and each tick is stored with
    `onImplant: true`.
  - A card shows at most 10 rows and then scrolls (`.rs-rows`).
  - A Ngừng material is not offered on a new slip.
  - An old order keeps the rows of the old group it ticked.
- The Phiếu điều trị column is removed from `/labo`, the patient Labo tab and
  the Excel export (the owner chose to drop it everywhere, 2026-11-11).
- Not built, by decision: "Xem trước trên phiếu", the "Loại phục hình (n)" tab
  and an inline tooth chart in the material screen.

### 11.1 Other suppliers — how the form can grow (proposal, not built)

The BA asks only that the DB can take other suppliers' forms later. Today's
Phiếu yêu cầu is one supplier's form. F-91 took the supplier off the order;
`LaboOrder.SupplierId` is still a nullable column and stays empty on
`layout = 2`.

**Option A — one template per supplier (recommended).**

- `LaboOrder.Layout` already versions the form: 1 = Classic, 2 = RequestSlip.
  A supplier with its own paper form becomes a new layout value.
- `LaboSupplier` gets a `FormLayout` field. The slip picks the supplier again
  and opens that supplier's layout.
- Each layout has its own pieces:
  - an FE step component and print sheet;
  - a BE validator chosen by layout (strategy pattern, CLAUDE.md §15.6).
- The fields every form shares stay as columns: Mã số, dates, dentist, teeth,
  shade, finish lines. A supplier's own extra fields go in a jsonb column
  validated by its layout.
- The material groups get a nullable `LaboSupplierId` (null = the default
  form), and the rules in `LaboMaterialGroups.Accepts` become per layout.
- For: typed data, a print that can match each supplier's paper, a clear test
  per layout, and the hook already exists.
- Against: each new supplier is development work.

**Option B — dynamic form.**

- A `LaboFormTemplate` table holds the supplier, a version and a JSON schema
  of sections, fields and options.
- An order stores its template id, the version and an answers jsonb.
- The FE renders the form from the schema, and the print is generic.
- For: a new supplier needs no code.
- Against:
  - validation, the print and reports over jsonb are generic and weaker;
  - a supplier's paper is hard to match 1:1;
  - it is much more to build now.

**Recommendation:** A. There are only a few suppliers, each one has its own
paper slip to match, and `Layout` is already the switch. Move to B only if
suppliers start to multiply.

**Update 2026-11-11 (F-93, R-1200).** The owner compared A and B and chose a
**hybrid**, which is now built (§12). The fixed Phiếu yêu cầu (layout 2) stays
as typed columns. A supplier's extra questions are added as data, with no code
change. Option A is still the path if a supplier needs its own printed paper.

## 12. F-93 — Mẫu phiếu bổ sung (hybrid of §11.1, R-1200, 2026-11-11)

Owner decisions (2026-11-11):

- **"Chọn mẫu, không cần NCC".** The slip gets a **Mẫu bổ sung** picker. A
  template has no supplier link.
- **"Tab riêng 'Mẫu phiếu'".** A new /labo tab, `/labo/form-template`.
- **"Không in phần riêng".** The print sheet is unchanged; the extra section
  appears on screen only.
- **Picker visibility.** The picker shows only when the branch has at least one
  active template, or when the slip already holds a copy. Otherwise the section
  is hidden and the slip reads exactly as before.

Data:

- **`bd_labo_form_templates`.** Each row has a branch, a Name (≤200 characters,
  unique per branch, ignoring case and outer spaces) and a Description (≤500).
  It also has `IsActive`, a `Version`, and a jsonb list of fields. There are 1–30
  fields.
- **Each field** has:
  - a Key: generated, kept stable across edits, ≤40 characters;
  - a Label: required and unique within the template;
  - a Type: Text ≤500 · LongText ≤4000 · Number · Date · Select · MultiSelect · YesNo;
  - a Bắt buộc flag;
  - Options, for choice fields only: 1–50 of them, each ≤100 characters,
    with no duplicates.
- **`LaboOrder.ExtraForm`** (jsonb) holds a *copy*: the template id, name and
  version, plus each field together with its answer. The order reads back from
  that copy alone, so later edits, a stop or a delete of the template never
  change an order that was already written.

Rules (BE):

- **Saving the same template again** keeps the copy and changes only the
  answers.
- **Picking a different template** takes a fresh copy. It must be active and
  belong to the order's branch, otherwise the save fails with
  `Labo:0057 TemplateUnavailable`.
- **Picking none** clears the section.
- **Answers are cleaned:**
  - blanks are dropped;
  - CRLF line breaks become `\n`;
  - Number is stored in invariant form;
  - Date is stored as yyyy-MM-dd;
  - YesNo is stored as "true" / "false";
  - MultiSelect is stored in the options' order;
  - anything that does not fit its field fails with `Labo:0049`.
- **Lưu nháp** keeps a blank Bắt buộc field. **Tạo phiếu Labo** refuses it with
  `Labo:0048`.
- **Template errors:** `0050` name required · `0051` name taken · `0052` field
  count · `0053` label required · `0054` duplicate label · `0055` options ·
  `0056` type.
- **A Classic (layout 1) order** never keeps an extra section.
- **Permissions:** `Catalogs.*`, the same as Vật liệu Labo and the other Labo
  catalogs. A user who needs the list must hold a catalog read leaf. The
  `laboMaterial` leaf alone does not open it; that bridge gap was already there
  for Vật liệu.

Endpoints, `api/v1/app/labo-form-templates`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | List; filters `ClinicBranchId`, `IsActive`, `Filter` |
| GET | `/{id}` | One template |
| POST | `/` | Create |
| PUT | `/{id}` | Edit |
| PUT | `/{id}/active` | Switch on or off |
| DELETE | `/{id}` | Soft delete |

The order form takes `ExtraFormTemplateId` and `ExtraFormAnswers[]`.

FE:

- `components/form-template/*` holds the table, the dialog with its field rows,
  and the model.
- `request-slip/ExtraFormSection` + `ExtraFieldInput` render "Thông tin bổ
  sung" under the slip. The picker is searchable without accents. A slip that
  is sent is locked and shows its answers read-only.

## 13. F-94 — Mẫu phiếu dựng cả Phiếu yêu cầu (R-1201, 2026-11-11)

The owner widened F-93: "ý ba mở rộng là làm chức năng custom toàn bộ form
đó". Their answers (2026-11-11):

- **"Khối hệ thống khóa".** The slip's own blocks — Thông tin phiếu, Loại phục
  hình, Màu răng, Chỉ định, Đường hoàn tất, Yêu cầu — stay as they are inside.
  A template can only rename them, set their width (1/3, 2/3 or the whole row),
  move them, and hide them. Thông tin phiếu and Chỉ định are always shown.
  Around them a template adds its own titled sections (at most 10), each
  holding fields (at most 30 in the whole template). Kiểm tra, Bảo hành and
  the Excel export are unchanged.
- **"Theo chi nhánh, chọn khi tạo phiếu".** As in F-93: the template belongs to
  a branch and is picked on the slip ("Mẫu phiếu"); there is no supplier link.
- **"In tự sinh theo mẫu".** The print follows the order's layout: the shown
  blocks in order, at their width, under their headings, each section's fields
  printed as «Nhãn: câu trả lời». This replaces F-93's "Không in phần riêng".

Data:

- `LaboFormTemplate.Blocks` (jsonb): an ordered list of `{key, kind, title,
  visible, span}`. Kind: Custom 0, Info 1, Restoration 2, Shade 3, Teeth 4,
  FinishLine 5, Notes 6. Each field gains a `blockKey` naming its section.
- A template written before F-94 has no blocks. It reads as the slip's own
  layout (Info 3, Restoration 2, Teeth 1, Shade 1, FinishLine 2, one untitled
  section `extra` of width 3, Notes 3), with every field in `extra`.
- `LaboOrder.ExtraForm` copies the blocks with the fields, so an order keeps
  the layout it was written with.
- Migration `LaboFormLayoutF94` (needs DbMigrator).

Rules (BE):

- Every system kind appears exactly once; an unknown kind, more than 10
  sections, or two sections sharing a key → `Labo:0058 FormLayoutInvalid`.
- A section with no title → `0059` (data: its 1-based place); a section with
  no field → `0060`. No blocks and no fields → `0052` as before.
- A width is held to 1–3; Info and Teeth are forced shown. A section key must
  match `^[A-Za-z0-9_-]+$`, else a new one is made. A field naming no section
  of the layout is filed under the first section.
- A layout of system blocks only, with no field, is a valid template.
- A block the order's layout hides is not kept: restorations, shade zones,
  finish lines and notes the form sends for it are dropped, and Tạo phiếu Labo
  no longer asks for Loại phục hình (`0044`) or Màu răng (`0034`) when that
  block is hidden.

FE:

- Builder (`form-template/LaboFormBlockRow`, `LaboFormSectionFields`,
  `useTemplateDraft`): one card per block — heading, width, Hiện switch (or
  "Luôn hiện"), up/down arrows, and for a section its fields and Xoá; "Thêm
  mục" adds a section before Yêu cầu. The footer names what still stops Lưu
  ("Khối N chưa có tiêu đề", "Mục … chưa có trường", …).
- Slip: picking a Mẫu phiếu lays the sheet out on a 3-column grid
  (`SlipBlockLayout`); without one the fixed form stays (`LegacySlipLayout`).
- Print: `LaboRequestSlipPrintBody` prints the order's blocks, or the fixed
  sheet when the order holds no layout.

### 13.x R-1202 — kéo thả và xem trước (2026-11-11)

- Builder: blocks and fields drag by their grip (`@dnd-kit`, keyboard too);
  a field may go to another section. The ↑/↓ buttons stay.
- Preview beside the builder: the slip's own parts (Thông tin phiếu, Loại phục
  hình with the branch's groups, Chỉ định, Màu răng, Đường hoàn tất, Yêu cầu,
  and each section as its Thông tin bổ sung card) at their spans on the
  3-column grid, zoomed and inert. Drag a block there to reorder; click it to
  reach its card.
- Modal up to 1600px wide; ≤ 1100px the preview goes under the builder;
  ≤ 640px blocks stack, as on the slip itself.
- Slip with a template and its preview pack blocks without row gaps
  (`useMasonryRows`: 2px grid rows, each block spans its own height + gap),
  so a block sits right under a shorter one; order stays the template's.
  The no-template slip keeps its fixed layout.
- Loại phục hình split (owner): block 2 is the heading only; its cards are
  system blocks AllCeramic 7, Alloy 8, OtherOnImplant 9, each renamed /
  resized / moved / hidden on its own. Default order = the no-template slip:
  Info 3, Restoration 3, AllCeramic 1, OtherOnImplant 1, Teeth 1, Alloy 1,
  Shade 1, FinishLine 1, Notes 3. A layout saved before the split gets the
  three cards right after Restoration with its visibility. Restorations are
  required while any card shows; picks on a hidden card are dropped by the
  server. No migration.
- A new template starts with the system blocks only — no default "Thông tin
  bổ sung" section (owner); Thêm mục adds one. An F-93 template without a
  layout still reads with its section.

## 14. R-1216 — BA feedback on the Phiếu yêu cầu (2026-11-12, develop only)

**BA requirement, not the reference.** BA Huỳnh Văn Định's notes on the
F-91/F-92 slip: "trái để lại như trc chọn dịch vụ → chọn vật liệu", "phải
thêm kiểu nhịp, khớp cắn", "tạo hình cho giống cái răng". Owner decisions
(2026-11-12): exactly 1 Dịch vụ + 1 Vật liệu; drop "Trên implant" entirely;
Kiểu nhịp / Khớp cắn as dropdowns "như cũ"; Màu răng drawn as an incisor
crown. Kept on develop; **not merged to main**.

What in §11–§13 no longer describes BlueDental (develop):

- Loại phục hình:
  - One picker, `RestorationPicker`: the classic Đặt hàng rows
    (`LaboChoiceRow`, three chips + «Xem thêm» popup with recent / search).
    Row 1 Dịch vụ = the three fixed groups of §11 (none since R-1340); row 2 Vật liệu = the
    active materials of that group. Changing Dịch vụ lets go of a material it
    does not offer.
  - The three cards / columns and the "Trên implant" ticks are gone. The
    server takes at most one restoration and never `onImplant`
    (`Labo:0045`); none is still `Labo:0044`.
  - Old orders keep what they saved; their read-back, Xem chi tiết and print
    still say "(trên implant)" where an old tick had it.
- Kiểu nhịp (`labo_rhythm`) and Khớp cắn (`labo_bite`):
  - Two optional single-choice AntD Selects under Đường hoàn tất
    (`SlipSpecSelects`), once per order, copied onto every tooth like the
    rest of the spec. A value of a Danh mục row later removed is still shown.
  - Server keeps an id only if it is a row of that group in this branch;
    anything else is dropped silently. A Mẫu phiếu hiding Đường hoàn tất
    drops them too.
  - Shown on the sent slip, Xem chi tiết (`LaboRequestSlipFacts`) and the
    print sheet.
- Màu răng (`ShadeZoneMap`):
  - An upper central incisor seen from the lip, crown only (220×260 SVG
    path): narrow neck, flaring sides, broad incisal edge. The same path
    clips the 2×3 grid (`--rs-crown: path(...)`), dashed lines split Cổ /
    Thân / Rìa cắn × Gần / Xa, labels stay at the side and under it.
  - Each input carries `data-zone`; per-zone padding centres the code in the
    part of the cell the crown shows (the neck row is narrow).
- Mẫu phiếu (F-94):
  - Block kinds AllCeramic 7 / Alloy 8 / OtherOnImplant 9 are no longer
    system blocks. A layout saved with them folds them back into Loại phục
    hình, one column wide, shown if any card was shown
    (`LaboFormLayout.WithoutCards`). No migration.
  - New default order: Info 3, Restoration 1, Shade 1, Teeth 1, FinishLine 1,
    [Thông tin bổ sung 3], Notes 3. The fixed slip without a template
    (`LegacySlipLayout`) puts Đường hoàn tất (with Kiểu nhịp / Khớp cắn) in
    column 3 under Chỉ định, while a template's default flows it into
    column 1 under Loại phục hình (masonry): accepted difference.
  - The builder's preview draws the same picker and the two Selects.

## 15. P1311 — Phiếu yêu cầu bản 2 (F-96, R-1225, 2026-11-13, develop only)

**BA requirement, not the reference.** BA AnTran's P1311 drawio plus the
mockup "Labo - Phiếu yêu cầu (bản 2 nhập mã số, không kế hoạch nhà cung
cấp)". The owner approved the plan on 2026-11-13. It is kept on develop and
is **not merged to main**. "Chuyển đổi dịch vụ" is postponed while the BA is
still analysing it.

What in §11–§14 no longer describes BlueDental (develop):

- **Mẫu phiếu is hidden.**
  - The tab is hidden on develop as on main, through `HIDDEN_LABO_TABS` in
    `laboTabs.ts`.
  - The slip's Mẫu phiếu bổ sung picker is hidden too, through
    `OFFERS_TEMPLATES` in `useRequestSlipStep.ts`.
  - Code, routes, API and saved templates are kept. The F-93/F-94 UI e2e
    describes are `describe.skip` with a HIDDEN-FORM-TEMPLATE note, and their
    API describes still run.
- **"Vật liệu & loại phục hình" is now "Dịch vụ Labo".**
  - The group panel is titled "Danh mục dịch vụ".
  - "+" (Thêm dịch vụ) adds a Dịch vụ. The server stamps `SubGroup =
    "DICH_VU"` (`LaboMaterialGroups.Added`), never the caller, so the tab can
    tell it apart from a group made before P1011, which stays hidden.
  - An added Dịch vụ can be renamed and given a priority (Chỉnh sửa).
  - Xoá is refused with `Labo:0063` while any Vật liệu is filed under the
    Dịch vụ, a stopped (Ngừng) one included. A deleted one does not count.
  - ~~The three fixed groups stay locked (`Catalogs:0007`, no menu, info icon).~~
    R-1340: there are no fixed groups; every Dịch vụ listed is an added one.
    With none, the panel shows "Chưa có dịch vụ" and the slip "Chưa có dịch vụ nào".
  - This reverses F-92's "no group CRUD".
- **Nhà cung cấp (Labo)\* is required** (`SupplierField`).
  - The send is refused with `Labo:0062` without a supplier, or with a
    supplier of another branch.
  - The footer lists "Chưa chọn nhà cung cấp".
  - "+" (Thêm nhà cung cấp mới) opens `LaboSupplierDialog` (Tên + Email
    required, as on the supplier tab) and picks the new supplier.
  - Địa chỉ is read-only, with the placeholder "Chọn nhà cung cấp trước".
    No phone line under it (the "Liên hệ: {SĐT}" line was dropped in R-1228:
    the BA never asked for it).
  - **Địa chỉ nha khoa** (R-1227, moved in R-1228, BA 2026-11-13) sits right
    under Nha khoa (row 2: Bệnh nhân | Bác sĩ chỉ định | Tuổi · Giới tính | Địa
    chỉ nha khoa). Row 3 is Nhà cung cấp | Địa chỉ nhà cung cấp | Ngày gửi |
    Ngày nhận dự kiến. Both addresses stay read-only (BA: "Ko"). It is read-only and
    comes from the branch's Cấu hình › Thông tin phòng khám (street, ward,
    province), the same source as "Nha khoa". It is shown before a supplier is
    picked. A long address ends in "…", and the full text is in its tooltip.
  - The order keeps `SupplierId` and copies the name into `LabProviderName`,
    as Đặt hàng does. A draft keeps the supplier too.
- **Loại phục hình is one Dịch vụ, then any of its Vật liệu**
  (`RestorationPicker`). This replaces R-1216's 1 + 1 chips.
  - Dịch vụ is a radio list (`ServiceRadioList`): the added Dịch vụ in the
    catalog's priority order (the three fixed ones first until R-1340).
  - Vật liệu is a checkbox list (`MaterialMultiPicker`).
    - Its search box "Tìm vật liệu" ignores accents and case, and is disabled
      until a Dịch vụ is picked.
    - A filter switches between "Tất cả (n)" and "Đã chọn (n)". "Đã chọn"
      lists the picks in catalog order.
    - Picks also show as chips (`MaterialChips`), each with ×, plus "Bỏ chọn
      tất cả".
    - The empty texts are "Chọn dịch vụ trước", "Chưa chọn vật liệu nào." and
      `Không tìm thấy vật liệu "{q}".`
  - Changing the Dịch vụ lets go of every pick.
  - The server takes any number of active materials of this branch, all of
    one Dịch vụ, never `onImplant` (`Labo:0045`). None is still `Labo:0044`.
    Each tooth stores every picked material.
- The Danh mục tab "Vật liệu nha khoa" (`/taxonomy`, group `dental_material`)
  is a different list. Only Bệnh án mẫu 5 uses it; Labo never reads it. This
  was answered to the BA.

## 16. R-1288 — Mã số tự động (BA 2026-11-23, main + develop)

- BA: "sao mã số này không cho tự động luôn". Chốt với BA: lưu
  `{Mã bệnh nhân}-{yyyyMMdd}-{xxx}` (ví dụ `DH261083-20261123-001`), nhưng ô
  Mã số và mọi màn hình chỉ hiện `yyyyMMdd-xxx` — mã BN đã có ngay bên dưới.
  Cắt theo đuôi `-(8 số)-(3+ số)`, không theo mã BN hiện tại, nên mã gõ tay cũ
  vẫn hiện nguyên.
- `xxx` đếm theo bệnh nhân **suốt đời** (chủ dự án chọn "a"): không reset theo
  ngày; số lớn nhất hiện có + 1, kể cả phiếu đã huỷ / đã xoá (số không tái
  dùng). `yyyyMMdd` là ngày phòng khám lúc số được cấp.
- Server cấp số khi lưu (Lưu nháp hay Gửi) nếu phiếu chưa có; phiếu đã có số
  giữ nguyên. Ô Mã số chỉ đọc, hiện trước số mà lần lưu sẽ lấy
  (`GET /api/v1/app/labo-orders/next-slip-no?patientId=`, quyền
  `LaboOrders.Create`, bệnh nhân phải thuộc chi nhánh). Bỏ lỗi "Chưa nhập mã số".
- Ai đó lấy mất số vừa hiện: lần lưu lấy số kế tiếp. Nhiều người lưu cùng lúc
  cho một bệnh nhân: khoá `pg_advisory_xact_lock` theo bệnh nhân, lượt sau chờ
  lượt trước commit rồi mới đếm — không trùng, không 500.
- API vẫn nhận Mã số gửi kèm (import, phiếu cũ), vẫn không trùng trong chi nhánh
  (`Labo:0043`). Tìm kiếm /labo khớp cả mã đầy đủ lẫn `yyyyMMdd-xxx`; Excel
  xuất mã đầy đủ. Không migration.
- Giới hạn: cột LabSlipNo dài 50 → mã BN quá ~37 ký tự sẽ tràn (mã DHyy… hiện
  tại 8 ký tự).

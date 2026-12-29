# Patient Detail Page — /patient/:id

Source: https://app.nfcdental.com/patient/:patientId?branchId=<id>
Observed: 2026-08-28
Patient observed: existing record (identifiers omitted; no production PHI is recorded here)

## Route

`/patient/:patientId?branchId=<branchId>&tab=<tabKey>`

Tab query params (CONFIRMED from network capture + JS bundle):
- (default/none) → Hồ sơ
- `?tab=consulting` → Chẩn đoán & Tư vấn
- `?tab=treatment-plan` → Kế hoạch điều trị
- `?tab=appointment` → Lịch hẹn
- `?tab=image` → Hình ảnh
- `?tab=labo` → Labo
- `?tab=prescription` → Đơn thuốc
- `?tab=care` → Chăm sóc KH
- `?tab=invoice` → Hóa đơn
- `?tab=debt-history` → Lịch sử dư nợ

## Page Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [Sidebar] │ [Header]                                                     │
│           │──────────────────────────────────────────────────────────── │
│           │ BREADCRUMB                                                    │
│           │ ← Quay lại  /  [PATIENT_CODE] - PATIENT_NAME                │
│           │──────────────────────────────────────────────────────────── │
│           │ TABS                                                          │
│           │ [Hồ sơ][Chẩn đoán & Tư vấn][Kế hoạch điều trị][Lịch hẹn] │
│           │ [Hình ảnh][Labo][Đơn thuốc][Chăm sóc KH][Hóa đơn]         │
│           │ [Lịch sử dư nợ]                                              │
│           │──────────────────────────────────────────────────────────── │
│           │ TAB CONTENT (varies per tab)                                  │
└──────────────────────────────────────────────────────────────────────────┘
```

## Breadcrumb Navigation

- Back link: "Quay lại" → `/patient?branchId=<id>` on the reference.
  **BlueDental (owner 2026-10-08, R-816):** goes back to the screen the record
  was opened from — Tiếp nhận, Lịch hẹn, CSKH, Labo, the header search, the
  patient list… — even after switching the record's tabs, opening its plans or
  reloading. `useTrackPatientOrigin` (AppLayout) stores it per patient in
  session storage; only a record opened from a bare link, with nothing before
  it, falls back to `/patient`. The screen comes back in its default state
  (Tiếp nhận = today), not the filters it had.
- Separator: `/`
- Current page: `[PATIENT_CODE] - PATIENT_NAME` (patient code + full name)

## Tab List (10 tabs in order)

| # | Label (VI) | Tab Key | Status |
|---|-----------|---------|--------|
| 1 | Hồ sơ | (default) | OBSERVED |
| 2 | Chẩn đoán & Tư vấn | consulting | OBSERVED |
| 3 | Kế hoạch điều trị | treatment-plan | OBSERVED |
| 4 | Lịch hẹn | appointment | OBSERVED |
| 5 | Hình ảnh | image | OBSERVED |
| 6 | Labo | labo | OBSERVED |
| 7 | Đơn thuốc | prescription | OBSERVED |
| 8 | Chăm sóc KH | care | OBSERVED |
| 9 | Hóa đơn | invoice | OBSERVED (not implemented — "đang hoàn thiện") |
| 10 | Lịch sử dư nợ | debt-history | OBSERVED |

---

## Tab 1: Hồ sơ (Profile)

### Top card — three columns

- Left: patient code/name with edit and tag controls; date of birth + age,
  phone, email, gender, national ID, occupation, and full-width address.
- Middle: `LÝ DO ĐẾN KHÁM`, disease history, customer/national-ID information,
  and acquisition source.
- Right: `LỊCH HẸN GẦN NHẤT` with a circular create button and an empty state
  when there is no upcoming appointment.

#### Lịch hẹn gần nhất (re-measured 2026-09-06, staging)

Labels are `text-label` 14px; values are **16px/500**, and the **Bác sĩ** value
alone is `#2671D8` — a coloured `<p>`, not a link.

Under the Tiếp nhận stepper, inside the same bordered block, sits one more
control the card had been missing:

```html
<div class="mt-3 flex items-center gap-2 text-[14px]">
  <button role="combobox" aria-haspopup="listbox"
          class="h-10 rounded-lg border border-[#DCE3EE] pl-11 pr-[18px] text-[14px]">
    <!-- search glyph at left, floating "Bác sĩ" label on the border -->
    Nguyễn Trung Thông
  </button>
</div>
```

A searchable doctor select that reassigns **the shown appointment's** doctor in
place, without opening the editor. (Its list was empty on staging —
`/staff/list?isDoctor=true` answers 403 for that account.)

#### Thẻ hồ sơ on the identity card (observed 2026-09-06, staging)

The name, its pencil and every tag on the record share **one wrapping row**;
the picker button sits outside it, pinned right. Reference markup:

```html
<div class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-2">
  <h1 class="min-w-0 text-[18px] font-bold uppercase text-[#2671D8]">…</h1>
  <button aria-label="Chỉnh sửa bệnh nhân">…</button>
  <!-- one chip per tag -->
</div>
```

So a first chip rides beside the name and the rest drop to a second line
(6px across, 8px down) rather than pushing the picker off the card. The picker
ticks (✓, right-aligned) every tag the record carries and toggles one per
click, saving immediately — several tags at once is normal.

`GET /api/v1/medical-record/tag/list?page=1&perPage=20&orderBy=createdAt&branchId=…`
answers **403** for the staging account, so the tag list itself could not be
read there; the chip and tick styling above come from the user's own captures
of a clinic that has tags.

#### Lý do đến khám (observed 2026-09-06, staging)

Not one note — a **dated list**. `GET /api/v1/patients/{id}` returns:

```json
"examinationReason": [
  { "id": 2, "isRoot": false, "createdAt": "<iso>", "content": "<string>", "note": null },
  { "id": 1, "isRoot": true,  "createdAt": "<iso>", "content": "<string>", "note": null }
]
```

Newest first, rendered one row per entry:

```html
<div class="mb-3 max-h-[156px] space-y-3 overflow-y-auto pr-2">
  <div class="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-3 text-[14px]">
    <span class="font-medium text-[#1B2A41]">06/09/2026</span>
    <span class="whitespace-pre-wrap break-words font-semibold text-[#E5484D]">…</span>
  </div>
</div>
```

Rows are inert — no hover, no cursor, no edit or delete control.

Two doors write to the list:

- The card's **+** opens "Thêm lý do đến khám": a 500px modal with one empty
  textarea (452×140, no maxlength) and **Lưu**. It opens empty even on a record
  that already has reasons, so Lưu **appends** a line.
- The **Chỉnh sửa hồ sơ** dialog's `Lý do đến khám` box shows the entry whose
  `isRoot` is true and rewrites it in place.

`isRoot` marks the first reason a record was given (id 1 in the capture above),
which is why the hồ sơ dialog and the card agree on which one it edits.

UNKNOWN_REFERENCE_BEHAVIOR — the POST behind + was not captured (production and
staging are read-only). BlueDental defines its own:
`POST /api/v1/app/patients/{id}/examination-reasons { content, note? }`.

### "NGƯỜI DÙNG CHUNG SĐT" (BlueDental-local, F-82)

Not on the reference. Source: BA P2710_02 (2026-10-28). It sits under the info
grid, above "NGƯỜI GIÁM HỘ" (see `patient-guardian.md`).

- Header: phone icon, the title, a count, and a round **+**. The **+** needs
  `patient.create` and is hidden when the account has "Ẩn số điện thoại" or the
  record has no phone. It opens Tạo hồ sơ with the number filled in, already
  linked to this record.
- One row for each other hồ sơ on the same number, Chủ số (the earliest holder)
  first. A row shows the name, a "Chủ số" chip or the relation chip, gender and
  age, and debt when above 0. Clicking the row or its › opens that hồ sơ in the
  same tab.
- Footer: the group's total debt, this record included. Without "Chi phí › Xem"
  every amount is masked.
- Data: `GET /api/v1/app/patients/{id}/linked-people`. Test record:
  `docs/testing/features/patient-shared-phone.md` (R-1057).

### Financial cards

**Seven** equal cards in one row (`xl:grid-cols-7`, 12px gap, 8px radius,
0.8px `#DCE3EE` border, 12px padding): `Tổng dự kiến thu`, `Đã thu`,
`Dự kiến thu còn lại`, `Dư nợ`, `Phải thu`, `Đã hoàn`, `Tạm ứng`.

Figure colours, measured on staging 2026-09-06:

| Tile | Colour | Source field |
|------|--------|--------------|
| Tổng dự kiến thu | `#2671D8` | `patientSummary.payment.totalPrice` |
| Đã thu | `#2BB673` | `totalPaid` |
| Dự kiến thu còn lại | `#E5484D` | `totalDue` |
| Dư nợ | `#1B2A41` | `outstandingDebt` |
| Phải thu | `#E5484D` | `receivable` |
| Đã hoàn | `#F5A400` | `totalRefund` |
| Tạm ứng | `#2671D8` | `prepaid` |

### Treatment table (re-measured 2026-09-06 on staging, one surveyed record)

Filter pills: Tất cả, Điều trị hoàn tất, Đang điều trị, Các chẩn đoán,
Tái khám, Bảo hành. Actions: Tạo Tái khám and Thanh toán.

**Các chẩn đoán (staging, 2026-09-28, patient HN8509).** The chip lists the
patient's phiếu chẩn đoán (the Chẩn đoán & Tư vấn tab's slips), one row each,
in the same ten columns: Ngày = the slip's date; Dịch vụ = the **diagnosis
name** in bold with **no** code link, under it a grey chip `Chẩn đoán` (same
quiet chip as Tái khám); Nội dung điều trị = the slip's Ghi chú; Răng = its
teeth as chips; SL = 1; Bác sĩ điều trị = Bác sĩ chẩn đoán 1 with **no**
"Phụ tá:" line; Bác sĩ hỗ trợ = doctor 2 or `Không có`; Công đoạn and Chăm sóc
sau điều trị empty; Thao tác keeps the banknote icon but **greyed**. Footer
`Hiển thị 1 trên 1 điều trị`. Whether `Tất cả` also lists these rows, and
whether the greyed banknote answers a click, was not observed
(`docs/clone/unknowns.md`). BlueDental shows them under this chip only.

Ten columns. Header: `8px 16px`, **14px/500, sentence case**, `#5A6B82` on
`#F6F8FB`. Cell: `12px 16px`, `vertical-align: middle`, `border-right: 0.8px
solid #DCE3EE` on all but the last — a ruled grid, ~81px per row.

| # | Column | Width | Cell |
|---|--------|-------|------|
| 1 | Ngày | 140 | `font-medium text-label` |
| 2 | Dịch vụ | 150 | bold `<p>`: the `DT…` code as a `#2671D8` button (hover underline) + ` - ` + service name; under it a status chip — `h-8`, `rounded-lg`, 12px/600, bg `#EFF6FF` |
| 3 | Nội dung điều trị | 210 | the **stage's** `note`, plain text |
| 4 | Răng | 122 | chip — `rounded-md`, border `#B8D1F7`, bg blue/10, `px-2 py-1`, 12px/700, `#2671D8` |
| 5 | SL | 47 | centred |
| 6 | Bác sĩ điều trị | 200 | `staff.name`, then `Phụ tá: …` (`assistantStaff`) in `text-label` |
| 7 | Bác sĩ hỗ trợ | 200 | `subStaff`, or `Không có` |
| 8 | Công đoạn | 120 | at 0/0 a 32px round **+**, bg `#E6F8EE`, green, hover green/white |
| 9 | Chăm sóc sau điều trị | 172 | a 16px ring with an 8px dot + `care.status` — `new` prints `Chưa chăm sóc` |
| 10 | Thao tác | 88 | a 20px banknote button, `text-primary` → "Tạo phiếu thanh toán" |

Empty state: `Chưa có điều trị`.

The table is fed by `GET /api/v1/patient-timeline`, whose rows are treatment
**stages** (`type: "stage"`, `code: "STG…"`) — which is why column 3 is the
stage's note and not the service name, and why `assistantStaffId` and
`subStaffId` are two different slots.

**Rows are công đoạn, grouped by day (observed 2026-09-06, second survey).**
`GET /v1/patient-timeline?patientId&page&take&sortDirection=desc` returns rows
of `type: "stage"` — one per công đoạn, newest first. A line worked three times
is three rows, and the **Ngày** cell carries `rowSpan` so one date covers its
whole day. Each row prints its own công đoạn's note under Nội dung điều trị, its
own teeth, and its own Bác sĩ / Phụ tá / Bác sĩ hỗ trợ; Dịch vụ, Công đoạn,
Chăm sóc and Thao tác come from the line behind it.

A timeline row also carries **`disabled`**, set by the server: the newest công
đoạn of a line is `false` and every earlier one `true`. That is what greys out
the older rows inside "Chi tiết phiếu" — and **only** there. Adding a công đoạn
does not finish the ones before it: in the table every unfinished công đoạn
keeps its live **+**, and the row's status chip is the **công đoạn's** own
(`created`/`inProgress` → *Đang điều trị*, `done` → *Hoàn thành*), so three rows
of one line can read differently.

The Công đoạn cell therefore has three states, all measured on 2026-09-06:

| State | Cell |
|---|---|
| công đoạn not finished | green **+**, `size-8 rounded-full bg-[#E6F8EE] text-[#12A960]` 18px/600, hover solid green — tooltip *Thêm công đoạn* |
| finished, service carries a warranty | amber **Bảo hành**, `bg-[#FFF4E5] text-amber-600`, hover `bg-amber-500` white, briefcase-medical icon |
| finished, service carries none | grey inert `span`, `bg-[#F6F8FB] text-[#98A2B3] cursor-not-allowed` — tooltip **"Không bảo hành"** |

Re-measured on staging 2026-09-07 (patient `HN8516`, four rows), which confirmed
the first two rows above to the pixel — the amber button's icon is lucide
`briefcase-medical` at 16px and our six paths match it exactly — and turned up a
**fourth** state the clone does not model: when the *service line* reads
**"Chuyển đổi"**, the reference still draws the `+` but **disabled**
(`bg-[#F6F8FB] text-[#98A2B3] opacity-50 cursor-not-allowed`, tooltip kept).
BlueDental has no branch for it, so such a row keeps a live `+`. Recorded in
docs/clone/unknowns.md; not built.

Inside "Chi tiết phiếu" the same rule applies to the row's action: a finished
công đoạn swaps **Tạo Labo** for a green **Bảo hành**, and shows neither when
the service has no warranty period. Both buttons open the same **"Tạo bảo
hành"** dialog — laid out exactly like the stage form (Ngày tạo disabled ·
Bác sĩ · Phụ tá · Bác sĩ hỗ trợ | Dịch vụ disabled as `DT32 - Test DV` · Răng
chips · Hình ảnh · Tải Ảnh | Nội dung điều trị · Danh sách công đoạn) with
**Đóng** and **Lưu bảo hành** in the footer. It writes an ordinary công đoạn
with `isGuarantee: true`, which is how the table's Bảo hành filter finds them.

BlueDental: `TreatmentStage.IsGuarantee` (migration
`20260906180000_AddStageGuarantee`) and `TreatmentServiceDto.WarrantyDays`,
copied from the service's `CatalogServiceConfig.WarrantyDays`. The demo clinic
now seeds a warranty on five of its eight services and none on three, so both
endings are reachable.

BlueDental builds the same rows from its own two reads (the patient account plus
`GET /treatment-stages?patientId&clinicBranchId`) — see `buildTreatmentRows`. A
line with **no** công đoạn yet still gets one row, so its "+" stays reachable;
whether the reference lists one is unobserved (docs/clone/unknowns.md).

**Superseded note.** Our table used to be one row per *service line*: a line that
has not been broken into steps has no stage here, and a stage-driven table
would show nothing for it. Columns 3 and 8 therefore read the line's stages
(`stageNotes`, `stageCount`), and the status chip is the *line's* status where
the reference chips the plan's — the two agree on a one-line plan. Phụ tá and
Bác sĩ hỗ trợ are not modelled at all and always print the empty state.

### "Tạo phiếu thanh toán" (observed 2026-09-06, staging, read-only)

The row's Thao tác opens a **1024px** dialog, radius 16, title 24px/600. The
top-right **Thanh toán** button opens the *history* dialog instead — a different
thing, and the one BlueDental already had.

Left column:

- `NỘI DUNG THANH TOÁN` — `Nội dung: Thanh toán điều trị ngày dd/MM/yyyy`,
  `Ngày thanh toán: dd/MM/yyyy`
- `DỊCH VỤ` with a search icon, and `☐ Chọn Tất Cả` on its right. One row per
  service: a checkbox with the service name, its amount on the right, a
  `Còn nợ … đ` chip and `Số lượng: n`. Nothing ticked shows
  `Bạn cần chọn ít nhất 1 dịch vụ` in red.
- `TỔNG TIỀN THEO KẾ HOẠCH` — Tổng tiền / Giảm giá / Tổng tiền sau giảm /
  Đã thanh toán / **Còn lại** (bold). Local (R-586, owner's call): Tổng tiền is
  the lines' **gross** (`servicesGrossTotal`, before any discount), Giảm giá is
  **every** discount — line-level plus the slip-level `%`/money/voucher figure
  (`totalDiscountAmount`) — and Tổng tiền sau giảm is `totalAmount`, so a
  250.000 line discounted by 50.000 reads 250.000 / 50.000 / 200.000.

Right column:

- `THÔNG TIN THANH TOÁN` — two radio cards, `Chia Tiền Tự Động` (default) /
  `Chia Tiền Thủ Công`; a `Số tiền thanh toán` box; a `Ghi chú` textarea with a
  `0/500` counter
- `PHƯƠNG THỨC THANH TOÁN` — `Tiền mặt` (default) · `Ngân hàng` · `Ví momo` ·
  `Quẹt thẻ` · `Dư nợ <số dư> đ`

Footer: `ⓘ Phiếu thanh toán chỉ có thể chỉnh sửa trong vòng 7 ngày kể từ ngày
tạo.` on the left, `💾 Lưu` on the right.

Measured detail (2026-09-06, staging):

| Part | Reference |
|------|-----------|
| Modal | 1024px, radius 16; title 24px/600 |
| Layout | `grid gap-8 lg:grid-cols-2`; the right column is `lg:sticky lg:top-0` |
| Section heading | 14px/600 **uppercase** `#1B2A41`, with a `text-primary` 16px icon (notebook-text · square-chart-gantt · dollar-sign · credit-card) |
| Fact row | `grid-cols-[150px_minmax(0,1fr)] gap-16`; label `text-label`, value left-aligned; **Còn lại** value `16px/700` |
| Dịch vụ header | heading + a `size-8` search toggle (`aria-label="Tìm dịch vụ"`) on the left, `☐ Chọn Tất Cả` on the right |
| Search | the toggle reveals a `Tìm dịch vụ` box above the list; it is not there by default |
| Service row | `flex items-start gap-4`: checkbox · (name 14px / `Còn nợ … đ` pill `rounded-full bg-[#F0F4FA] px-3 py-1 12px` / `Số lượng: n`) · amount `14px/600` on the right |
| Nothing ticked | `Bạn cần chọn ít nhất 1 dịch vụ`, 14px red, shown **immediately** — not only after a save attempt |
| Nothing ticked + an amount typed | Local (R-588): only that message — the "không được vượt quá" one is gated on a chosen line, since the cap is 0 until then and every amount would read as over |
| Split mode | two `<input type=radio name=split-mode>` labels, 230×40, `rounded-lg border bg-white px-2`, 14px; selected border `#2671D8`; ring `size-6` / dot `size-3` |
| Số tiền thanh toán | floating-label input (label 13px/500), `inputmode="numeric"` |
| Ghi chú | floating-label textarea `min-h-16`, `maxlength=500`, `0/500` right-aligned 12px under it |
| Methods | five **pills**: `px-3 py-2 rounded-full border 12px/600 shadow-sm`, 42px tall, each with a `size-6` round icon badge. Selected: border `#2671D8`, bg `#F3F8FF`, text `#2F66E7`, badge `bg-[#2F66E7] text-white`. Unselected: border `#DCE3EE`, bg white, text `#111827`, badge `bg-[#EEF5FF] text-[#2F66E7]`. Order: Tiền mặt · Ngân hàng · **Ví momo** · Quẹt thẻ · Dư nợ, the last with the balance in `#08A652` |
| Footer | `ⓘ …` 13px amber on the left, `💾 Lưu` on the right |

Two behaviours worth naming:

- **Còn lại is a live preview.** It is `plan.totalDue − the amount being
  entered`, not the stored figure: typing 100.000 against a 409.091 remainder
  shows 309.091 straight away. `Đã thanh toán` above it stays at what is stored.
- **Chia Tiền Thủ Công** replaces the single amount box with **one row per
  ticked service** in the right column, each seeded with that line's Còn nợ.

#### The write contract, read from the reference's own bundle (2026-09-06)

No request was ever sent: the account we survey with has **no `payment`
ability at all** (`GET /v1/payment-v2` answers 403), so the dialog could not
have saved even if we had pressed Lưu. The contract below comes from the
shipped JavaScript, which rule 00 lists as safe to read.

```
BASE = /v1/payment-v2
list      GET    /v1/payment-v2                 ?status=pending,finalized
getById   GET    /v1/payment-v2/{id}
create    POST   /v1/payment-v2
update    PATCH  /v1/payment-v2/{id}
void      POST   /v1/payment-v2/{id}/void       ← the undo
finalize  POST   /v1/payment-v2/{id}/finalize
export    GET    /v1/payment-v2/export          → thanh-toan.xlsx
```

Its create is validated by this schema, verbatim:

```js
patientId:           string,   required
patientTreatmentId:  string,   required          // the slip
treatmentServiceIds: string[], min(1), required  // "Bạn cần chọn ít nhất 1 dịch vụ"
paymentMethod:       "cash" | "bank" | "momo" | "card" | "outstanding-debt", required
splitMode:           "auto" | "manual", required
amount:              number, min 0, max = maxAllowedAmount, required
maxAllowedAmount:    number, min 0, required
paymentAccountId:    required WHEN paymentMethod is "bank" or "momo"
items:               required WHEN splitMode = "manual":
                       [{ treatmentServiceId, amount (max maxAllowedAmount), maxAllowedAmount }], min(1)
```

Overpay message: *"Số tiền thanh toán không được vượt quá số tiền còn phải
thanh toán"*. The auto-mode prefill is:

```js
paymentMethod === "outstanding-debt"
  ? Math.min(Math.max(patientOutstandingDebt, 0), Math.max(selectedTotal, 0))
  : Math.max(selectedTotal, 0)
```

and a line's Còn nợ is `max(price − paid, 0)`.

Local (R-585, BA item 23): `price` there is the line's **charged** amount — its
after-line-discount figure less its share of the slip-level discount (voucher
and `%`/money on the slip are one figure, `PlanDiscountAmount`, split across the
counted lines in proportion to their amounts, rounded to the đồng with the
remainder on the last line so the shares add up to `totalAmount`). The dialog
prefills that `chargedAmount − paid`, the box refuses more on screen, and the
server caps a receipt at the same figure (`Billing:0092`, 403) — before this a
voucher slip was collected at its gross price and Còn lại went negative.

**`paymentAccountId` — the field this clone was missing.** Choosing Ngân hàng
or Ví momo reveals a picker below the pills, reading
`GET /v1/payment-method/list?type=bank|momo&branchId=…`:

| Method | Columns | Empty state | Pager |
|--------|---------|-------------|-------|
| Ngân hàng | `Chọn` · `Tên ngân hàng` · `Số tài khoản` | Không có phương thức ngân hàng | Hiển thị 0 trên 0 tài khoản ngân hàng |
| Ví momo | `Chọn` · `Số điện thoại` · `Tên chủ tài khoản` | Không có phương thức MoMo | Hiển thị 0 trên 0 ví MoMo |

That is BlueDental's own `PaymentAccount` catalog (`/taxonomy/payment-method`),
so the dialog reads `GET /v1/app/payment-accounts?clinicBranchId&kind` and
`PatientPayment` gained a nullable `PaymentAccountId` (migration
`20260906120000_AddPaymentAccountOnPatientPayment`), required by the aggregate
for Banking and EWallet.

`Ví momo` is a fifth method the reference offers even though its own rollup
splits money four ways. `PaymentMethodKind.EWallet = 5` carries it, and the
clinic report gained `ByEWallet` / `RefundByEWallet` so e-wallet money cannot
fall out of the totals.

**One receipt covering several services — closed 2026-09-06.** The reference
posts **one** payment carrying `treatmentServiceIds[]` (and `items[]` in manual
mode). BlueDental used to name a single `treatmentServiceId` and post one
receipt per line: the money landed identically but the payment history showed
N rows where the reference shows one.

`PatientPayment` now owns child `PatientPaymentLine` rows — one per service,
`(treatmentServiceId, amount)` — and carries `SplitMode`
(`Auto = 1`, `Manual = 2`). The aggregate refuses a line of zero and refuses a
receipt whose lines do not add up to its total, so a per-line "Còn nợ" can
never disagree with the receipt it came from. Migration
`20260906140000_AddPatientPaymentLines` creates `bd_patient_payment_lines`,
backfills one line per existing payment that named a service, and drops
`bd_patient_payments.TreatmentServiceId`; a refund that named no service simply
has no lines.

Who splits the money follows the reference: **Tự động** sends only `amount` and
the server spreads it oldest-first, capped at what each line still owes;
**Thủ công** sends `items[]` and the server takes them as typed. Either way an
allocation past a line's outstanding is refused with the reference's own
wording, *"Số tiền thanh toán không được vượt quá số tiền còn phải thanh
toán"*. The rollup that drives each line's `paidAmount` reads the receipt's
lines, so a refund still subtracts.

Verified end to end (R-197): one two-line slip, 3.000.000 collected against
4.900.000 owed, produced a single receipt `splitMode = 1` with lines
2.400.000 + 600.000, one row in the payment history, and per-line rollups of
`paid 2.400.000 / due 0` and `paid 600.000 / due 1.900.000`.

### "Chi tiết phiếu" — công đoạn (observed 2026-09-06, staging, read-only)

The treatment row's **Công đoạn** cell opens this, not an inline editor. Modal
`calc(100vw - 32px)` (1568 at a 1600 viewport), radius 16, title 24px/600.

A tinted card (`#F7FAFF`, radius 16, padding 12, border `#DCE3EE`) holds:

- A tab strip — `#DDEBFA` on a `#C7D7EA` border, radius 8, padding 4 — with two
  36px tabs, 13px/600, radius 6: `THÊM CÔNG ĐOẠN ⟨n⟩` and
  `TIẾP TỤC CÔNG ĐOẠN ⟨n⟩`, each with an 18px round count badge. Active is white
  on `#2671D8` text. The first tab lists services with **no** công đoạn yet, the
  second those that already have one **and are still open**: once a line's live
  công đoạn is ticked `Hoàn thành` it drops out of `TIẾP TỤC CÔNG ĐOẠN` and out
  of its count — there is nothing left to continue — and it is *not* pushed back
  into `THÊM CÔNG ĐOẠN` either, so a closed line lives on only in
  LỊCH SỬ ĐIỀU TRỊ underneath. Un-ticking `Hoàn thành` brings it back, exactly as
  it re-opens the service line. Membership is read off the line's **live** công
  đoạn — the newest one — because that is the only row the history lets anyone
  tick; every earlier row is `disabled`, so a rule demanding all of them be
  closed would strand the line in the tab for good.
  **Superseded 2026-09-24:** there are three tabs, membership is per tooth and per
  chain rather than per line, and several cards open at once — see "Survey
  2026-09-24 — multi-select, three tabs, chains and warranties" below.
- On its right, `$ Thanh toán` (green outline) and `🖨 In lịch sử điều trị`.
- Four column heads, `#EAF4FF` / `#2671D8` / 14px/600 / radius 12 / `12px 16px`:
  `Chi tiết` · `Ngày - Nhân sự` · `Dịch vụ đã chọn` · `Nội dung điều trị`, over a
  `320px + 1fr` grid.
- `Chi tiết` lists one card per eligible service (name in blue, `Răng:` + tooth
  chips). Nothing selected shows the dashed
  `Chọn công đoạn ở cột chi tiết để hiển thị nội dung.`; an empty tab shows
  `Tất cả dịch vụ đã được thêm công đoạn`.
- Selecting a card reveals the form inside a card whose border turns
  `#2671D8`, `rounded-xl border p-4`, laid out
  `grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3` — three columns at 1280 and
  up, two below that with **Nội dung điều trị** spanning the pair, one on a
  phone. At a 1600 viewport the dialog is 1568 wide and each column measures
  **366px**; every control in it — the date read-out, the three comboboxes, the
  service read-out and the textarea — is exactly that wide and 40 tall (the
  textarea 127).

  | Column | Contents |
  |---|---|
  | Ngày - Nhân sự | **Ngày tạo** (*disabled*, today) · Bác sĩ · Phụ tá · Bác sĩ hỗ trợ |

  > **BlueDental override (BA, 2026-10-09 — not a reference observation, F-62):**
  > "Ngày tạo" is replaced by **Ngày điều trị**, a required `DD/MM/YYYY` date
  > picker the doctor fills in. It defaults to today; days after today are disabled
  > on the calendar and refused by the server (`BlueDental:Treatment:0046`).
  > `CreationTime` is still stored for tracking but is no longer shown. Lịch sử
  > điều trị, the Hồ sơ treatment table's Ngày column, the print dialog, the recall
  > dialog and the warranty day count all read Ngày điều trị. The "Tạo bảo hành /
  > Tạo tái khám" dialogs swap their disabled "Ngày tạo" for the same picker
  > (R-853); a tái khám stores it too and its treatment-table row shows it.

  | Dịch vụ đã chọn | **Dịch vụ** (*disabled*) · `Răng:` over blue filled chips (`min-w-9 rounded-sm p-1 text-[13px]`, disabled, `opacity-70`) · `Hình ảnh:` and `(Trống)` on **two stacked lines** · full-width `Tải Ảnh` outline button |
  | Nội dung điều trị | textarea `min-h-16` rows 5, `maxlength 1000`, floating label with **no asterisk** · `Danh sách công đoạn` (14px/600) / `(Trống)` · right-aligned `Hủy` + `💾 Thêm/Tiếp tục công đoạn` (`min-w-[100px]`) |

  `Tải Ảnh` is **not** disabled: the form card carries its own hidden
  `<input type="file" accept="image/jpeg,image/jpg,image/png" multiple>`, so a
  picture can be chosen before the công đoạn exists.

  **Validation.** Bác sĩ, Răng and Nội dung điều trị are required, and each
  failure prints **under its own field** in 12px red (`.pd-stage-error`) with the
  control turning red with it — the same treatment "Tạo tái khám" gives its
  three, and for the same reason: a toast does not say which of the inputs it
  meant, and it is gone by the time you look away. Every empty field is reported
  at once rather than one press at a time, and a field's message clears as soon
  as it is filled. Nothing is sent while any of them stands.

  **The two footer buttons.** The primary one is named for the tab, not for the
  act: `add` → **`Lưu công đoạn`**, `continue` → `Tiếp tục công đoạn`,
  `continueWarranty` → `Tiếp tục bảo hành`. **`Hủy` leaves the whole dialog** —
  the reference gives the stage card the very callback it gives the modal's
  ✕ — it does not merely drop the picked line.

  **Leaving with something written asks first** (measured 2026-09-22, from the
  reference's published stage chunk — a GET on a static asset; nothing was typed
  into or clicked on the reference's own form):

  ```js
  e1 = useMemo(() => [...ex, ...eb].some(
         e => (e.treatmentContent ?? "").trim().length > 0 || (e.imageIds?.length ?? 0) > 0
       ), [ex, eb]);
  e2 = useCallback(() => { e1 ? eG(!0) : k() }, [e1, k]);
  ```

  ✕ and `Hủy` both run `e2`. **Only the treatment content and the pictures make
  it dirty** — picking a doctor, an assistant or a supporting doctor, or ticking
  a step under "Danh sách công đoạn", does not, so opening a line, choosing a
  doctor and thinking better of it closes without a question. When it is dirty,
  the shared confirm opens:

  | Part | Text |
  |---|---|
  | Title | `Hủy thay đổi` |
  | Question | `Bạn có chắc muốn hủy? Dữ liệu vừa nhập sẽ không được lưu.` (14px `#1B2A41`) |
  | Sub-line | `Hành động này không thể hoàn tác.` (12px muted — the confirm's own, not passed in) |
  | Confirm | `Xác nhận hủy`, red, trash icon |
  | Cancel | `Tiếp tục chỉnh sửa` |

  Answering `Tiếp tục chỉnh sửa` closes only the confirm and hands the text
  back; `Xác nhận hủy` closes both. It is the **same** component as the delete
  confirm — the reference's takes `confirmLabel` / `cancelLabel` and defaults
  them to `Xoá` / `Huỷ` — so BlueDental gave `ConfirmDeleteDialog` those two
  props rather than building a second dialog.

#### LỊCH SỬ ĐIỀU TRỊ

Header bar white, `px-4 py-3`, title 14px/600 uppercase `#2671D8`, `n công đoạn`
muted on the right. The body scrolls inside `min-w-[1180px]`; the head is
`grid-cols-[190px_1fr_1.15fr_0.7fr_0.7fr]` on `#F6F8FB` with a right rule on
every cell but the last.

A body row is **a grid inside a grid**: the outer one is
`grid-cols-[190px_minmax(0,1fr)]` so the date cell spans **every công đoạn of
that day**, and the right half repeats `grid-cols-[1fr_1.15fr_0.7fr_0.7fr]` once
per stage.

| Cell | Contents |
|---|---|
| Ngày | date **`d/M/yyyy`** — not zero-padded — 16px/600, then `n công đoạn` 14px muted |
| Dịch vụ & răng | service 14px/500 · tooth chips (white, bordered, 12px) · then the stage's pictures as **68px** thumbnails, `rounded-lg`, with a bottom gradient caption `Ảnh điều trị` in 11px white. Clicking one opens the image viewer (rotate ×2, flip ×2, zoom ±, close, and an `n / m` counter) |
| Ghi chú | a **pencil** top-right (`lucide-pencil`, 16px, muted → `#2671D8`) over the note in an `min-h-[84px]` block with a rule under it; below, `flex gap-8`: a column of `Bác sĩ:` / `Bác sĩ hỗ trợ:` and, beside it, `Phụ tá:` — so it prints as *"Bác sĩ: X   Phụ tá: (Trống)"* over *"Bác sĩ hỗ trợ: (Trống)"* |
| Công đoạn | the stage's `stageServiceItems`; blank on staging |
| Hành động | `☐ Hoàn thành` (20px Radix checkbox), full-width `Tải ảnh` outline, full-width `Tạo Labo` solid `mt-2`. The box turns **both ways** — the reference keeps a `revert-status` beside its `status` — so un-ticking re-opens the công đoạn; only an earlier công đoạn of the line is locked |

**The pencil edits in place**, it does not open a dialog: it swaps the note for a
`rows=4 min-h-[96px] resize-none` textarea with right-aligned `Hủy` / `Lưu`
under it, and the pencil itself disappears while editing.

#### What the dialog reads

Opening it fires exactly four GETs, all scoped to the slip:

```
GET /v1/treatment-services?patientId&patientTreatmentId&status=created,inProgress,guarantee&take=50&sortBy=createdAt&sortDirection=desc
GET /v1/patient-stages?patientId&patientTreatmentId&take=50&sortBy=createdAt&sortDirection=desc
GET /v1/treatment-lines?patientId&patientTreatmentId&take=50&sortBy=createdAt&sortDirection=desc
GET /v1/patient-images?patientId&branchId&take=20&sortBy=createdAt&sortDirection=desc
```

The first explains the treatment table: **only `created`, `inProgress` and
`guarantee` lines can take a công đoạn**, which is why a finished line's Công
đoạn cell is an inert grey `briefcase-medical` chip
(`size-8 rounded-full bg-[#F6F8FB] text-[#98A2B3] cursor-not-allowed`) rather
than the live one (`bg-[#E6F8EE]`, `#12A960`, 18px/600, hover solid green).

A `patient-stages` row carries `code` (`STG24`), `treatmentServiceId`,
`serviceId`, `staffId`, `subStaffId`, `assistantStaffId`, `selectedContent[]`
(the teeth), `note`, `imageIds[]`, `totalStageCount` / `completedStageCount`,
`stageServiceItems[]`, `status`, `isGuarantee`, `hasReExamination`, `dateTime`,
a `care` block and a per-stage `payment` rollup. `treatment-lines` is the
per-service record holding `treatmentLineItems`, `sequentialStages` and
`earningByStage` — the source of `Danh sách công đoạn`.

#### The three hidden modals, and Thanh toán

| Control | What it actually does |
|---|---|
| **Thanh toán** | **Navigates**, closing the dialog: `/patient/{id}/treatment-plan/{planId}?planTab=detail`. It does *not* open a payment form. |
| **In lịch sử điều trị** | Opens a second modal, also titled *Chi tiết phiếu*: two fact blocks (`THÔNG TIN CHI NHÁNH` — Phòng khám / Địa chỉ / ĐT / Email; `THÔNG TIN KHÁCH HÀNG` — Mã KH in blue / Họ và tên), then a borderless 6-column table (`Dịch vụ` = teeth in `#165DFF` semibold over the service name · `Ngày điều trị` = date over a `#D9EEFF`/`#2671D8` status pill · `Nội dung điều trị` · `Bác sĩ` · `Phụ tá` · `Bác sĩ hỗ trợ`), and one footer button **In Phiếu**. A **hidden A4 sheet** rides along (`max-w-[794px]`, inner `min-h-[980px] px-8 py-8`): a three-column header (clinic 11px · centred `CHI TIẾT PHIẾU` 17px/700 uppercase tracking .02em + `Ngày 6 tháng 9 năm 2026` 12px · patient right-aligned), the same table at 11px, and two `w-44` signature blocks — `Người lập phiếu` / `Khách hàng`, each over `(Ký, họ tên)` and a `pt-14` name. |
| **Tạo Labo** | Opens the Labo **Đặt mới** dialog, filled from the công đoạn: `Tên khách hàng*` (`<mã KH> - <tên>`), `Kế hoạch điều trị*` (`DT32 - <dentist>`), `Dịch vụ điều trị*`, `Bác sĩ chỉ định*` — the first, second and fourth disabled — plus `Số phiếu Labo*` prefilled `LABO-202609061`, `Ngày gửi*`/`Giờ gửi*` set to now, `Nhà cung cấp*`, `Ngày nhận dự kiến*`/`Giờ nhận*`, a `Lựa chọn dịch vụ*` chip list feeding `Vật liệu*` (empty until one is picked: *"Chọn dịch vụ trước"*), `Răng:*` with `Chọn tất cả`, then `Màu răng` / `Đường hoàn tất`, `Số lượng*` / `Kiểu nhịp`, `Khớp cắn`, `Nội dung`, `Tải ảnh` and a footer `Lưu`. |
| **Tải ảnh** (row) and **Tải Ảnh** (form) | Both open the OS file chooser — each sits beside its own hidden multiple-file input. |

#### The stage write contract, from the same bundle

```
BASE = /v1/patient-stages
list                    GET  /v1/patient-stages
getById                 GET  /v1/patient-stages/{id}
create                  POST /v1/patient-stages                        "Tạo công đoạn thành công"
update                  PUT  /v1/patient-stages/{id}
continue                POST /v1/patient-stages/{id}/continue          "Tiếp tục công đoạn thành công"
createReExamination     POST /v1/patient-stages/{id}/re-examination
updateStatus            PUT  /v1/patient-stages/{id}/status            ← Hoàn thành
revertStatus            PUT  /v1/patient-stages/{id}/revert-status
updateStageServiceItems PUT  /v1/patient-stages/{id}/stage-service-items
```

The surveyed account's abilities list `treatmentStage: read, create, update,
**continue**, **complete**, print` — so the two tabs really are two operations,
and there is **no delete**: a công đoạn created on staging could not have been
undone, which is why none was.

Create payload (Thêm công đoạn):

```js
patientId, treatmentServiceId*, serviceId*, staffId*,      // * required
subStaffId,          // ← the form's "Phụ tá"
assistantStaffId,    // ← the form's "Bác sĩ hỗ trợ"
selectedContent[],   // teeth, min 1, required
note,                // "Nội dung điều trị", required, max 1000
imageIds[], dateTime, stageServiceItems: [{ stageServiceId }], isGuarantee
```

Continue takes the same body against `{stageId}`, minus `serviceId`. Note the
naming: the reference's *Phụ tá* is `subStaffId` and its *Bác sĩ hỗ trợ* is
`assistantStaffId` — the opposite of what the words suggest.

Three rules this clone had wrong and now enforces: **doctor, teeth and the
treatment note are all required**, and the note is capped at 1000.

`Danh sách công đoạn` is a checklist of the *service catalog's* own công đoạn
(`stageServiceItems`); it read `(Trống)` on staging because the surveyed
service has no stages in its catalog entry.

**Closed 2026-09-06 (second survey)** — what the first pass left short:

- The form's controls now fill their column, and the card lays out three / two /
  one across the reference's own breakpoints.
- `Tải Ảnh` in the form is **live**: the pictures are held and attached to the
  công đoạn the moment it is saved, which is what the reference's in-form file
  input implies.
- `Phụ tá` and `Bác sĩ hỗ trợ` are **stored**. `TreatmentStage.SecondStaffId`
  is Bác sĩ hỗ trợ (reference `assistantStaffId`) and the new
  `TreatmentStage.SubStaffId` is Phụ tá (reference `subStaffId`); migration
  `20260906160000_AddStageSubStaff`. The history row and the printed sheet read
  both names back.
- The history is grouped by day with a spanning date cell, prints `d/M/yyyy`,
  and shows each công đoạn's pictures as 68px thumbnails that open a viewer.
- The note's pencil edits in place through `PUT /treatment-stages/{id}`.
- `Thanh toán` navigates instead of stacking the payment form — to **that
  slip's** detail screen, `/patient/{id}/treatment-plan/{planId}?planTab=detail&branchId=`,
  re-measured on the reference 2026-09-07. (It used to land on the patient's
  `?tab=treatment-plan` list here, which was wrong: that is the listing of every
  slip, not the one the clicked row belongs to.) The DT code chip on the Kế
  hoạch điều trị tab is the contrasting case — it goes to the same page with
  **no** `planTab`, letting it fall back to Chi tiết, so `planDetailPath` takes
  the tab as an optional argument rather than always writing it.
- `In lịch sử điều trị` opens the print modal plus its hidden A4 sheet.
- `Tạo Labo` opens the Labo **Đặt mới** dialog in place. `LaboOrder` gained
  `ToothShade`, `Quantity`, `TreatmentServiceId` and `TreatmentStageId`
  (migration `20260906170000_AddLaboOrderTreatmentLink`), and
  `GET /v1/app/labo-orders/next-code` allocates `LABO-yyyyMMddN` per branch.

**Still divergent**, recorded in docs/clone/unknowns.md:

- `Danh sách công đoạn` reads `(Trống)`: it is the *service catalog's* own
  checklist (`stageServiceItems` / `treatmentLineItems`), which BlueDental does
  not model. The history's Công đoạn column prints the stage's own name instead
  of that checklist.
- The Labo form's `Giờ nhận` is collected but not stored — `LaboOrder.DueDate`
  is a date.
- `Tải ảnh` and `Chọn tất cả` on that form **are** built (an earlier note here
  said they were not). The tile is the reference's 80×80 dashed square and its
  input is `accept="image/*" multiple`, matching the reference. What the
  reference *draws* for a chosen-but-unsaved picture stays unobserved — see
  docs/clone/unknowns.md.
- The chip strips' **magnifier**, which opens the reference's "Tìm dịch vụ"
  popover (Tab 6 table below), is not built as such. Since R-1062 (owner's
  request, 2026-10-28), **Vật liệu** has a search box always shown right after
  its label instead. It is blind to case and marks, and filters the group's
  loaded materials. **Lựa chọn dịch vụ** still lists every option.
- Primary buttons are BlueDental indigo (`--bd-primary #6366f1`), not the
  reference's blue `#2671D8`. That is the clone's own brand, applied
  app-wide.

#### Survey 2026-09-24 — multi-select, three tabs, chains and warranties

Measured on staging (`staging.nfcdental.com`) on two test records the project
owner named: HN8516 (slip DT21, three lines) and HN8510 (slip DT10, the owner's
warranty fixture). The dialog's logic was read from its published chunks
(static GETs); on HN8510 the owner asked for the warranty flow to be **worked
for real**, so these writes were made there and nowhere else: un-tick and
re-tick Hoàn thành on the root công đoạn (11·21·22·32), one "Tạo bảo hành"
(teeth 11·21·22, note `kiem tra bao hanh`), one "Tiếp tục bảo hành" (note
`tiep tuc bao hanh`), and Hoàn thành on that continuation. A second "Tạo bảo
hành" was opened to read its teeth and closed with **Đóng**, unsaved.
Captures stay in `reference-private/stage-multi/` and `reference-private/warranty/`.

**Facts (observed or read from the bundle):**

1. **The Chi tiết column is a multi-select.** Each card toggles; every open card
   gets its own form, the forms stack in card order, and only the **last** one
   carries `Hủy` + the save button. One press saves all of them — the
   reference fires one request per form through `Promise.all`.
2. **Three tabs**, each gated by an ability: `THÊM CÔNG ĐOẠN` (`add`),
   `TIẾP TỤC CÔNG ĐOẠN` (`continue`), `TIẾP TỤC BẢO HÀNH` (`continueWarranty`).
   A tab switch clears the open cards. Empty texts: *Tất cả dịch vụ đã được thêm
   công đoạn* · *Không có công đoạn nào đang thực hiện* · *Không có bảo hành nào
   đang thực hiện*.
3. **`add` lists lines with teeth no công đoạn holds** (`buildCreateStageItems`):
   the line's `content` teeth minus the `selectedContent` of every công đoạn of
   the line not cancelled/replaced. A line of 21·22·23 whose first công đoạn took
   21·23 is offered again with **22** alone; a line whose teeth are all held is
   not offered. Only lines in `created / inProgress / guarantee` are asked for.
4. **The form's teeth are chips that toggle** (`InlineTeethSelector`, 36px min,
   13px/600; on `#2671D8` white, off white on `#DCE3EE`). On `add` they start all
   picked and the doctor may drop some — the công đoạn takes only those.
5. **`continue` lists open công đoạn, one per chain** (`status === created`,
   not `disabled`, not `isGuarantee`); `continueWarranty` the same with
   `isGuarantee`. Their chips are **disabled at 70%** — a continue must carry the
   chain's teeth ("Khi tiếp tục công đoạn, phải chọn đầy đủ các răng của công
   đoạn hiện tại").
   **BlueDental differs on purpose (owner, 2026-10-03, R-660):** every tooth
   still open is picked one by one; the unpicked ones stay open on the old
   công đoạn, which greys only once none is left. Only teeth of a finished
   công đoạn are disabled.
6. **Continue writes a new row.** `POST /v1/patient-stages/{id}/continue` with
   `{ staffId, subStaffId, assistantStaffId, dateTime, selectedContent, note,
   stageServiceItems }` answers 201 with the next công đoạn (same line, teeth and
   `isGuarantee`); the one continued comes back `disabled: true` at its old
   status. The history greys a disabled row (`opacity-50`,
   `pointer-events-none`) and drops its pencil, Hoàn thành and Tạo Labo.
   **BlueDental differs on purpose (owner, 2026-10-29, R-1074):** no fade —
   the old row stays locked control by control (pencil gone, Hoàn thành and
   Tải ảnh disabled, no Tạo Labo) but its jaw button and pictures still open.
   The row carries `data-superseded`, not `aria-disabled`, which would mark
   those two as disabled as well.
7. **Warranty controls on a finished, live row** (`canCreateWarranty =
   !disabled && status === "done"`):
   - no `guaranteeTime` on the service → grey disabled **Không bảo hành**;
   - otherwise green **Bảo hành**, disabled while **any** warranty of the same
     line is open (`hasOpenWarrantyStageForService`) or once
     `getWarrantyDaysRemaining` ≤ 0; tooltip *Vui lòng hoàn thành bảo hành đang
     mở trước khi tạo bảo hành mới.* / *Còn n ngày bảo hành* / *Đã hết hạn bảo
     hành*. `guaranteeTime` was 30 days on the fixture.
8. **"Tạo bảo hành"** is the stage form in its own modal with `Đóng` / `Lưu`:
   the teeth on offer are the line's (`treatmentService.content`), those of the
   source công đoạn preselected and all toggleable; *Danh sách công đoạn* lists
   the source's own steps, unticked. Saving is a plain create — `POST
   /v1/patient-stages` with `isGuarantee: true` and the picked teeth; **no source
   id is sent**. The new warranty lands under `TIẾP TỤC BẢO HÀNH` and every Bảo
   hành of the line goes disabled.
9. After continuing the warranty and ticking the continuation Hoàn thành, it
   left `TIẾP TỤC BẢO HÀNH` (count 0) and every Bảo hành of the line came back.
   Opening Bảo hành on that finished warranty (teeth 11·21·22) offered
   **11·21·22·32** with 11·21·22 picked — the root's teeth, not the warranty's.
10. Un-ticking the root re-opened it (`revert-status`), put it back under
    `TIẾP TỤC CÔNG ĐOẠN`, and its checklist boxes became tickable; a finished
    công đoạn's checklist is disabled.
11. **Treatment table (profile tab)** on the same record after these writes:
    one row per công đoạn; a warranty row's chip reads **Bảo hành** whatever its
    state; `Răng` prints tooth numbers only; `SL` is the công đoạn's own tooth
    count (3 for 11·21·22); a finished live row shows the amber warranty button
    (grey and disabled when blocked); a disabled row keeps its green **+**; a
    warranty row has no Thao tác (its `payment.debt` is 0).

**BlueDental (built 2026-09-24):**

- `TreatmentStage` gains `ContinuedFromId`, `IsSuperseded` (≙ `disabled`) and
  `WarrantyRootStageId` (migration `20260924032742_AddStageContinuationChain`,
  which also back-fills `IsSuperseded` for an unfinished công đoạn that had a
  newer sibling — the old "newest is live" view). `ContinueAs` writes the next
  công đoạn and retires the old one; a superseded công đoạn refuses every change.
- `POST /api/v1/app/treatment-stages/{id}/continue` now takes
  `ContinueTreatmentStageDto` and answers with the **new** công đoạn (it used to
  flip the status only). Teeth are not sent — the chain keeps its own.
- `StageTeethPolicy` checks on the server what the reference checks in the
  browser: a new công đoạn takes teeth of its line that no công đoạn holds
  (`Treatment:0030/0031/0032`); a warranty names its source
  (`warrantySourceStageId`) which must be finished and live (`0036`), inside the
  period (`0034/0035`), with no open warranty on the line (`0033`).
- A line only closes once every tooth it treats has had a công đoạn and every
  **live** công đoạn is finished.
- FE: `stageModel.ts` (tab lists, remaining teeth, `warrantyState`),
  `useStageComposer` (multi-select, a draft per card), `StageTeethPicker` +
  `StageTeethDialog` (the chart), `StageWarrantyButton`.

**Deliberate divergences:**

- Forms are saved **one after another**, not in parallel: every công đoạn also
  moves its line on the slip, and two writes to one slip at once trip its
  concurrency stamp (409). A form that saved closes at once.
- "Tạo bảo hành" bounds the teeth by the **root** công đoạn's (owner's rule,
  2026-09-24) rather than the whole line's. They coincide whenever the root
  covers the line, which is the case staging shows; they differ only on a line
  split into several chains — see docs/clone/unknowns.md.
- The chart button beside the chips and `StageTeethDialog` are BlueDental's own
  (asked for by the owner): teeth outside the card's set are greyed and inert,
  the line's surfaces are shown read-only.
- The dialog lands on the **tab** of the clicked row's work (the reference
  always lands on `add`); like the reference, no card starts open.

---

## Tab 2: Chẩn đoán & Tư vấn (Diagnosis & Consulting)

URL: `?tab=consulting`
Status: OBSERVED

### Default layout — two-column split

- Left: fixed-width image drop/gallery area with zoom/grid/list controls.
- Right: `Tạo chẩn đoán` card. The diagnosis editor is collapsed by default;
  its plus button reveals the doctor fields, tooth chart, diagnosis and note
  controls. The diagnosis records table remains below the header.
- Full width below: `Phiếu tư vấn`, summary totals, doctor selector, and plan /
  quotation / print actions.

**Tiếp nhận (observed 2026-09-06).** The three steps are `<button>`s in a
`grid-cols-3`, each a connector line either side of a `size-8` numbered circle
over a 12px/600 label and a 12px time that reads `--:--` until the step is
taken. Only the **next** one is enabled; the other two carry `disabled` and
`cursor-not-allowed`, so reception cannot skip ahead or walk back. BlueDental
posts `check-in` → `start` → `complete` on the appointment, which is where the
times come from.

**Tạo Tái khám (observed 2026-09-06).** Three column heads — Ngày - Nhân sự ·
Dịch vụ đã hoàn tất · Nội dung điều trị — over one row per **finished** công
đoạn; with none it prints *"Chưa có dịch vụ hoàn tất"*. A row carries the date
with Bác sĩ / Phụ tá, the service and its teeth, the note and Danh sách công
đoạn, and beside them a ticked read-only **Hoàn thành**, a disabled **Tải Ảnh**,
**Tái Khám** and **Chi Tiết**.

**What those two buttons open (observed 2026-09-07).** They are two different
dialogs, not the stage dialog:

- **Tái Khám** → the follow-up form. Its teeth are the source công đoạn's,
  offered as toggles with **none ticked** — the reference keeps `content` (the
  source's teeth, for display) apart from `selectedContent` (what the user
  ticked), and only the second reaches the row. Chosen pictures list as
  thumbnails, each with its own remove, under a count label ("2 ảnh").
- **Chi Tiết** → "Chi tiết dịch vụ", read-only, 772px wide, four blocks, footer
  **Đóng** only. It fires `GET /v1/treatment-services/{id}` — the **single**
  service document, not the filtered list — and every fact in
  `CHI TIẾT KẾ HOẠCH` comes off that document, including **Ghi chú**, which is
  the document's own `note`.

  That last one matters and was got wrong once (R-291): the document carries
  `note` at its top level *beside* `patientStages[]`, and each công đoạn in that
  array holds a `note` of its own. Measured 2026-09-07 on a line with three
  finished công đoạn: the printed Ghi chú equalled the **document's** `note`, and
  none of the three stage notes appeared — they are neither joined nor sampled
  here. The công đoạn's note has its own home, the **Nội dung điều trị** column
  of the `Tạo tái khám` row this dialog was opened from.

  Structure of the fields this dialog reads (values omitted):

  ```json
  { "note": "<string|null>", "status": "<code>", "quantity": <number>,
    "originalPrice": <number>, "price": <number>, "discountAmount": <number>,
    "content": [{ "code": <toothNumber>, "selected": <bool> }],
    "selectedContent": [<toothNumber>], "completedContent": [<toothNumber>],
    "staffId": "<string>", "staffDiagnosisId": "<string|null>",
    "staffDiagnosisSecondId": "<string|null>", "adviseStaffId": "<string|null>",
    "adviseStaffSecondId": "<string|null>", "diagnosisId": "<string|null>",
    "patientStages": [{ "id": "<string>", "note": "<string|null>",
                        "status": "<code>", "disabled": <bool>,
                        "isGuarantee": <bool>, "hasReExamination": <bool>,
                        "totalStageCount": <number>, "completedStageCount": <number>,
                        "stageServiceItems": [] }],
    "payment": {}, "serviceDetails": {}, "patientDetails": {} }
  ```

  Note also `staffDiagnosisId` / `staffDiagnosisSecondId` / `adviseStaffId` /
  `adviseStaffSecondId` — the four staff slots behind `THÔNG TIN NHÂN VIÊN`'s
  "Bác sĩ chẩn đoán 1 / Chẩn đoán 2 / Nhân sự tư vấn 1 / Nhân sự tư vấn 2`. All
  four read `—` on the surveyed line, which is why BlueDental's em dashes there
  are parity rather than a gap; it records only the slip's consultant.

**A saved tái khám is a row of its own.** The reference's timeline returns
`type: "re_examination"` beside `type: "stage"`, so the row sits in the treatment
table under its own code `REX001` with a **Tái khám** chip, and its **Công đoạn**
and **Chăm sóc sau điều trị** cells are left **empty** — it is not another công
đoạn on the line, and it prints no Phụ tá line. `SL` comes from the service line
the source stage belongs to. The source stage flips `hasReExamination`. Payload
and endpoint in `docs/clone/api.md`; the model correction is R-267.

**"Danh sách công đoạn" — measured 2026-09-07.** A service declares its own
steps in Danh mục (`service.stages[]` = `{ id, name, value, valueType }`; the
one surveyed had `công d1` at 100.000 fixed and `2` at 20 percent). Those steps
appear twice on this screen:

- **On the công đoạn form**, as checkboxes under "Danh sách công đoạn" — which
  steps this công đoạn will cover. Every box opens **unticked**. A service that
  declares none prints `(Trống)`.
- **In the treatment history row's Công đoạn column**, as the same checkboxes,
  now ticking those steps off as they are done. Toggling one saves immediately
  and toasts **"Cập nhật thành công"** (failure: "Không thể cập nhật công đoạn").

The markup is a `space-y-3` list, each row a `<label>` at `flex items-center
gap-3` / 14px with a **20px** checkbox, `4px` radius, `slate-400` border,
filling `#2671D8` with a white glyph when ticked.

A công đoạn carries them as `stageServiceItems[]` =
`{ stageServiceId, isCompleted, completedAt, staffId }` — so the tick records
**who** and **when**. Ticking again keeps the first stamp; unticking clears both.

Endpoint: `PUT /v1/patient-stages/{id}/stage-service-items`, mirrored locally as
`PUT api/v1/app/treatment-stages/{id}/service-items`. Its payload is the **whole**
list, not the one step that moved, which is what lets one call both tick and
untick — see docs/clone/unknowns.md, the body itself was not observable.

Names are never copied onto the công đoạn: it stores ids and the name is read
from `CatalogServiceStage`, so renaming a step in Danh mục shows through
everywhere at once.

**The tái khám screens mean something else by that heading — measured
2026-09-07 off the reference bundle.** "Tạo tái khám" does **not** show the
service's steps. Its row mapper synthesises at most one entry out of the
finished công đoạn's own Nội dung điều trị:

```js
// chunk 0568b3ed70779de1.js, the l6 row mapper
a = l5(e.content)            // trimmed; a lone "—" counts as blank
stageChecklist: a ? [{ id: `${e.id}-re-examination-stage`, label: a, checked: !1 }] : []
```

So the label is the **note**, never a step name, and there is never more than
one. It renders in two places, differently:

| Where | Ticked | Enabled | Label |
|---|---|---|---|
| The listing row behind "Tạo Tái khám" | never | **disabled** | `font-semibold text-primary` — #2671D8 at weight 600 |
| The form behind that row's `Tái Khám` | starts unticked | **tickable** | plain |

An empty list prints `<p class="text-label">(Trống)</p>`. The form keeps the
source công đoạn's label even though its own Nội dung điều trị starts blank,
because the item is cloned from the listing row rather than rebuilt.

"Tạo bảo hành" takes the other branch of the same mapper, which sets
`stageChecklist: []` and `treatmentContent: ""` outright — so a warranty visit
always reads `(Trống)`.

BlueDental builds this in `stage/reExaminationChecklist.ts` and renders it
through the shared `StageStepList` (`tone="accent"` for the read-only listing).
Whether ticking the box on the form sends anything is **unobserved** — see
docs/clone/unknowns.md.

**Not built:** each step also carries a commission (`earningByStage`,
`earningAmount`, and the step's `value`/`valueType`), and the reference's tick
invalidates its payment queries — so a tick moves the doctor's pay. That reaches
payroll and is out of scope here; recorded in unknowns.md.

**Status chips — measured 2026-09-07, two different sets.** A row of the
treatment table carries **its own** status, not the line's: the timeline returns
`status` per row (`created`, `done`, `replaced` observed), and two rows of one
line were seen reading "Hoàn thành" and "Đang điều trị" at once. Note the
wording: a `created` row reads **"Đang điều trị"**, not "Chưa điều trị", and
`replaced` reads **"Chuyển đổi"**, not "Đã thay thế".

| | Table chip — 32px, radius 8px, 12px/600 | Print pill — 26px, radius 9999px, 12px/500 |
|---|---|---|
| Đang điều trị | `#EFF6FF` on `#1D4ED8` | `#D9EEFF` on `#2671D8` |
| Hoàn thành | `#E7F8EF` on `#12A960` | `#DDF6E8` on `#10A861` |
| Chuyển đổi | `#E6F8FB` on `#1A606B` | not observed — see unknowns.md |

The two sets are **deliberately different**, in tint and in shape; the reference
does not reuse the table's colours on the sheet. These are the reference's own
values, not the app's `--bd-*` palette, so they stay as literals.

**The printed sheet.** "In lịch sử điều trị" holds an off-screen A4 copy —
`max-width: 794px` centred (A4 at 96dpi), `min-height: 980px`, 32px padding —
with a three-column head (`minmax(0,1fr) auto minmax(0,1fr)`): clinic facts left
at 11px, the centred `CHI TIẾT PHIẾU` at 17px/700 with "Ngày D tháng M năm YYYY"
at 12px under it, and Mã KH / Họ và tên right-aligned. Then the six-column table
(Dịch vụ · Ngày điều trị · Nội dung điều trị · Bác sĩ · Phụ tá · Bác sĩ hỗ trợ,
rows ruled `#DCE3EE`, `align-top`), then two `w-44` signature blocks centred with
a 64px gap: role in semibold, *(Ký, họ tên)* italic, and the name 56px below.

That sheet must be portaled to `document.body`, **not** left inside the modal:
AntD renders the modal into a portal wrapper of its own, and a print rule that
hides the body's other children hides that wrapper too — a descendant cannot
un-hide itself past a `display: none` ancestor, which is why printing from
inside the modal produced a blank preview (R-277).

**Accents inside these dialogs follow the clone's primary, on purpose.** The
project owner asked on 2026-09-07 that every chip, floating label and focus ring
in "Đặt mới" and the công đoạn/tái khám dialogs take `--bd-primary` (indigo
`#6366f1`) rather than the reference's `#2671D8`: a modal mixing reference-blue
chips with an indigo Lưu button reads as two accents. This is a **deliberate
divergence** from the reference — do not "fix" it back (R-268).

### Expanded diagnosis editor (hidden state)
- Header text: "Bác sĩ có trách nhiệm thông báo / Những vấn đề răng miệng đang gặp phải – Hiểu về tiến trình của bệnh lý"
- "Đóng" button (collapse panel)

**Diagnosis form fields:**

| Field | Type | Notes |
|-------|------|-------|
| Bác sĩ chẩn đoán 1* | Combobox | Required |
| "Thêm bác sĩ chẩn đoán" | Button | Add second diagnosing doctor |
| Chẩn đoán 2 | Combobox | Optional; "Tắt Chẩn đoán 2" toggle button |

**Dental Chart (Sơ đồ răng) — interactive tooth selector:**

Chart view tabs (4):
- "Chọn Răng" (default) — select individual teeth
- "Hàm Trên" — upper jaw
- "Hàm Dưới" — lower jaw
- "Nguyên Hàm" — full jaw

Tooth type radio:
- "Răng vĩnh viễn" (Permanent teeth) — default selected
- "Răng sữa" (Baby teeth)

Tooth layout: FDI numbering system
- Upper jaw: 18, 17, 16, 15, 14, 13, 12, 11 (left half) | 21, 22, 23, 24, 25, 26, 27, 28 (right half)
- Lower jaw: 48, 47, 46, 45, 44, 43, 42, 41 (left half) | 31, 32, 33, 34, 35, 36, 37, 38 (right half)

Each tooth has:
- Tooth button (clickable) with type label ("Răng hàm" / "Răng trước") and FDI number
- 5 surface buttons around each tooth (mesial, distal, buccal, lingual, occlusal surfaces)

**Diagnosis service form (below chart):**

| Field | Type | Required |
|-------|------|----------|
| Chẩn đoán* | Combobox | Yes |
| Ghi chú | Textbox | No |
| Răng đã chọn | Display | Shows selected teeth or "Chưa chọn răng" |

Action buttons (disabled until form filled):
- "Thêm chẩn đoán"
- "Tạo dịch vụ"
- "Lưu Chẩn Đoán"

**Right column — Diagnosis records table (Phiếu chẩn đoán)**

Table columns (6):

| # | Column (VI) | English | Notes |
|---|------------|---------|-------|
| 1 | Số phiếu | Diagnosis slip no. | e.g. "CD01" |
| 2 | Bác sĩ chẩn đoán 1 | Diagnosing doctor 1 | Doctor name + date |
| 3 | Chẩn đoán 2 | Diagnosis 2 | Doctor name + date (or "Chưa cập nhật") |
| 4 | Răng | Tooth(teeth) | e.g. "Nguyên hàm" + diagnosis label |
| 5 | Ghi chú | Notes | Free text |
| 6 | Thao tác | Actions | "Tạo Dịch Vụ" + edit + "Xoá" |

Pagination: 20/page default; "Hiển thị 1 trên 1 chẩn đoán"

---

**Section 2: Phiếu tư vấn (Consultation slips)**

Header: "Phiếu tư vấn" button + description text:
"Bác sĩ đưa ra các phương pháp can thiệp điều trị. Từ tốt nhất để phù hợp nhất với từng vấn đề đang gặp phải"

Toolbar: "Cột hiển thị" (column visibility toggle)

Consultation table columns (14):

| # | Column (VI) | English | Notes |
|---|------------|---------|-------|
| 1 | (expand) | Row expand | Toggle details |
| 2 | (checkbox) | Select | Multi-select |
| 3 | Ngày | Date | DD/MM/YYYY |
| 4 | Dịch vụ | Service | Service name |
| 5 | Chẩn đoán | Diagnosis | **`<tooth numbers> - <diagnosis>`**, bold in link blue `#2671D8`. Re-measured 2026-09-22 — see below |
| 6 | Nhân sự tư vấn 1 | Counselor 1 | the advise's own staff |
| 7 | Nhân sự tư vấn 2 | Counselor 2 | "-" if none |
| 8 | Bác sĩ chẩn đoán 1 | Diagnosing doctor 1 | the **chẩn đoán's** doctor, not the advisor; "-" when the line has no chẩn đoán |
| 9 | Chẩn đoán 2 | Diagnosis 2 | the chẩn đoán's **second doctor**; "-" if none |
| 10 | Số lượng | Quantity | Integer |
| 11 | Đơn giá | Unit price | VND |
| 12 | Giảm giá | Discount | VND |
| 13 | Thành tiền | Total | VND |
| 14 | Ghi chú tư vấn | Consultation notes | "---" if empty |
| 15 | Thao tác | Actions | "Xoá" |

#### Ô "Chẩn đoán" (đo lại trên staging 2026-09-22)

Một dòng duy nhất, `font-bold text-[#2671D8]`, không có dòng nào khác dưới nó:

```
<số răng, cách nhau bằng ", "> - <tên chẩn đoán>
```

- **Chỉ số răng, không có mặt răng.** Đối chứng: dòng `TV26` mang
  `content` với răng 22 `top`, 23 `right`, 24 `center` — mặt răng có chọn hẳn
  hoi — mà ô vẫn in `12, 11, 22, 23, 24 - vôi răng`.
- **Không có chẩn đoán thì dừng ở số răng**, không có dấu `-` thừa: `13, 12`,
  `12`, `11`.
- Một cú chọn cả hàm in tên hàm: `Hàm trên - vôi răng`.
- `<tên chẩn đoán>` là **tên mục trong danh mục chẩn đoán** (`diagnosis.name`),
  không phải ghi chú của phiếu CD — phiếu CD trong ca quan sát được có
  `note: ""` mà ô vẫn in "vôi răng".

Trước đó bản của ta in `formatTeeth` (kèm mặt răng) rồi luôn nối ` - ` với tên
chẩn đoán hoặc `—`, thành ra `11 - Mặt nhai - —`. Nay dùng `formatToothCodes`.

Ba ô còn lại đo cùng lúc: `Bác sĩ chẩn đoán 1` là **bác sĩ của phiếu CD**
(`patientDiagnosis.staff`) chứ không phải người tư vấn — hai dòng cuối của bệnh
nhân quan sát được có người tư vấn nhưng không có CD nên in `-`, trong khi
`Nhân sự tư vấn 1` vẫn có tên. `Chẩn đoán 2` là **bác sĩ thứ hai của phiếu CD**,
không phải tên chẩn đoán. BE thêm `diagnosisStaffName` / `diagnosisSecondStaffName`
lên `PatientAdviseDto` để hai ô này có cái để đọc.

Pagination: 20/page default; "Hiển thị 1 trên 1 dịch vụ"

**Summary bar (bottom):**
- "TỔNG KẾ HOẠCH"
- "Tổng thành tiền: 0 đ"
- "Tổng tiền: 0 đ"
- "Chọn bác sĩ điều trị" combobox
- Buttons: "Thêm kế hoạch điều trị", "Tạo báo giá", third button (disabled)

---

## Tab 3: Kế hoạch điều trị (Treatment Plan)

URL: `?tab=treatment-plan`
Status: OBSERVED (re-surveyed 2026-09-21 on staging — the tab, its two service
lists, the invoice, the print dialog and the create form; captures in
`reference-private/treatment-plan-tab/`)

> The slip code link, the items in the two summary cards and the ≤640 card head
> open **Chi tiết kế hoạch điều trị** — `/patient/:id/treatment-plan/:planId`,
> documented in `treatment-plan-detail.md` (built 2026-09-07, F-39).

### How this section was measured (2026-09-21)

Alongside the usual DOM and computed-style reading, the reference's own tab
component was read out of its published JavaScript bundle over `fetch` — a read
of a static asset the page had already loaded, no request to its API and no
write of any kind. That is where the exact column list, the money mapping, the
row tint and the status palette below come from; each was then checked against
the rendered page.

### Toolbar (top-left, 2 buttons)

`flex flex-col gap-2 md:flex-row md:justify-start` — stacked full width under
768px, side by side above it.

| Button | Notes |
|--------|-------|
| `+ Tạo kế hoạch mới` | primary, 40px, opens **"Tạo phiếu dịch vụ"** (below). Hidden without `treatmentStage.create`. |
| `👁 Xem tất cả dịch vụ` | secondary (pale blue), opens **"Danh sách dịch vụ"** — every service line of every slip. Hidden without `treatmentStage.read`. |

### Summary widgets (2 cards above table)

Wrapper `flex flex-col gap-3 lg:flex-row lg:items-stretch`. Each card:
`flex flex-1 flex-col rounded-2xl border border-[#DCE3EE] bg-white p-3`.

Head `mb-2 flex items-center gap-2`: a 32px `rounded-lg` icon chip, then the
title at 14/700 uppercase.

- **DỊCH VỤ ĐANG ĐIỀU TRỊ** — chip `bg-orange-default-50` with a
  `clipboard-list` in `#F96B3C`; a badge on the far right, `size-5 rounded-full
  bg-orange-default text-[11px] font-bold text-white`.
- **DỊCH VỤ CÓ CÔNG ĐOẠN GẦN NHẤT** — chip `bg-green-default-50` with a `zap`
  in `#12A960`; **no badge**.

Body `grid grid-cols-2 content-start gap-2` — two columns at every width, the
item text truncating rather than the grid collapsing. **Each card draws at most
four items**; the badge counts every line in treatment, not the four shown. An
empty card renders an empty grid with no placeholder text.

Item: `flex min-w-0 items-center gap-2 rounded-lg border border-[#DCE3EE]
px-3 py-2 hover:bg-[#F6F8FB]`, 57.5px tall, closing with a `chevron-right` 16px
in `text-label`.

- line 1: service name, 13/600 `#1B2A41`, truncated.
- line 2 (`mt-0.5 flex items-center gap-1.5`, 12px):
  - **đang điều trị** — slip code `font-medium text-[#2671D8]`, then the slip
    date in 11px `text-label`.
  - **công đoạn gần nhất** — slip code 600 blue (`hover:underline`), then the
    latest stage note, ellipsised, an em dash when the stage carries none.

An item navigates to `/patient/:id/treatment-plan/:treatmentId` (no `planTab`).

`/patient-treatments/summary` answered `{ active: [], recent: [] }` on every
surveyed record, so BlueDental derives both cards from the slip list (see
unknowns).

### Treatment Plan Table

`Cột hiển thị` (right-aligned above the table, 32px, 13/500) opens the
**"Cấu hình cột"** popover: 240px, `rounded-xl`, shadow
`0 8px 24px rgba(27,42,65,.12)`; a header row, one draggable switch row per
column (`grip-vertical` + label + a 36×20 switch), and a full-width `Lưu`. The
layout is kept in memory only — a reload restores the default.

Columns, default order. "Thêm công đoạn" and "Thao tác" are pinned to the edges
and are not in the popover. Row height 57px (`h-14` + hairline), head 40px on
**white**, hairline `#DCE3EE`, hover `#F6F8FB`.

| # | Column | Width | Cell |
|---|--------|-------|------|
| 1 | Thêm công đoạn | 130 | `+` in a 28px green circle (`bg-green-default-50 text-green-default`, hover inverts) → "Chi tiết phiếu" (công đoạn dialog, see Tab 1) |
| 2 | Số phiếu | min 110 | `DT<n>`, `font-semibold text-[#2671D8] hover:underline` → `/patient/{id}/treatment-plan/{planId}` |
| 3 | *(no header)* | 84 | 16px eye in `#2671D8`, tooltip "Danh sách dịch vụ" → **"Danh sách dịch vụ - DT<n>"** |
| 4 | Bác sĩ tiếp nhận | min 150 | staff name, 13px |
| 5 | Trạng thái - Tiến độ | min 160 | status pill (palette below) |
| 6 | Ngày tạo | min 120 | `DD/MM/YYYY`, 13px `text-label` |
| 7–13 | Tổng phiếu · Giảm giá · Thành tiền · Đã trả · Hoàn tiền · Còn lại · Phải thu | 130 / 110 / 130 … | right-aligned, **13px**, every cell carries the unit: `4.000.000 đ` |
| 14 | Thao tác | 70, sticky right | `In bệnh án` (clipboard) · `Hóa đơn` (receipt) — 32px `rounded-lg bg-blue-default-50 text-[#2671D8]`, on a white backing with `-4px 0 6px -2px rgba(27,42,65,.06)` |

Money cell tones, exactly as the reference paints them:

| Column | Tone |
|---|---|
| Tổng phiếu · Thành tiền · Hoàn tiền | ink `#1B2A41`, weight 500 |
| Giảm giá | `text-label` at the **regular** weight |
| Đã trả | green `#12A960`, 500 — green even at `0 đ` |
| Còn lại · Phải thu | red `#F04438` **only while above zero**, otherwise `text-label` |

Row tint by slip status (the reference's own `rowClass`): a finished slip goes
`bg-green-default-50/60`, a slip under warranty `bg-blue-default-50/60`. The
pinned actions cell stays white either way. It names a red class for a
cancelled slip, but that class is undefined in its own stylesheet, so a
cancelled row renders untinted — BlueDental leaves it untinted too.

#### The money mapping (measured 2026-09-21, three payloads)

The row is built from the slip's `payment` rollup:

```
Tổng phiếu = totalPrice + discount     Đã trả    = totalPaid
Giảm giá   = discount                  Hoàn tiền = totalRefund
Thành tiền = totalPrice                Còn lại   = debt
                                       Phải thu  = max(0, receivable)
```

and the server derives the rollup itself as

```
netPaid    = totalPaid      − totalRefund
debt       = totalPrice     − netPaid    ← everything the slip still owes
receivable = completedValue − netPaid    ← only the finished work, unpaid
totalDue   = receivable                  ← repeated; the reference never reads it
```

The case that separates the two columns: slip DT33 carried a 1.000.000 đ line
nobody had started and answered `debt: 1000000` with `receivable: 0` — "Còn
lại" showed the whole slip while "Phải thu" stayed at zero. "Phải thu" is
clamped in the UI (the reference's own `resolveReceivable`), because the payload
goes negative once a patient has paid ahead of the work.

A **`Chuyển đổi`** line is not charged on the slip: DT33 also held a 909.091 đ
`replaced` line and still reported `totalPrice: 1000000`. BlueDental excludes
`Chuyển đổi` and `Đã chuyển` alongside `Đã huỷ` for the same reason — that work
is billed elsewhere.

#### Status pills (shared by slips and service lines)

| Status | Label | Background | Text |
|---|---|---|---|
| created | Đã tạo | `#F0F3F8` | `#5A6B82` |
| inProgress | Đang điều trị | `#EFF6FF` | `#1D4ED8` |
| pending | Chưa phát sinh | muted | muted |
| done | Hoàn thành | `#E7F8EF` | `#12A960` |
| converted | Chuyển đổi | `#B8E8F4` | `#16626D` |
| transferred | Đã chuyển | `#F5F3FF` | `#6D28D9` |
| guarantee | Bảo hành | `#EFF6FF` | `#1D4ED8` |
| cancelledService | Hủy dịch vụ | `#FEF2F2` | `#F04444` |
| cancelled | Huỷ phiếu | `#FEF2F2` | `#F04444` |

All pills: `rounded-full px-2 py-0.5 text-[12px] font-semibold`. Note the two
wordings for cancelled — a **slip** reads "Huỷ phiếu", a **service line** reads
"Hủy dịch vụ".

Reference pager: `[20 / trang] Hiển thị 1–3 trên 3 kế hoạch … [‹ Trước][1][Sau ›]`
(outlined 32px buttons), paged on the server. **BlueDental uses the app's shared
pager instead** (`useTablePagination`: `20 / trang`, `Hiển thị 1-3/3`, antd
prev/next) — the owner's rule of 2026-09-07 is one pager for the whole app.

### "Tạo phiếu dịch vụ" (Tạo kế hoạch mới — observed on staging, never saved)

Modal **772×577**, title left, `×` right, `Lưu` (primary, save icon) alone in
the footer, right-aligned.

| Field | Notes |
|-------|-------|
| Nhân sự tư vấn 1* | searchable select with a leading search icon; a round 36px `+` beside it opens "Nhân sự tư vấn 2". The only required field the form opens with — the older "Người tạo" chip is gone. Searched on the server, like every picker on this screen. |
| Thêm dịch vụ mới | the voucher dialog's picker: type to search, a `bg-[#EEF5FF]` swap button toggles service ↔ group mode; a group row opens the group, a service row is the value |
| Bác sĩ chẩn đoán 1 / Chẩn đoán 2 | floating-label selects, **disabled, no asterisk**. **Measured 2026-09-22**: they hold the **chẩn đoán's two doctors** — `diagnosisStaffName` and `diagnosisSecondStaffName` of the line, the same pair the table's columns 8 and 9 read (see R-447/R-448). Not the advisor, and not the condition: a line whose chẩn đoán has no second doctor leaves "Chẩn đoán 2" **empty**, which is what the reference screenshot shows. Both are lists of **people** |
| Đơn giá / Số lượng | read-only before a service is picked; quantity starts at 0. **BlueDental keeps them read-only afterwards too** (owner's call, 2026-09-22): the price is the catalog's, and typing over it would put a slip on the books at a figure the catalog does not know |
| Giảm giá | a `%` / `VNĐ` pill toggle (`bg-[#EEF2F7]`, active pill filled) beside the amount |
| Răng | `Răng: Chưa chọn răng` + a 28px `rounded-xl` blue tooth button → **"Chọn răng"**; at least one tooth is required |
| Tình trạng răng | label only — the reference prints `Tình trạng răng:` with **nothing after it** (measured 2026-09-22; an earlier draft echoed the diagnosis name here) |
| Ghi chú | textarea, `min-h-[100px]`, **max 255 characters** |
| Thông tin thanh toán | `Tổng cộng` · `Giảm giá` · `Thành tiền`, recomputed as the fields change |

Saving posts the advisor as the advise's staff. **Corrected 2026-09-22**: both
diagnosis fields are disabled on BlueDental too, and saving writes **only** the
service line and the DT slip — no chẩn đoán (CD) record of its own, which is
what the owner measured on the reference. The create chain lost its
`createDiagnosis` step, and `PatientAdvise.DiagnosisId` /
`PatientDiagnosisId` became nullable (migration `AdviseDiagnosisOptional`) so a
line can exist without one. A line raised from a diagnosis row still carries
both. The slip's doctor falls back to "Nhân sự tư vấn 1" when no diagnosing
doctor was named.

Missing teeth is reported **under the field** ("Vui lòng chọn ít nhất 1 răng"),
not as a toast.

### "Chọn răng" dialog

Tab strip `Răng` · `Hàm trên` · `Hàm dưới` · `Toàn hàm`; under `Răng` a radio
pair `Răng vĩnh viễn` / `Răng sữa` and the FDI chart: 32 permanent (or 20
deciduous) teeth in four quadrants split by hairlines, each with a five-surface
circle (top/right/bottom/left wedges + occlusal centre). Clicking a number
selects the tooth; clicking a wedge selects that surface. A jaw tab hides the
chart and stands for the whole jaw. Footer `Chọn răng`. Switching dentition
clears the picks.

### "Danh sách dịch vụ" — both variants (re-measured 2026-09-21)

1240px wide, six columns, own pager (`20 / trang`, "Hiển thị 1–3 trên 3 dịch
vụ"), empty text "Không có dữ liệu", table `min-w-[1080px]`, head sticky on
`#F6F8FB`.

| Column | Width | Cell |
|---|---|---|
| Dịch vụ | min 180 | the teeth in `font-semibold text-[#165DFF]` over the service name; an em dash when either is missing |
| Chẩn đoán | min 260 | em dash when none |
| Bác sĩ | min 180 | **the line's own treating dentist**, not the slip's |
| Trạng thái | min 180 | the service pill |
| Đơn giá | min 160, right | **net unit price** — the line's amount over its quantity, so at quantity 1 it reads the same as Thành tiền |
| Thành tiền | min 170, right | the line's amount |

The two variants differ in exactly one place: **one slip's list (the eye) prints
the DT code in front of each service name**, in blue 600, and that code opens
the slip's detail screen; **"Xem tất cả dịch vụ" leaves the code off**.

### "Hóa đơn" (the receipt action)

The reference bills **the slip, not its services**: the dialog opens with a
single line named `Kế hoạch điều trị DT<n>`, unit `Răng`, quantity 1, priced at
the slip's Thành tiền, `% thuế` = `Chưa xuất`, tax 0. `Thông tin khách hàng`
(7 fields) and `Thông tin hóa đơn` (6 fields) sit above it; the totals block
reads `Tổng tiền` · `Thành tiền thuế` · `Tổng tiền`; the footer is `Lưu Nháp` +
`Phát Hành`. Its table head is sentence case at 14/500, not the house uppercase.
Lines whose service is `replaced` are left out.

### "In bệnh án" (the clipboard action)

Near-full-width dialog, 78vh of content: a 380px `Chọn file bệnh án` select
(opens on "Bìa hồ sơ bệnh án"), the hint *"Thông tin bệnh nhân được điền từ API;
ô nền vàng vẫn có thể chỉnh trước khi in"*, and a `− 85% Fit +` zoom group; the
sheet renders in an 860px iframe scaled to fit, inside a `rounded-[16px] border
border-[#E0E0E0] bg-[#F5F5F5]` frame. Footer `Đóng` + `In bệnh án`. It is about
the patient, not the row it was opened from.

### Responsive (BlueDental)

At 640px and below the table and both service lists fold into the "Thêm đơn
thuốc" record cards (`RecordCard`): code + pill in the head, the first rows
visible, `Xem thêm` / `Rút gọn` for the money rows, the four row actions as card
buttons, and the same pager under the list. The reference puts only the row's
index in the card head and keeps "Thêm công đoạn" / "Số phiếu" / "Danh sách
dịch vụ" as ordinary rows; BlueDental's head is the app's own. The create dialog
and the tooth chart go single-column.

### Tab strip

The reference's own tab list holds **nine** tabs — Hồ sơ, Chẩn đoán & Tư vấn,
Kế hoạch điều trị, Lịch hẹn, Hình ảnh, Labo, Đơn thuốc, Chăm sóc KH, Lịch sử dư
nợ — each gated by a permission subject. BlueDental has a tenth, **Hóa đơn**,
which the reference no longer carries. Left in place pending the owner's call
(see unknowns).

---

## Tab 4: Lịch hẹn (Appointments)

URL: `?tab=appointment`
Screenshot: reference-private/survey/patient-detail-appointment.png

### Counter Cards (4 cards, top of tab)

| Card | Vietnamese | Value observed |
|------|-----------|----------------|
| 1 | Đã hẹn | 0 |
| 2 | Đã đến | 0 |
| 3 | Đã huỷ | 0 |
| 4 | Trễ hẹn | 0 |

### Toolbar Buttons (top right)

| Button | Style | Notes |
|--------|-------|-------|
| Lịch sử thay đổi | Secondary/outline | View change history |
| Tạo lịch hẹn mới | Primary blue | Opens the **Tạo lịch hẹn** dialog — see survey pass 2026-08-28 (2), §2 |

### Table Columns (6 columns)

| # | Column Header (VI) | Notes |
|---|-------------------|-------|
| 1 | Ngày/ Giờ | Date + time of appointment |
| 2 | Bác sĩ phụ trách | Assigned doctor |
| 3 | Nội dung | Appointment content/purpose |
| 4 | Ghi chú | Notes |
| 5 | Trạng thái | Status badge |
| 6 | Thao tác | Pencil (opens **Cập nhật lịch hẹn**) and a red trash (confirm) — see survey pass 2026-09-05 |

Empty state: "Không có dữ liệu"

#### BlueDental extension (BA, 2026-10-03) — not on the reference

A clock (`HistoryOutlined`, same icon as the toolbar's "Lịch sử thay đổi") sits
in front of the pencil on **every** row; name/tooltip "Lịch sử thay đổi lịch hẹn".
It opens the same history dialog as the toolbar, scoped to that appointment:
`GET appointment-change-log?appointmentId=…` with **no** `fromDate`/`toDate`, so
every change of the appointment shows (a reschedule reads
`DD/MM/YYYY HH:mm → DD/MM/YYYY HH:mm` in Before → After). The week picker is
hidden; the subtitle reads "Mọi thay đổi của lịch hẹn DD/MM/YYYY · HH:mm – HH:mm."
The Hành động / Nguồn / Người filters and the table/timeline switch stay.
Read-only, so the Thao tác column now shows for anyone who can see the tab.
Purpose (BA): let staff see whether the customer moved the appointment.

### Pagination

Options: 5, 10, 20 (default), 25, 50, 100 per page
Text: "Hiển thị 0 trên 0 lịch hẹn"

---

## Tab 5: Hình ảnh (Images)

URL: `?tab=image`
Screenshot: reference-private/survey/patient-detail-image.png

Đo lại **2026-09-05** trên staging, hồ sơ có 3 ảnh cùng một ngày. Nguồn: DOM +
computed styles + bundle client (module `patient-images`). Chỉ thao tác không
ghi: mở dropdown, chọn lọc, bấm "Xóa lọc", mở overlay xem ảnh, bấm "Tải ảnh"
để xem nó mở gì (không chọn file). **Không kéo, không xoá, không tải.**

### Toolbar

`section` bo **16px**, viền `#DCE3EE`, nền trắng, đệm **8px**, rộng theo nội
dung (`w-fit`, 368×44 phần trong). Các control cách nhau **12px**:

| Control | Kích thước | Ghi chú |
|---|---|---|
| Select **Giai đoạn điều trị** (floating label) | 230×40, bo 8px, viền `#DCE3EE`, chữ 14px, chevron 16px | Nhãn nằm trong ô khi rỗng, nổi lên viền (`#5A6B82`/80, 500) khi có giá trị. Đúng **2** lựa chọn: `Trước điều trị` (`before`), `Sau điều trị` (`after`). **Không có giá trị mặc định** — mở tab là "tất cả". |
| Nút **Xóa lọc** (`aria-label`) | 40×40, bo 12px, viền `#DCE3EE`, nền trong suốt, icon lucide `x` 16px, chữ `#1B2A41` | **Chỉ hiện khi đã chọn** một giai đoạn. Bấm → về "tất cả". |
| Nút **Tải ảnh** | 126×44, bo 12px, viền **đứt** `#B9C4D4`, chữ `#2671D8` 14px/500, icon lucide `image-plus` 28px, hover nền `#E7F0FB` | Chỉ hiện với quyền `treatmentImage.create`. Bấm → mở **hộp chọn file của hệ điều hành** ngay (`accept=image/jpeg,image/jpg,image/png`, `multiple`), không có dialog trung gian. Khi đang xử lý: chữ đổi "Đang tải", disabled. |

Bộ lọc **không** ghi vào URL. Chọn giai đoạn → gọi lại API có `&type=`; "Xóa
lọc" → về query không `type` (không gọi lại nếu cache còn).

### Dữ liệu

```
GET /api/v1/patient-images?patientId=<id>&take=25&page=1[&type=before|after]
```

- Infinite scroll: sentinel 16px cuối danh sách, "Đang tải thêm…" khi tải trang sau.
- Ảnh gộp theo **ngày** của `createdAt` (`YYYY-MM-DD`), ngày mới nhất trên cùng.
  Trong ngày giữ **thứ tự API trả** (API trả `ordering` 1, 2, 3 tăng dần).
- Client lọc thêm một lần nữa theo `type`; `type` khác `before`/`after` xếp
  vào `other` ("Khác").
- Có lớp phủ loading (spinner) khi đang fetch / tải / sắp xếp / xoá. Khi rỗng
  mà đang tải: ô rỗng in "Đang tải dữ liệu…".

### Timeline theo ngày

Khối ngoài `space-y-5 relative`, có **đường dọc 1px** `#D6E6F7` chạy suốt
chiều cao tại **left 133px** (mobile: 19px). Mỗi ngày là `section` grid
`190px | 1fr`, gap **24px**:

| Phần | Bản gốc |
|---|---|
| Cột trái | rộng 134px, cao tối thiểu 48px, `position: relative` |
| Nhãn ngày | nền `#BFC3CB`, chữ trắng **14px/500**, đệm `2px 4px`, đặt `left: 28px`, canh giữa dọc; đuôi mũi tên là ô vuông **18px** xoay 45° cùng màu, `right: -8px`, `z-index: -1` |
| Chấm | tròn **20px**, viền trắng 2px, nền `#D6E6F7`, bóng nhẹ, tại `right: -9px` (đè lên đường dọc); trong là chấm **16px** `#3E8AD8` |
| Số ảnh | `p` 14px `#5A6B82`, `padding: 0 0 8px 24px`, `max-width 120px`: "N ảnh" |
| Cột phải | hàng thẻ **ngang** `flex gap-4 overflow-x-auto`, bo **24px**, viền `#DCE3EE`, nền `#F8FBFF`, đệm `16px 16px 20px`, scrollbar mỏng; đây là vùng thả (droppable, `direction: horizontal`) |

### Thẻ ảnh (`article`)

| Phần | Bản gốc |
|---|---|
| Thẻ | **280px**, không co, `flex-col gap-3`, bo **22px**, viền `#DCE3EE`, nền trắng, đệm **12px**, bóng `0 10px 24px rgba(15,23,42,.05)`; đang kéo: viền `#2671D8`, bóng `0 18px 36px rgba(38,113,216,.16)` |
| Ảnh | nút `aria-label="Xem ảnh <tên file>"` bọc `img` tỉ lệ **4:3**, rộng hết thẻ (254×190), `object-cover`, bo **18px**, hover `scale(1.01)` |
| Tên file | 14px/600 `#1B2A41`, 1 dòng (`line-clamp-1`) |
| Thời gian | 12px `#5A6B82`, `dd/MM/yyyy HH:mm` (theo `createdAt`) |
| Hàng nút | căn phải, gap 8px, `margin-top: auto`. Ba nút tròn **36px**: kéo (`grip-vertical`, viền `#DCE3EE`, nền trắng, chữ `#5A6B82`, hover nền `#F6F8FB` chữ `#1B2A41`), xem (`eye`, viền `#DCE3EE`, chữ `#2671D8`, hover chữ `#1E5BB0`), xoá (`trash-2`, nền `#FFF1F1`, chữ `#E5484D`, hover nền `#FFE2E2`, không viền). Icon 16px. |
| Tooltip | "Sắp xếp ảnh" / "Xem ảnh" / "Xóa ảnh" |

Nút kéo chỉ hiện với quyền `treatmentImage.update`, nút xoá với
`treatmentImage.delete`.

### Hành động

- **Xem** (nút mắt hoặc bấm ảnh): overlay lightGallery toàn màn hình, nền đen.
  Toolbar phải: Vẽ chú thích · Xoay phải · Xoay trái · Lật ngang · Lật dọc ·
  Zoom xa · Zoom gần · Đóng; mũi tên "Ảnh trước"/"Ảnh sau" hai bên; tên file
  dưới ảnh; đếm "1 / N"; dải thumbnail **160×96** cách 10px ở đáy, thumb đang
  xem viền xanh. Danh sách trong overlay = **mọi ảnh đang hiển thị (mọi ngày)**,
  mở tại ảnh được bấm. Esc đóng.
- **Kéo sắp xếp**: react-beautiful-dnd, kéo ngang **trong cùng một ngày**
  (thả sang ngày khác bị bỏ qua). Thả → `PUT /api/v1/patient-images/reorder`
  body `{ id, ordering: <vị trí đích, tính từ 1> }`, xong invalidate danh sách.
  Không kéo trên bản gốc — server xếp lại các ảnh còn lại thế nào là
  UNKNOWN_REFERENCE_BEHAVIOR (xem `unknowns.md`).
- **Xoá**: modal xác nhận, tiêu đề "Xác nhận xoá ảnh", nội dung "Bạn có chắc
  muốn xoá ảnh này không?", `DELETE /api/v1/patient-images/{id}`, toast
  "Đã xoá ảnh" / lỗi "Không thể xoá ảnh". Không bấm trên bản gốc.
- **Tải ảnh**: lọc `image/*`; tối đa **10 file/lần** (nhiều hơn → toast lỗi
  nhưng vẫn tải 10 file đầu); client **resize** về tối đa 1600×1600, giới hạn
  5 MB; `type` gửi lên = giai đoạn đang lọc, chưa lọc → `before`; tải **tuần
  tự** từng file `POST /api/v1/patient-images/upload` (multipart `patientId`,
  `type`, `file`, tuỳ chọn `note`, `ordering`); lỗi → toast "Không thể tải ảnh".
- **Tải ảnh — BlueDental lệch bản gốc** (owner 2026-10-28, R-1065). Hai giới
  hạn ở trên là của bản gốc, BlueDental **bỏ cả hai**:
  - **Không giới hạn số file** một lần chọn (bản gốc dừng ở 10).
  - Kiểm tra mỗi file **20 MB** (bằng trần server `PatientImage.MaxSizeBytes`),
    thay vì 5 MB. Ảnh trên 5 MB hoặc trên 1600px vẫn được thu nhỏ trước khi gửi.
    Ảnh hỏng không đọc được thì gửi nguyên, và có thể bị nginx
    (`client_max_body_size 20m`) chặn 413 khi gần sát 20 MB.
  - Vẫn gửi **tuần tự** từng file. Trong lúc gửi, nút đổi thành
    "Đang tải x/y" và bị khoá. Lưới ảnh chỉ tải lại **một lần**, khi cả lô xong.
  - File bị từ chối (sai loại, quá 20 MB): **một** toast cho mỗi lý do. Toast
    nêu tên 3 file đầu, các file còn lại ghi "… và n tệp khác". Các file hợp
    lệ vẫn được tải lên.
  - Server từ chối giữa chừng → **dừng** lô và hiện toast "Lỗi khi tải {tên} —
    đã tải lên x/y ảnh". Các ảnh đã lên vẫn giữ. Nếu cả lô chỉ có 1 file thì
    toast vẫn là "Không thể tải ảnh".
  - Tải xong không có toast báo thành công (như trước).

### Rỗng

Khung bo **28px**, viền **đứt** `#D6E6F7`, nền `#F8FBFF`, đệm `64px 24px`, canh
giữa: "Không có ảnh trong bộ lọc đã chọn" (15px/600 `#1B2A41`) và "Hãy đổi bộ
lọc hoặc tải thêm ảnh để tiếp tục." (13px `#5A6B82`, cách 4px). Không có icon.
Khung **không** kéo dài hết màn hình — chiều cao theo nội dung.

### Chụp ảnh (mở rộng BA, không có trên bản gốc)

BA yêu cầu 2026-10-19 (R-989). Bản gốc **không** có nút này. Mọi chi tiết dưới
đây là quyết định của BlueDental đã được owner duyệt, không phải quan sát từ
bản gốc.

- **Nút "Chụp ảnh"**: nằm ngay cạnh "Tải ảnh", cùng kiểu ô (icon camera 28px).
  Hiện cùng điều kiện với "Tải ảnh": tài khoản không có quyền thêm ảnh thì
  không thấy cả hai nút. Server vẫn trả **403** khi tài khoản đó tải ảnh lên,
  nên việc ẩn nút không phải là lớp chặn.
- **Không có camera**: trang hỏi `enumerateDevices` ngay khi mở tab (không bật
  hộp xin quyền).
  - Không thấy camera → nút vẫn hiện nhưng **mờ**. Rê chuột hoặc Tab tới sẽ
    hiện tooltip "Không tìm thấy camera trên thiết bị này".
  - Trang mở qua HTTP thường → tooltip "Camera chỉ dùng được khi truy cập qua
    HTTPS".
  - Cắm hoặc rút webcam / camera nội soi khi đang mở trang → nút đổi trạng
    thái ngay (`devicechange`).
- **Dialog "Chụp ảnh"**: một dialog dùng chung cho máy bàn, máy tính bảng và
  điện thoại (`getUserMedia`), rộng tối đa 960px. Không dùng `capture` của
  input file.
  - Phụ đề "Ảnh được lưu vào giai đoạn: {giai đoạn}". Từ 2026-11-03, giai
    đoạn là cột chứa nút camera (xem "Ba cột giai đoạn" bên dưới). Trước đó
    giai đoạn lấy theo bộ lọc đang chọn, chưa lọc thì là "Trước điều trị".
  - Camera bật khi dialog mở và tắt khi dialog đóng.
  - Có từ 2 camera trở lên thì hiện ô chọn camera; lựa chọn được nhớ trên máy
    (localStorage).
  - Lỗi quyền hoặc camera đang bận hiện thông báo kèm nút "Thử lại".
- **Chụp nhiều ảnh**: mỗi lần bấm "Chụp" lóe sáng khung hình và thêm một ảnh
  vào dải bên phải, cách khung camera 20px.
  - Mỗi ảnh có nút × để bỏ.
  - **Không giới hạn số ảnh** (owner 2026-10-28, R-1065; trước đó tối đa 10).
    Dải xếp lưới ô 96px, cao tối đa 176px (khoảng 2 hàng). Nhiều hơn thì dải
    tự cuộn, và mỗi ảnh mới chụp sẽ cuộn dải xuống cuối cho thấy ảnh đó.
  - Chân dialog ghi "Đã chụp n ảnh".
- **Ảnh chụp**: JPEG chất lượng 0.92, cạnh dài tối đa **1600px** (cùng trần
  với "Tải ảnh"). Tên file là `chup-anh-YYYYMMDD-HHmmss-n.jpg`. Ảnh đi qua
  đúng đường tải của "Tải ảnh": kiểm tra 20 MB, thu nhỏ, rồi
  `POST /api/v1/app/patient-images` từng file.
- **"Tải lên (n)"**: gửi cả lô. Trong lúc gửi, nút lưu ghi "Đang tải x/y". Ảnh
  nào lên được thì rời khỏi dải và có toast "Đã tải lên n ảnh".
  - Lên hết → dialog đóng.
  - Lỗi một phần → dialog ở lại với những ảnh chưa lên để thử lại.
  - Đang tải thì không đóng được dialog.
- **"Hủy"**: bỏ hết ảnh chưa tải và tắt camera.

### Ba cột giai đoạn (mở rộng BA, 2026-11-03)

BA yêu cầu 2026-11-03, kèm bản thiết kế "Hình ảnh – demo 50 ảnh mỗi giai đoạn".
Bản gốc **không** có bố cục này. Phần này thay cho "Timeline theo ngày" và
"Thẻ ảnh" ở trên; các thao tác (xem, kéo sắp xếp, xoá, tải dần khi cuộn) giữ
nguyên.

Chỉ làm theo bố cục của bản thiết kế. Các chức năng mới trong bản đó **chưa
làm**: tag (tìm theo tag, gắn tag), Thu gọn/Mở tất cả, cỡ ảnh Nhỏ/Lớn, Chọn
nhiều/xoá hàng loạt, ô kéo thả, sửa ghi chú trong trình xem, và Hoàn tác sau
khi xoá. Hộp xem trước khi tải ảnh và tìm theo ghi chú đã làm sau đó (xem hai
mục ngay dưới).

- **Giai đoạn thứ ba "Trong điều trị"**: enum `PatientImageType.During = 3`.
  Số 3 đặt sau `Before = 1` và `After = 2` để ảnh đã lưu giữ đúng giai đoạn;
  không cần migration vì cột `Type` là `smallint`. Combobox "Giai đoạn điều trị"
  và các cột đều xếp theo thứ tự Trước, Trong, Sau.
- **Bố cục**: ba cột bằng nhau, cách nhau 14px, bo góc 14px.
  - Đầu mỗi cột tô màu riêng: Trước xanh dương `#2563eb`, Trong cam `#d97706`,
    Sau xanh lá `#16a34a`. Trên đầu cột có ô số 1/2/3, tên giai đoạn và dòng
    "n ảnh · d ngày chụp". Số ngày chỉ hiện khi đã tải hết các trang, nếu chưa
    thì chỉ hiện "n ảnh".
  - Bên phải đầu cột là "Tải ảnh" (nền màu của giai đoạn) và nút camera 34px.
  - Mỗi cột tự cuộn bên trong và cao bằng phần còn lại của màn hình.
  - Tiêu đề ngày (ngày + nhãn "n ảnh") dính ở đầu cột khi cuộn.
  - Ảnh là ô vuông trong lưới `auto-fill minmax(72px, 1fr)`, khoảng 5 ảnh một
    hàng. Góc dưới trái có số thứ tự, đếm liên tục qua mọi ngày của cột.
  - Nút kéo (trái) và nút xoá (phải) hiện khi rê chuột; trên màn hình cảm ứng
    thì luôn hiện. Bấm vào ảnh là mở trình xem. Nút con mắt và dòng tên
    file/giờ đã bỏ; rê chuột lên ảnh hiện tooltip "giờ chụp · ghi chú" (không có tên file).
- **"Tải ảnh" / "Chụp ảnh" theo cột**: ảnh được lưu vào giai đoạn của cột chứa
  nút, không còn lấy theo bộ lọc. Thanh công cụ trên cùng chỉ còn combobox và
  nút "Xóa lọc".
- **Bộ lọc**: chọn một giai đoạn thì chỉ còn cột đó, rộng hết trang, ảnh to hơn
  (`minmax(120px, 1fr)`). "Xóa lọc" trả lại cả ba cột.
- **Dữ liệu**: mỗi cột có feed riêng `GET /patient-images?type={1|2|3}`, 25 ảnh
  mỗi trang, tải dần khi cuộn trong cột.
  - Kéo sắp xếp chỉ đổi chỗ trong cùng một ngày của cột, giống khi đang lọc một
    giai đoạn trước đây.
  - Trình xem chỉ lật qua lại các ảnh trong cột đó.
- **≤1100px**: các cột xếp chồng lên nhau. Mỗi cột cao tối đa
  `min(75vh, 640px)` và tự cuộn bên trong, để cột sau vẫn tới được mà không
  phải cuộn hết cột trước.

### Tải ảnh lên qua hộp xem trước (BA, 2026-11-03)

Hộp này theo bản thiết kế "Tải ảnh lên · {giai đoạn}". Bản gốc không có, ở
bản gốc chọn file xong là gửi luôn.

- Chọn file ở "Tải ảnh" của một cột thì **chưa gửi gì**. Hộp xem trước mở ra,
  rộng tối đa 640px, gồm:
  - "{n} ảnh đã chọn" và "+ Chọn thêm ảnh".
  - Lưới ảnh thu nhỏ 64px, mỗi ảnh có nút × để bỏ. Nhiều hơn khoảng 3 hàng thì
    lưới tự cuộn.
  - Ô "Ghi chú" tối đa 1000 ký tự.
  - Chân hộp có "Hủy" và "Tải lên {n} ảnh".
- File sai loại hoặc quá 20 MB bị loại **ngay lúc chọn**, có toast cho từng lý
  do như trước, nên không bao giờ vào hộp.
- **Một ghi chú cho cả lô**: khi chọn từ 2 ảnh, chân hộp ghi "Ghi chú được áp
  dụng cho cả {n} ảnh."
  - Mỗi ảnh vẫn là một `POST` riêng, và mỗi `POST` đều mang cùng `note`.
  - Server cắt khoảng trắng hai đầu; ghi chú để trống thì lưu là không có ghi
    chú (`PatientImage.NormalizeNote`).
- Gửi xong:
  - Ảnh nào lên được thì rời khỏi hộp, kèm toast "Đã tải {n} ảnh lên {giai đoạn}".
  - Lên hết thì hộp đóng.
  - Lỗi giữa chừng thì hộp ở lại với những ảnh chưa lên, ghi chú vẫn giữ, để
    gửi lại.
  - Đang gửi thì không sửa được và không đóng được.
- "Chụp ảnh" vẫn đi đường cũ, không có ô ghi chú.
- Ghi chú hiện dưới tên file trong trình xem, và trong tooltip của ô ảnh.

### Tìm ảnh theo ghi chú (BA, 2026-11-03)

- Ô "Tìm ảnh theo ghi chú…" rộng 300px, nằm bên trái combobox giai đoạn. Ở
  ≤640px nó chiếm hết chiều ngang.
- Chờ 300ms sau khi ngừng gõ mới gửi, rồi **mỗi cột hỏi server**
  `GET /patient-images?type=…&filter=…`; không lọc trên giao diện.
  - Server bỏ khoảng trắng hai đầu, gộp các khoảng trắng liền nhau, và không
    phân biệt hoa thường.
  - `unaccent()` áp lên cả hai phía, nên "rang 16 sau" tìm được "Răng 16 sâu".
  - Ảnh không có ghi chú không bao giờ khớp.
- Khi đang tìm, đầu cột ghi "{n} ảnh khớp tìm kiếm". Cột không có ảnh khớp thì
  ghi "Không có ảnh khớp với tìm kiếm."
- Tìm kiếm dùng chung được với bộ lọc giai đoạn.

### Chọn nhiều để xoá (yêu cầu phòng khám, R-1277)

Phòng khám hỏi 2026-11-23: tải nhầm nhiều ảnh thì phải xoá từng ảnh một. Bản
gốc không có chức năng này. Đây là mở rộng: UNKNOWN_REFERENCE_BEHAVIOR không áp
dụng vì không có gì để đối chiếu.

- **Ô chọn** ở góc dưới phải thẻ ảnh. Góc trên trái đã có nút kéo, góc trên
  phải có thùng rác.
  - Ô tròn 22px, viền trắng, có vòng tối bên ngoài, nền tối như nút kéo. Nhờ
    vậy ảnh trắng vẫn nhìn rõ ô chọn.
  - Ô chỉ hiện khi rê chuột, và chỉ khi tài khoản có quyền xoá ảnh.
  - Chip X-quang cùng góc thì ẩn đi khi đang rê chuột, và lên góc trên khi
    đang chọn.
- **Đang chọn** (theo từng cột, mỗi lần một cột):
  - Bấm vào ảnh là chọn hoặc bỏ chọn, không mở trình xem. Shift+bấm chọn cả
    dãy, tính từ ảnh chọn trước đó.
  - Nút kéo, thùng rác và "Tải ảnh"/"Chụp ảnh" ẩn đi; kéo sắp xếp bị tắt.
  - Ảnh đã chọn có viền xanh, lớp phủ và ☑.
  - Ảnh công đoạn quá ngày tải lên không xoá được (R-1111). Ảnh đó bị làm mờ,
    hiện 🔒, kèm tooltip "Ảnh công đoạn chỉ xoá được trong ngày tải lên".
- **Đầu ngày** có ô "Chọn cả ngày". Ô hiện khi rê chuột vào đầu ngày, và luôn
  hiện khi đang chọn.
- **Thanh chọn** thay cho đầu cột và **cao đúng bằng đầu cột** (61px), để ảnh
  bên dưới không nhảy. Nút "Xoá N ảnh" cao 34px như nút "Tải ảnh". Thanh gồm:
  - `✕` thoát (Esc cũng thoát);
  - "N ảnh đã chọn";
  - ô "Chọn tất cả": chọn những ảnh đã tải về của cột;
  - nút đỏ "Xoá N ảnh".
  - Bỏ hết các ảnh đã chọn thì cũng thoát.
- **Thoát chọn tự động** khi đổi ô tìm kiếm hoặc bộ lọc giai đoạn, để không xoá
  những ảnh đã chọn mà không còn thấy trên màn hình.
- **Điện thoại hoặc máy tính bảng:** nhấn giữ 500ms vào một ảnh là vào chế độ
  chọn.
- **Hộp xác nhận** "Xoá N ảnh?":
  - hiện tối đa 8 ảnh nhỏ, phần còn lại ghi "+N";
  - nút xoá bị khoá và có spinner trong lúc chờ;
  - thông báo "Đã xoá N ảnh" chỉ hiện sau khi server trả lời;
  - không hoàn tác được.
- **API** `POST /api/v1/app/patient-images/delete-many` với body `{ ids: Guid[] }`
  (1–500 ảnh).
  - Quyền `TreatmentImage.Delete` và kiểm tra chi nhánh của từng ảnh.
  - Áp các luật R-1111 (công đoạn quá ngày) và R-1186 (công đoạn đã khoá).
  - **Tất cả hoặc không ảnh nào:** chỉ cần một ảnh sai id, khác chi nhánh hoặc
    bị khoá là không xoá ảnh nào.
  - File trên MinIO chỉ bị xoá sau khi giao dịch đã commit.
  - Mỗi ảnh công đoạn ghi một dòng lịch sử, như khi xoá từng ảnh.


### Thư mục (nhóm phòng khám, F-98 / R-1323)

- Mỗi cột giai đoạn có nút **Thư mục mới** cạnh Tải ảnh / Chụp ảnh. Chỉ một
  cấp. Lưới thư mục nằm trên cùng thân cột; ảnh lẻ vẫn chia theo ngày bên dưới.
- Biểu tượng thư mục kiểu Windows: có ảnh thì ló ảnh mới nhất giữa hai lớp bìa,
  trống thì vàng trơn và ghi "Trống"; có ảnh ghi "N ảnh".
- Bấm thư mục để mở: đầu cột thành "← {tên}" + "{giai đoạn} · N ảnh". Tải ảnh,
  Chụp ảnh và sắp xếp đều làm trong thư mục đang mở.
- Nút ⋯ trên thư mục: **Đổi tên** (quyền sửa), **Xoá thư mục** (quyền xoá) —
  ảnh trong thư mục được đưa ra ngoài cột, không ảnh nào bị xoá.
- Thanh chọn có **Chuyển vào thư mục**: chọn thư mục khác của cùng cột, hoặc
  "Đưa ra ngoài thư mục" khi đang ở trong một thư mục.
- Tìm kiếm ở gốc cột quét cả ảnh trong thư mục (lưới thư mục ẩn khi đang tìm).
- Đây là yêu cầu của phòng khám, không phải quan sát từ bản gốc.

---

## Tab 6: Labo

URL: `?tab=labo`
API: `GET /api/v1/clinic-orders?patientId=...&branchId=...&page=1&perPage=20&orderBy=createdAt:desc[&statusClinic=created|continue|guarantee]`
Status API: `GET /api/v1/clinic-order-status?patientId=...&branchId=...`

Surveyed again on staging 2026-09-05 with a patient that has two orders (a
"Đặt mới" parent and a "Làm tiếp công đoạn" child). Everything below is
read-only observation; no form was saved. Screenshots (patient data, never
committed): `reference-private/labo/ref-labo-*.png`.

### Counter Buttons (3, top-left — toggle filters)

| Label (VI) | API field | `statusClinic` filter | Color |
|-----------|-----------|-----------------------|-------|
| {N} Đơn hàng mới | `created` | `created` | Green |
| {N} Tiếp tục công đoạn | `continue` | `continue` | Amber |
| {N} Bảo hành | `guarantee` | `guarantee` | Red/Pink |

- Counts come from `/clinic-order-status` → `{ created, guarantee, continue, total }`
  and are counted on **`statusClinic`** (Tình trạng mẫu), not on `status`.
- Clicking a counter re-queries the list with `&statusClinic=<code>` and the
  pager text follows ("Hiển thị 1 trên 1 phiếu labo"); the active counter gets
  an extra blue outline. Clicking it again clears the filter (the unfiltered
  list comes back from cache, no new request). Only one counter is active at a
  time.
- Drawn as the same stat cards the Lịch hẹn tab uses (count over label, tinted
  border + pale fill per colour). Local shares the `.pd-stat` classes with that
  tab (R-313); the reference's three cards are equal-width (~112–115px, ~48px
  tall), ours size to their label like the Lịch hẹn ones.

### Toolbar (top-right)

| Button | Style | Behaviour |
|--------|-------|-----------|
| Tạo phiếu Labo | Primary blue, box icon | Sets `?laboModal=new-order` and opens the tabbed order dialog (below) |

### Table Columns (10 columns)

| # | Column Header (VI) | Cell |
|---|-------------------|------|
| 1 | Mã phiếu labo | `code`. Existing rows show `LABO_DTS67` (`LABO_` + treatment-service code); the estimate endpoint now hands out `LABO-YYYYMMDDn`. A continue/warranty child row shows the **same code** as its parent |
| 2 | Ngày gửi / Tình trạng mẫu | `createdAt` as `DD/MM/YYYY HH:mm`, then a `statusClinic` pill (`Mẫu mới`, `Tiếp tục công đoạn`, `Bảo hành`, …) |
| 3 | Ngày giao / Trạng thái Labo | `estimatedDeliveryDate` as `DD/MM/YYYY HH:mm`, then a `status` pill (`Đơn hàng mới`, …) |
| 4 | Bác sĩ chỉ định | `staff.name` |
| 5 | Nhà cung cấp | `labo.name` |
| 6 | Vật liệu | `material.name` |
| 7 | Số răng | `toothContents` joined with `, ` |
| 8 | Số lượng | number of teeth |
| 9 | File Labo gửi về | Button `Xem file -` (disabled) when `images` is empty; with images the button opens a lightbox (see labo.md, not observed with data here) Staging (2026-09-08) draws it as a yellow folder icon on every row. Local: the folder, greyed while `attachmentUrl` is empty, opening the file in a new tab otherwise (R-314). Local title **File**, 76px, cells keep their 15px bold (BA 2026-12-21, R-1394) |
| 10 | Thao tác | three icon buttons: `Xem chi tiết` (eye), `Tiếp tục công đoạn` (plus), `Bảo hành` (green gift/shield icon) Local: eye, plus and shield as the text icon buttons with tooltips the other patient tables use; the eye opens the read-only modal below (R-318) |

Pill labels and tones for the ten status codes: `docs/clone/pages/labo.md` §2.5.

Empty state: "Không có dữ liệu"

### Pagination

Options: 5, 10, 20 (default), 25, 50, 100 per page
Text: "Hiển thị 1–2 trên 2 phiếu labo" (no rows: "Hiển thị 0 trên 0 phiếu labo")

### "Xem chi tiết" — read-only modal "Thông tin chung"

No extra request; the row object is rendered. Same layout as the `/labo`
detail modal (labo.md §2.6): uppercase section headings THÔNG TIN CHUNG
(Bác sĩ chỉ định · Khách hàng · Ngày sinh), THÔNG TIN LABO (Nhà cung cấp ·
Ngày gửi · Ngày nhận dự kiến), THÔNG SỐ LABO (Vật liệu · Đường hoàn tất ·
Khớp cắn · Kiểu nhịp · Chỉ định · Ghi chú), CHI TIẾT PHIẾU (Dịch vụ điều trị ·
Loại phục hình · Răng · Màu chi tiết · Số lượng), then a TRẠNG THÁI pill.
Footer: `In Phiếu Labo` (outline, printer icon) and `Đóng`. A hidden print
sheet titled "PHIẾU ĐẶT HÀNG LABO" is rendered for the print button.
Unlike `/labo`, the patient tab's modal has **no** status select and no Lưu.

Measured on staging 2026-09-08 (`reference-private/labo/labo-detail-survey.json`):
dialog 772px, two 350px columns 24px apart, block title 16px/600 uppercase,
row = 140px label (500) + value 12px after it, 8px between rows, 12px between
a block's parts; the TRẠNG THÁI pill is the table's tone at 32px, radius 8.
The sheet is Times New Roman: the shared letterhead grid (clinic block · title
+ "Ngày d tháng m năm yyyy" + `Số: <code>` · patient block), then two-column
blocks THÔNG TIN ĐƠN HÀNG / THÔNG SỐ CHUNG, a CHI TIẾT PHỤC HÌNH rule with two
more columns, and one signature block at the right (Người đặt hàng / (Ký xác
nhận) / the dentist). Missing values print as `—`; on screen they stay blank.
"Loại phục hình" and "Lựa chọn dịch vụ" both showed the same value on staging
— see unknowns.

**Local (R-318)**: `LaboDetailDialog` (+ `LaboDetailFacts`, `LaboPrintSheet`,
`laboOrderFacts`) on the row's eye, plain component state, no URL param. The
modal keeps the app's 16px dialog title rather than the reference's 24px. The
"Ghi chú" row of THÔNG SỐ LABO is not drawn: the local order has one free-text
field, shown under Chỉ định. `In Phiếu Labo` is disabled until the branch info
has loaded, then sets `document.title` to `phieu-labo-<code>`, adds
`body.pd-printing` and calls `window.print()`; `afterprint` restores both. Both
"Loại phục hình" and "Lựa chọn dịch vụ" print `laboServiceName`. Real-stack
`e2e/labo-detail.spec.ts`.

### Order dialog (`?laboModal=new-order | continue-process | warranty[&laboRowId=<id>]`)

~770 px wide, title = active tab, three pill tabs `Đặt mới` ·
`Làm tiếp công đoạn` · `Bảo hành`, footer `Lưu` (primary, save icon).
Lookups fired on open (structure in `docs/clone/api.md` → Labo → "Patient tab:
list, counters and the create flow"): taxonomy `serviceMaterial`, `line`,
`joint`, `bridge`; `staff/list …&isDoctor=true` (403 for the surveyed
account); patient treatments; treatment services with
`status=created,inProgress`; suppliers.

**Đặt mới** (two-column grid, MUI outlined fields, `*` on required):

| Field | Control | Notes |
|-------|---------|-------|
| Tên khách hàng* | disabled select | `code - name` of the current patient |
| Kế hoạch điều trị* | searchable select | options `DT<code> - <staff.name>` from patient-treatments; choosing one refetches treatment services with `patientTreatmentId`; a `done` plan yields no services; clear icon "Xóa lựa chọn" |
| Dịch vụ điều trị* | searchable select | options `<service.code> - <service.name>` (one per treatment service, duplicates allowed). Can be chosen without a plan — the plan field is then auto-filled (the reference prints the raw plan id in that case) |
| Bác sĩ chỉ định* | searchable select | doctors; empty on staging because the staff list returned 403 |
| Số phiếu Labo* | disabled text | empty until a treatment service is chosen, then `GET /clinic-orders/estimate-code?branchId=` → `LABO-202609051` |
| Ngày gửi* / Giờ gửi* | date (`DD/MM/YYYY`) + time (`HH:mm`) | prefilled today / now |
| Nhà cung cấp* | searchable select | from `labos/?branchId=&perPage=100&orderBy=name:asc` |
| Ngày nhận dự kiến* / Giờ nhận* | date + time | empty |
| Lựa chọn dịch vụ* | list + search icon | the icon reveals a popover search box "Tìm dịch vụ"; list shows "Không có dữ liệu" on staging — it is the labo-service list for the chosen treatment service (`service.laboIds`, empty on staging) |
| Vật liệu* | list + search icon | "Chọn dịch vụ trước" until a labo service is chosen |
| Răng:* | `Chọn tất cả` checkbox + one toggle button per tooth | "Chọn dịch vụ điều trị trước" until a treatment service is chosen; teeth come from the treatment service's `content[].code` (e.g. 12, 11, 22), all selected by default. Un-toggling a tooth unticks Chọn tất cả and Số lượng drops by one |
| Màu răng | text | |
| Số lượng* | disabled text | = number of selected teeth |
| Khớp cắn / Đường hoàn tất / Kiểu nhịp | searchable selects | taxonomy `joint` / `line` / `bridge` |
| Nội dung | multiline text | |
| Tải ảnh | dashed upload tile | |

**Làm tiếp công đoạn** and **Bảo hành** (toolbar entry): only
`Chọn phiếu dịch vụ Labo*` (options `Phiếu dịch vụ Labo #<code>` for every
order of the patient, children included) and Lưu stays disabled until one is
chosen. Entering from a row action prefills that field and shows the rest:

| Field | Notes |
|-------|-------|
| Kế hoạch điều trị / Dịch vụ điều trị / Số phiếu Labo | disabled textboxes (`DT35 - BS Minh`, service name, `LABO_DTS67` — the child keeps the parent's code) |
| Bác sĩ chỉ định*, Nhà cung cấp* | prefilled from the parent |
| Ngày gửi*/Giờ gửi* (continue) · Ngày bảo hành*/Giờ bảo hành* (warranty) | prefilled today / now |
| Ngày nhận dự kiến* / Giờ nhận* | empty |
| Radio `Theo vật liệu cũ` (default) | shows "Dịch vụ hiện tại: <labo service>" and "Vật liệu: <material>" |
| Radio `Thay đổi vật liệu mới` | swaps in the `Lựa chọn dịch vụ labo*` + `Vật liệu*` lists from Đặt mới |
| Răng, Màu răng, Nội dung, Số lượng, Tải ảnh | as Đặt mới, prefilled from the parent |

#### Child form details (staging, 2026-09-08 — patient with three orders)

Re-surveyed with clicks and two real saves on staging (both rejected by the
server, nothing created). Screenshots: `reference-private/labo/ref-warranty-*.png`.

- **URL contract**: choosing an order in `Chọn phiếu dịch vụ Labo*` pushes
  `&laboRowId=<id>`; switching tabs keeps `laboRowId` and only swaps
  `laboModal`; the ✕ removes both params. Opening with `laboRowId` fires
  `GET /v1/clinic-orders/{id}` and the row's fields come from that response.
- The option list contains **every** order of the patient, cancelled ones and
  duplicate codes included (two "Phiếu dịch vụ Labo #LABO_DTS86" entries).
- First field of the prefilled block is `Tên khách hàng*` (disabled select,
  `code - name`), followed by `Kế hoạch điều trị*` (`DT<code> - <staff>`),
  `Dịch vụ điều trị*` (service name), `Bác sĩ chỉ định*` (editable select;
  prefilled even though `staff/list` returned 403), `Số phiếu Labo*`,
  `Ngày bảo hành*`/`Giờ bảo hành*` (continue tab: `Ngày gửi*`/`Giờ gửi*`),
  `Nhà cung cấp*`, `Ngày nhận dự kiến*`/`Giờ nhận*`.
- `Thay đổi vật liệu mới` swaps the two summary lines for the chip strips
  `Lựa chọn dịch vụ labo*` (search icon, "Không có dữ liệu") and `Vật liệu*`
  ("Không có vật liệu"), fetching `taxonomy?group=serviceMaterial` and
  `taxonomy/service-materials/list?taxonomyId=<parent serviceId>` on demand.
- Save: `POST /v1/clinic-orders` — payload and the two server rules
  (`Dịch vụ điều trị đã hoàn tất…`, `Vui lòng chọn vật liệu.`) are in
  `docs/clone/api.md`. The error `message` shows in a red toast; the dialog
  stays open with its values.

Measurements (1600×900):

| Part | Value |
|------|-------|
| Dialog | 772 wide, radius 16, shadow `0 20px 60px rgba(0,0,0,.2)`; header 61 high, padding `12px 12px 12px 24px`, title 24/36 600; body padding `12px 24px 24px`, scrolls; footer padding `14px 24px`, Lưu 40 high, radius 8, icon gap 8 |
| Pill tabs | track `bg #EEF3F8`, radius 8, padding 4, 40 high; pills 14/20 500, padding `8px 16px`, radius 8, active = primary bg + white text |
| `Chọn phiếu dịch vụ Labo*` | 350 wide, 40 high, radius 8, margin-top 24 |
| Field grid | 2 columns 349 + 349, gap 20, margin-top 24; date/time cells are a nested grid `minmax(0,1fr) 140px`, gap 16 |
| Disabled field | `bg #F3F6FA`, border `#CBD5E1`, text `#5A6B82`, cursor not-allowed, opacity 1 |
| Radio row | label "Lựa chọn dịch vụ:" 14/21 600, radios 16 px, option text 14/21 500, flex-wrap gap 16, margin-top 16 |
| "Dịch vụ hiện tại:" / "Vật liệu:" | one `<p>` each, 14/21, bold label + value with `margin-left 16`, 16 apart |
| Răng row | `flex items-center gap-3 overflow-x-auto pb-1`; label 14/21 600; `Chọn tất cả` 13 px + 20 px checkbox; tooth chip 36×30, radius 4, 13/19.5 600, active = primary bg; no line picked → a plain `<p>` "Chọn dịch vụ điều trị trước" 14/400 label grey, no checkbox |
| Chip strips (Lựa chọn dịch vụ / Vật liệu) | two-row grid `grid-auto-flow: column; grid-template-rows: repeat(2, max-content)`, gap 8, min-height 40, scrollbar hidden, snap-x; a 32 px round arrow each side (border `--pd-dash-soft`, opacity .45 when it has nothing left), `scrollBy(±280)`; chip 13/500 on the soft bg, padding `6px 16px`, active = primary; clicking the active chip lets go of it |
| Màu răng / Số lượng / Khớp cắn / Đường hoàn tất / Kiểu nhịp | same 2-column grid; 40 high |
| Nội dung | textarea 92 high, padding 12, radius 8, full width |
| Tải ảnh | 80×80 tile, `1px dashed #B9C4D4`, radius 8, primary-coloured icon, margin-top 12 |

Responsive (viewport 640): the dialog becomes full-screen (640×900, radius
0), header 53 high, body padding `20px 16px 24px`; the field grid drops to
one column (the date/time pairs keep `1fr 140px`); the pill track and the
order select keep their 350 px width; the tooth row scrolls horizontally.

### Local implementation (2026-09-08)

`PatientLaboTab` → `LaboOrderTabsDialog` (shared `PillTabs`, URL-driven with
`replace` so the three pills and ✕ leave no history entries) in
`components/patient-detail/labo/`. "Đặt mới" is the same form the công đoạn
dialog raises (`useLaboOrderForm` + `LaboOrderFields` + `LaboChipStrips`),
with `LaboNewOrderHeader` → `LaboSourcePickers` picking the plan, its open
line and the doctor when there is no công đoạn behind it. The two child pills
share `LaboChildForm`
(`LaboChildHeader`, `LaboMaterialChoice`). Server: `LaboOrder.CreateChild`,
`ParentOrderId`, `POST /api/v1/app/labo-orders` with `kind` 2|3 +
`parentOrderId`; the child keeps the parent's code, so the code is unique only
among parents.

| Element | Reference | Local | Note |
|---|---|---|---|
| Dialog / pill track / order select | 772 / 40 / 350 | same | measured above |
| Primary colour | blue | `--bd-primary` indigo | app-wide token, kept |
| Đặt mới: Dịch vụ điều trị before any plan | select, lists every open line, names its plan | same (`plans.flatMap`, owner plan set on pick) | fixed 2026-09-08 (R-306) |
| Đặt mới: Bác sĩ chỉ định | select | `SearchSelect` on `useDentistList`, prefilled from the line's dentist, else the plan's | was a locked input; the công đoạn dialog keeps it locked (line 523) |
| Số phiếu Labo / Số lượng | locked; quantity = ticked teeth | same, both tabs; 0 once every tooth is unticked (reference not measured — UNKNOWN_REFERENCE_BEHAVIOR; the server stores 1 for anything below 1) | were editable; showed 1 after unticking all until R-309 |
| Dialog body padding / footer | `12px 24px 24px`, footer `14px 24px` pinned | same via `--pd-labo-body-x` (16px on ≤640) | footer used to overrun the 20px AntD body by 8px → horizontal scrollbar (R-308) |
| "Tải ảnh" | dashed button, native picker hidden | same | AntD's form reset showed the picker as "Choose Files" (R-309) |
| Khớp cắn / Đường hoàn tất / Kiểu nhịp options | the clinic's Labo catalogs | same taxonomy groups the `/labo` tabs manage (`labo_bite`, `labo_finish_line`, `labo_rhythm`), branch-scoped | |
| Child: Nội dung | prefilled from the parent | same | was blank |
| Lưu footer | pinned under the scrolling body | `position: sticky` in `.pd-labo-footer` | was scrolled with the body |
| Parent options | every order, cancelled + duplicates | same, `#code · kind · date` | |
| Lưu on an empty Đặt mới | stays enabled; each required field turns red with a helper line under it: "Vui lòng chọn kế hoạch điều trị.", "…dịch vụ điều trị.", "…bác sĩ chỉ định.", "…nhà cung cấp.", "…ngày nhận dự kiến.", "…giờ nhận.", "…dịch vụ Labo.", "…vật liệu."; the strip labels go red; dialog stays | same — AntD `Form` + `FloatingField rules` (`requiredRule`), `ChipStrip` reads `Form.Item.useStatus()`; was one toast (R-307) | helper text is plain (no ⓘ icon): app-wide AntD style |
| Ngày gửi / Giờ gửi empty | never seen (always prefilled with now) | "Vui lòng chọn ngày gửi." / "…giờ gửi." | UNKNOWN_REFERENCE_BEHAVIOR — wording assumed |
| Số lượng before a line is picked | "0" | "0", then the ticked-teeth count | |
| Picking Dịch vụ điều trị after a failed Lưu | clears the plan / service / doctor errors | same (`setFields` with `errors: []`) | |
| Enter inside a date/time picker | not tried | submits the form (AntD default) | UNKNOWN_REFERENCE_BEHAVIOR |
| Child Lưu with due date/time empty | (same helper lines) | "Vui lòng chọn ngày nhận dự kiến." / "…giờ nhận."; Bác sĩ chỉ định is a `FloatingField` too | |
| "Theo vật liệu cũ" on a parent without a material | not tried | server refuses `Vui lòng chọn vật liệu.`, dialog stays (`Labo:0011`); unreachable through the UI now that Đặt mới requires a material | |
| Xem chi tiết + print sheet | present | same layout (R-318); 16px dialog title, no Ghi chú row, blank on screen / `—` on paper | |
| Row actions | Tiếp tục công đoạn / Bảo hành / Xem chi tiết | all three | |
| Child form: Dịch vụ điều trị / Dịch vụ hiện tại | the line's service name; the parent's labo service (material group) and material | same since R-316 — the service name was looked up in the wrong catalog (`DentalProcedure` instead of the Danh mục `CatalogEntry`) and "Dịch vụ hiện tại" showed the treatment service | |
| Clearing Dịch vụ điều trị | Răng row goes back to "Chọn dịch vụ điều trị trước", no checkbox, no chips, Số lượng 0 | same (R-310) | |
| Chip clicked twice | unselects it (Vật liệu falls back to "Chọn dịch vụ trước") | same | |
| Strip arrows | slide the two-row strip 280 px, grey out at either end | same (`useChipScroller`) | |
| Lưu with the line's teeth all unticked | not tried | "Vui lòng chọn răng." under the row, Răng label red, dialog stays; a tick clears it (R-311) | UNKNOWN_REFERENCE_BEHAVIOR — wording assumed |
| Pictures picked in the dialog | saved with the order | uploaded on Lưu to Hình ảnh under the plan (and the công đoạn when raised from one), for Đặt mới and child orders (R-311); before, only orders raised from a công đoạn kept them Since R-315 they ride in the create request itself (one multipart `POST /labo-orders`, the server files them under the line's plan and công đoạn in the order's unit of work), where the reference uploads media first and sends `mediaIds` | |
| Order code already taken at Lưu | not tried | the server hands the slip the next free code instead (the shown code is server-issued and locked, so nobody typed it); the row appears one number up from what the dialog showed (R-312) | UNKNOWN_REFERENCE_BEHAVIOR whether the reference renumbers or refuses |

Evidence: `e2e/labo-warranty.spec.ts` (real stack); local error state
`reference-private/survey/local/labo-tab-new-errors.png`.

---

## Tab 7: Đơn thuốc (Prescriptions)

URL: `?tab=prescription`

### Toolbar
| Control | Type |
|---------|------|
| Tạo đơn thuốc | Button (primary) |

### Table Columns (6 columns)

| # | Column (VI) | English |
|---|------------|---------|
| 1 | Mã đơn thuốc | Prescription code |
| 2 | Bác sĩ | Doctor |
| 3 | Chẩn đoán | Diagnosis |
| 4 | Tái khám | Follow-up date |
| 5 | Ngày tạo | Created date |
| 6 | Thao tác | Actions |

Empty state: "Không có dữ liệu"
Pagination text: "Hiển thị 0 trên 0"

### "Thêm đơn thuốc" dialog (observed 2026-09-05 on staging, read-only)

Opening "Tạo đơn thuốc" adds `&create=true` to the URL (the dialog is
URL-driven; reloading the URL reopens it). Closing with Escape or "Hủy" drops
the flag. Opening fires two reads, and the medicine picker a third:

| Request | Purpose |
|---|---|
| `GET /api/v1/medicine-template/list?branchId=&page=1&perPage=20` | prescription templates ("Chọn đơn thuốc mẫu") |
| `GET /api/v1/staff/list?page=1&perPage=20&status=active&isResigned=false&branchId=&isDoctor=true` | doctors ("Chọn bác sĩ*") |
| `GET /api/v1/medicine-template/medicines?branchId=&limit=20` | medicines for "Tên thuốc*" (cursor-paged, fired when the picker opens) |

Dialog geometry: 897×829 at (16,16); content column x=40, width 843.
Title "Thêm đơn thuốc" + close X.

Layout, top to bottom:

1. **Patient block** — avatar, the patient's **name only** (uppercase, no
   code), "Giới tính: <Nam/Nữ> - dd/MM/yyyy - N tuổi", "Tiểu sử bệnh: <names |
   Chưa có dữ liệu>", "Liên hệ: <phone>".
2. **Row**: combobox "Chọn đơn thuốc mẫu" (611×40, searchable) + primary
   button "Thêm loại thuốc" (180×40). The button is a plain navigation to
   `/taxonomy/medicine?branchId=` (no sub-dialog; the unsaved slip is lost).
3. **Row**: combobox "Chọn bác sĩ*" (h40, required) · textarea "Nhập chẩn
   đoán" (h96, free text — not the diagnosis catalog).
4. **Row**: textbox "Nhập lời dặn" (h40) · checkbox "Lưu đơn thuốc mẫu".
5. **Row**: combobox "Điều trị" (floating label, searchable; options
   "Điều trị ngoại trú" — default — and "Điều trị nội trú") · date input
   "Tái khám" with calendar button (react-day-picker style popover, Vietnamese
   month header "Tháng Chín 2026", Mon-first `Th 2 … CN`, days before today
   disabled).
6. Outlined button "Thêm mới" (122×40, right-aligned) — appends a line.
7. **Line table** — columns and widths: Tên thuốc (208) · Ngày uống (102) ·
   Mỗi lần (90) · Số ngày (90) · Số lượng (90, disabled = Ngày uống × Mỗi lần
   × Số ngày) · Sử dụng (221) · delete (40). One default line: "Tên thuốc*"
   combobox (searchable listbox, "Tìm kiếm" box, "Không tìm thấy dữ liệu"
   when empty), 1 / 1 / 1 / 1, button "Sử dụng".
   The table has its own pager: page-size select `5 / 10 / 20 / 25 / 50 /
   100 " / trang"` (default 20), "Hiển thị 1 trên 1", Trước / 1 / Sau.
8. **"Sử dụng" popover** — checkboxes Sau khi ăn · Trước khi ăn · Trong khi
   ăn · Sau khi thức dậy · Trước khi ngủ · Khác; ticking Khác reveals a
   required textbox "Vui lòng nhập*" (error "Vui lòng nhập giá trị!", "Lưu"
   disabled until filled). Same widget as the Đơn thuốc mẫu dialog on
   `/taxonomy/prescription-template`.
9. Footer: "Hủy" (60×40) · primary "Lưu" (100×40).

Not observed (see unknowns): the POST payload, what the template pick fills
(staging has no templates), print layout, and what "Lưu" does when the form
is incomplete (it renders enabled; clicking it is a mutation, so not tried).

Answered by the product owner on 2026-09-05 (screenshot of the target dialog):

- "Thao tác" on a saved slip = **Sửa** and **Xóa** — no print action.
- Ticking "Lưu đơn thuốc mẫu" reveals a text field **"Tên đơn thuốc mẫu"**;
  the template takes that name.
- Scope of the feature = create, edit, delete.

Screenshots: `reference-private/survey/staging/prescription-tab.png`,
`reference-private/survey/staging/prescription-create-dialog.png`; local
counterparts in `reference-private/survey/local/` (same 929×861 viewport).

### Local implementation (2026-09-05)

`PrescriptionPanel` → `PrescriptionDialog` → shared `PrescriptionLineEditor`
(`src/components/prescription-lines/`, lifted out of the Đơn thuốc mẫu dialog
so both screens use one widget). Measured against the staging capture:

| Element | Reference | Local | Note |
|---|---|---|---|
| Dialog width | 897 | 897 | |
| Template combobox / "Thêm loại thuốc" | 611×40 / 180×40 | 1fr / 180×42 | antd `large` is 42 |
| Doctor, lời dặn, Điều trị, Tái khám | h40 | h42 | same |
| Diagnosis textarea | h96 | h96 | |
| "Thêm mới" | 122×40 outlined | 116×36 outlined | shared widget, same as Đơn thuốc mẫu |
| Line table columns | 208·102·90·90·90·221·40 | same widths | |
| Title | 24px | 16px | app-wide `AppDialog` title, kept |
| Primary colour | blue | `--bd-primary` indigo | app-wide token, kept |
| "Lưu" when incomplete | enabled | disabled until doctor + one medicine | app-wide dialog rule; reference click not tried |
| Table pager on empty list | "Hiển thị 0 trên 0" + Trước/Sau | "Hiển thị 0 trên 0" + antd pager | antd hides its pager on an empty table, so the tab draws one itself |

---

## Tab 8: Chăm sóc KH (Customer Care)

URL: `?tab=care` — khảo sát lại 2026-09-05 trên staging, viewport 1600×900.
Ảnh: `reference-private/survey/staging/patient-care-2026-09-05/01..06-*.png`.

### API (cookie auth)

| Khi nào | Request |
|---|---|
| Mở tab | `GET /customer-care?patientId=&isDeleted=false&overview=false&page=1&take=20` |
| Mở tab | `GET /customer-care-stats?patientId=&isDeleted=false&overview=false` |
| Bấm chip Đã chăm sóc | list + `&status=success` |
| Bấm chip Tốt / Khá / Bình thường / Khiếu nại | list + `&colorCode=green|blue|orange|red` |
| Bấm chip Đặc biệt / Định kỳ / Cơ bản | list + `&type=special|recurring|base` |
| Bấm lại chip đang chọn | bỏ filter (list không tham số thêm) |
| Mở dialog sửa / tạo | `GET /staff/list?...&isDoctor=true` (403 với tài khoản staging này) |

Chip là **single-select** (`aria-pressed`), đổi chip không gọi lại stats; stats
chỉ tải một lần khi mở tab.

Stats shape: `{ color:{green,red,orange,blue,total}, status:{new,success,fail,total},
type:{happyBirthday,afterTreatment,reminder,recurring,special,base,total}, zalo }`.

Record shape (structure only): `id, patientId, branchId, staffId (Bác sĩ điều trị),
careStaffId, dateTime, scheduleStartTime, scheduleToTime, type
(afterTreatment|happyBirthday|reminder|recurring|special|base), status
(new|success|fail), subject, note, code ("CARE/…"), formattedDate,
colorCode (green|blue|orange|red|null), taxonomyId, stageIds[], patientDetails,
staffDetails{name}, careStaffDetails{name}|null, patientStages[{serviceDetails{name}}]`.

Contract POST/PUT: xem `docs/clone/pages/cskh-grouping.md` (không thử mutation từ tab này).

### Toolbar

`flex justify-between items-center`, mb 16. Hàng chip gap 8; **một vạch dọc** giữa
"Khiếu nại" và "Đặc biệt" (khoảng cách 25px thay vì 8).

Chip: `button[aria-pressed]` 82×52 (min-w 65), `rounded-md border py-2`, xếp dọc:
số `16px/700`, nhãn `11px/500`. Khi pressed: `ring-1 ring-[#2671D8] ring-offset-2`
(box-shadow trắng 2px + #2671D8 3px). Không hover state.

| Chip | Nguồn số | border / bg / text |
|---|---|---|
| Đã chăm sóc | `status.success` | #CCD6E5 / #E8EEF7 / #34445A |
| Tốt | `color.green` | #BDE8CF / #DDF3E7 / #1F7A45 |
| Khá | `color.blue` | #BFD6F6 / #DCEBFA / #1E5BB0 |
| Bình thường | `color.orange` | #E8CF92 / #F7E7C2 / #9A6A10 |
| Khiếu nại | `color.red` | #F3BABA / #FBE0E0 / #B93832 |
| Đặc biệt | `type.special` | như Khiếu nại (đỏ) |
| Định kỳ | `type.recurring` | như Đã chăm sóc (xám xanh) |
| Cơ bản | `type.base` | như Tốt (xanh lá) |

Nút phải: "CSKH đặc biệt" — primary gradient, h-40 rounded-lg px-4, 14px/500,
icon lucide `plus` → mở dialog **Chăm sóc khách hàng** (tạo mới, xem dưới).
Không còn UNKNOWN.

### Bảng

Card `rounded-[16px] border #DCE3EE bg-white shadow 0 2px 6px rgba(27,42,65,.06)`.
th `h-10 bg-#F6F8FB 14px/500 #5A6B82 px-4 py-2 sticky top`. td `h-14 px-4 py-3
14px #1B2A41 border-r #DCE3EE`, hàng cao 67.

| Cột | min-w | Nội dung |
|---|---|---|
| Ngày chăm sóc | 140 | `dateTime` → `dd/MM/yyyy` |
| Trạng thái CSKH | 140 | badge `inline-flex h-8 rounded-lg border px-2 12px/600`, bg rgb(244,244,245) text rgb(119,119,119), icon lucide `clock` stroke 3 cho "Chưa chăm sóc" |
| Nhóm | 120 | nhãn type ("Sau điều trị", …) |
| Dịch vụ | 160 | `patientStages[].serviceDetails.name` nối ", " (giữ trùng) |
| Nội dung | 220 | `note` 13px pre-wrap max-w 360 + nút "Chi tiết" 12px/500 #2671D8 hover underline → dialog Chi tiết phiếu |
| Bác sĩ điều trị | 150 | `staffDetails.name` |
| Nhân viên chăm sóc | 160 | `careStaffDetails?.name ?? "Không có"` |
| Đánh giá | 130 | chấm `size-3 rounded-full` + nhãn 13px/500; `colorCode` null → hiển thị "Khá" xanh #2671D8 |
| Thao tác | w 70, sticky right, bóng trái | Chỉnh sửa (lucide `pencil`, size-7, text-label) + Xoá (lucide `trash-2`, #E5484D) |

Empty: một `td colSpan=9 h-32 text-center 14px #5A6B82` "Không có dữ liệu".

Pagination: select `5/10/20/25/50/100 " / trang"`, text "Hiển thị **N** trên **M**
nhật ký" (N = số dòng trang hiện tại), nút Trước / 1 / Sau.

### Dialog "Chi tiết phiếu" (nút Chi tiết)

500px, radius 16, header 24px/600 pad 12/12/12/24 border-b, body pad 12 24 24.
Mỗi field: nhãn 12px text-label + giá trị:

- Tiêu đề = `"CSKH " + nhãn type` (ví dụ "CSKH Sau điều trị"), không phải `subject`
- Nhân viên chăm sóc = tên hoặc "-"
- Thời gian = `dd/MM/yyyy HH:mm:ss`
- Ghi chú lần chăm sóc = `note` (pre-wrap)

### Dialog sửa "Cập nhật chăm sóc khách hàng" / tạo "Chăm sóc khách hàng"

500×595, form id `patient-care-form`, cùng bố cục cho cả hai:

1. Hàng: **Ngày chăm sóc\*** (text `dd/MM/yyyy` + icon `calendar-days`) | **Giờ chăm sóc\*** (w-32, `HH:mm` + icon `clock`)
2. **Họ và tên\*** combobox disabled = `"<code> - <name>"`
3. Textarea floating-label **Ghi chú lần chăm sóc** (`name=note`, maxlength 500)
4. `<hr>`
5. **Bác sĩ tiếp nhận** combobox có icon search (nguồn `staff/list?isDoctor=true`)
6. **Nhân viên chăm sóc\*** combobox **disabled = user đang đăng nhập**
7. **Mức độ hài lòng\*** — 4 radio xếp cột (radio trên, nhãn màu 12px/500 dưới):
   Tốt #2BB673, Khá #2671D8 (mặc định), Bình thường #F5A400, Khiếu nại #E5484D
8. Footer `flex justify-end`: nút **Lưu** 100×40, icon lucide `save`

Tạo mới: mặc định ngày/giờ hiện tại, ghi chú trống, bác sĩ trống, Khá.
Sửa: điền từ record (dateTime, note, staffId, colorCode).

### Dialog xác nhận xoá (nút Xoá — `06-delete-confirm.png`)

Bấm Xoá được chủ dự án cho phép (2026-09-05), **không** bấm xác nhận. Dialog
~380px, radius 16: tiêu đề **Xóa lượt chăm sóc** (18px/600), câu hỏi 16px
"Bạn có chắc chắn muốn xóa lượt chăm sóc này không?", dòng phụ 14px màu nhạt
"Hành động này không thể hoàn tác.", footer phải: **Huỷ** (outline) · **Xóa** (đỏ).

UNKNOWN_REFERENCE_BEHAVIOR — request sau nút Xóa: không bấm. Giả định soft
delete (`isDeleted=true`, list luôn gọi `isDeleted=false`).

Body PUT do chủ dự án cung cấp (2026-09-05), cấu trúc:
`{ patientId, staffId, careStaffId, dateTime, scheduleStartTime, scheduleToTime,
type:"afterTreatment", subject:"Customer Care - afterTreatment", note,
colorCode:"blue", status:"success", branchId }` — POST giả định tương tự
(UNKNOWN, không thử).

### Quyết định triển khai BlueDental (2026-09-05, theo trả lời của chủ dự án)

- **Nhân viên chăm sóc** = người đang đăng nhập, khoá ở cả dialog tạo lẫn sửa;
  **Họ và tên** khoá. Bản ghi đã đóng vẫn sửa được (không khoá theo trạng thái).
- **Mức độ hài lòng**: đúng 4 mức Tốt / Khá / Bình thường / Khiếu nại, mặc định
  Khá; `outcome` null hiển thị "Khá" xanh như bản gốc hiển thị `colorCode` null.
- Lưu gửi `status: Succeeded (3)` + `outcome` — tương ứng `status:"success"` +
  `colorCode` của bản gốc; vì thế mọi bản ghi từ tab này đều lên chip "Đã chăm sóc".
- Chip → **một** tham số server-side trên `GET /api/v1/app/care-records`:
  `status=3`, `outcome=1|2|3|4`, `type=5|4|6`; `GET …/stats` trả thêm
  `special` / `periodic` / `base`. Đổi chip không gọi lại stats.
- Xoá: `DELETE /api/v1/app/care-records/{id}` (soft delete, cần quyền Manage,
  chặn chéo chi nhánh) sau `ConfirmDeleteDialog` dùng chung — dialog nhà 440px,
  câu hỏi 14px, hơi khác ~380px/16px của bản gốc (quy ước toàn app, không sửa riêng).
- Cột Nhóm của bản ghi Đặc biệt hiển thị "CSKH đặc biệt" (nhãn của module CSKH);
  bản gốc chỉ có bản ghi Sau điều trị nên nhãn thật cho loại này chưa quan sát
  được — xem `docs/clone/unknowns.md`.
- Đo pixel trên `02-care-tab-1600.png`: th bg `#f6f8fb` chữ `#5a6b82` 14px/500
  không viết hoa, viền cột `#dce3ee`, pager bg `#f6f8fb` thứ tự "N / trang" →
  "Hiển thị **N** trên **M** nhật ký" → Trước / 1 / Sau (nút có chữ). Select
  khoá trong dialog: bg `#f3f6fa`, chữ `#a6b1be`; tiêu đề dialog 22px/700.
- Lệch còn lại là chrome chung: sidebar navy, nút primary tím của app thay cho
  xanh `#2671D8`.

---

## Tab 9: Hóa đơn (Invoices)

URL: `?tab=invoice`

The tab exists only on the production reference — staging's record has nine tabs
and no Hóa đơn at all.

**It is not built there either.** Re-checked 2026-09-22 on production
(read-only): the record's tab switch is a chain of ternaries over
`profile · consulting · treatment-plan · appointment · image · labo ·
prescription · care · debt-history`, and `invoice` matches none of them, so it
falls through to the default branch:

```
<div class="rounded-2xl border border-dashed border-[#DCE3EE] bg-white p-10 text-center text-label">
  Nội dung đang được hoàn thiện.
</div>
```

Measured: radius 16, 1px dashed `#DCE3EE`, white, padding 40, centred, 16/400
`#5A6B82`. No toolbar, no table, no request of its own.

BlueDental keeps its **own** invoice table here (`PatientInvoiceTab`: Mã hóa đơn
· Ngày tạo · Tổng tiền · Đã thanh toán · Còn lại · Trạng thái · Thu tiền), by
the owner's decision on 2026-09-22 — it is an extension, not a clone, and must
be re-measured against the reference once that screen is actually built.

---

## Tab 10: Lịch sử dư nợ (Debt History)

URL: `?tab=debt-history` (not `debt`).

Measured on staging 2026-09-22, read-only, plus the component in the published
bundle. Nothing above the table: no toolbar, no filters, no column picker.

### Table (5 columns)

| # | Column | minWidth | Renders |
|---|--------|----------|---------|
| 1 | Ngày giao dịch | 160 | `formatDateTime(date)` → `dd/MM/yyyy HH:mm` |
| 2 | Loại | 160 | the movement's label, below |
| 3 | Số tiền | 140 | sign + amount, coloured |
| 4 | Nhân viên | 140 | `staffName ?? "-"` |
| 5 | Ghi chú | 200 | `note ?? "-"` |

All five are left-aligned, including the money. Head 14/500 `#5A6B82` on
`#F6F8FB`, padding `8px 16px`; rows 56 tall, 14px `#1B2A41`, padding
`12px 16px`, separated by 1px `#DCE3EE`. Empty cells print `-`, an ASCII hyphen
— **not** the em dash the rest of the record uses, and an empty string stays
empty.

### The six movements

```
topup    Nạp dư nợ                   +
use      Sử dụng dư nợ               −
withdraw Rút dư nợ                   −
replace  Thay thế dịch vụ            ±   (reads its own sign; prints |amount|)
refund   Hoàn trả dư nợ              +
cancel   Huỷ dịch vụ - Cộng dư nợ    +
```

`topup`, `refund` and `cancel` are the credits: `+` in `#1F9254`. Everything
else is `-` in `#E5484D`. Both at the row's 14px in weight 500. `replace` is the
only one that can go either way, and it is the only amount that ever arrives
negative.

Feed: `GET /v1/payment/debt-history?patientId=&page=&take=` →
`{ items: [{ id, date, type, amount, note, staffName }], total, page, take }`.
Default 20 a page, pager counts "giao dịch", empty reads "Chưa có lịch sử dư nợ",
and a spinner (32px, in a 200px-tall box) covers the first load.

Below **769px** — not 640, as elsewhere on this record — the table folds into the
shared record cards: the row's position on the blue head, four rows on the face
and Ghi chú behind "Xem thêm".

### What BlueDental does

The reference stores this ledger; BlueDental derives it, because every movement
it makes is already recorded somewhere:

| Movement | Derived from |
|---|---|
| `topup` | a receipt of kind Prepaid |
| `use` | a payment whose method is Dư nợ |
| `refund` | a receipt of kind Refund |
| `cancel` | money still sitting on a line that was cancelled |
| `replace` | money still sitting on a line a conversion closed |
| `withdraw` | nothing — BlueDental has no operation that pays the held balance back out in cash. See unknowns |

Local: `PatientDebtTab` + `debtHistoryRows.tsx`, styles under `.pd-debt-*` in
`patient-detail.css`; server side `PatientPaymentAppService.GetDebtHistoryAsync`
behind `GET api/v1/app/patient-payments/debt-history`.

---

## UNKNOWN_REFERENCE_BEHAVIOR Summary

| # | Item | Reason |
|---|------|--------|
| 1 | Tab 2 (Chẩn đoán) "Tạo Dịch Vụ" button in diagnosis row | Would create a service — mutating |
| 2 | Tab 2 (Tư vấn) expanded row content | Not clicked |
| 3 | Tab 3 "Tạo kế hoạch mới" form fields | Form not opened — mutating |
| 4 | Tab 3 "Thêm công đoạn" button action | Not clicked — mutating |
| 5 | Tab 3 "DT01" plan slip click — detail view | Not clicked (read-only observation only) |
| 3 | Edit patient button | Mutating — not clicked |
| 4 | "Tạo lịch hẹn mới" form fields | Resolved: create dialog in survey pass 2026-08-28 (2) §2, edit dialog and row actions in survey pass 2026-09-05 |
| 5 | "Tải ảnh" behavior | File upload — mutating |
| 6 | "Lịch sử thay đổi" modal content | Not clicked |
| 7 | Image gallery layout | No images to observe |
| 8 | Dental chart SVG in tab 2 | Not captured in snapshot |
| 9 | ~~"Tạo phiếu Labo" form fields~~ | RESOLVED 2026-09-05 — three-tab dialog documented under Tab 6; POST payload and the labo-service/material lists (empty on staging) remain unknown |
| 10 | ~~Labo row action buttons~~ | RESOLVED 2026-09-05 — Xem chi tiết / Tiếp tục công đoạn / Bảo hành, documented under Tab 6 |
| 11 | ~~"Tạo đơn thuốc" form fields~~ | RESOLVED 2026-09-05 — dialog documented under Tab 7; row actions (Sửa/Xóa) and the "Tên đơn thuốc mẫu" field confirmed by the owner; POST payload and template fill remain unknown |
| 12 | "CSKH đặc biệt" button behavior | Not clicked |
| 13 | Hóa đơn tab actual content | Feature not yet implemented ("đang hoàn thiện") |
| 14 | Debt history transaction types (Loại column) | No data rows |

---

## Survey pass 2026-08-28 — what still differs

Reference re-surveyed read-only on a patient with real treatment data.
Screenshots in `reference-private/survey-patient/`.

### Fixed in this pass

- **The app did not build.** `AppointmentEditorModal` had been deleted while six
  files still imported it — Dashboard, the appointment calendar and list, and
  two patient-detail tabs. Restored, and given the prefill props those callers
  were already passing (`initialPatientId`, `initialDoctorId`, `initialEndTime`,
  `initialReason`, `initialNotes`). It now seeds the form **on open** rather
  than once at mount, so reopening it for a different patient or slot no longer
  shows whichever one it saw first — `initialTime` was declared and dropped on
  the floor before this.
- **Lý do đến khám** stated its three notes as stacked label-over-value with
  BlueDental's own wording. The reference writes them on one line in its own
  words: `Tiểu sử bệnh:`, `Về KH:`, `Nguồn đến:`. Matched, and the reason
  itself now carries the accent the reference gives it.
- **Lý do đến khám was one string** (2026-09-06). The reference keeps a dated
  list; BlueDental kept a single `bd_patients.ExaminationReason` column, so the
  card showed one undated line and the + button silently overwrote it. The
  column moved to `bd_patient_examination_reasons` (migration
  `20260906000000_AddPatientExaminationReasons`, which carries every existing
  value across as that record's root line dated from its creation), the card
  renders the list, and + appends.
- **Ticking a tag did nothing visible** (2026-09-06). The tick was there and
  the save reached the server — but `CheckOutlined` renders a bare `<span>`,
  which the picker row's own `button > span` chip rule matched, painting the ✓
  white on white with chip padding. The chip is a class of its own now
  (`.pd-tag-chip`), so nothing else can claim it. The tags on a record were
  never drawn beside the name either; they are, in the catalog order the picker
  lists them in, on the same wrapping row as the name.
- **Tạm ứng was missing** from the money row (2026-09-06) — six tiles where the
  reference shows seven. `payment.prepaid` was already on the wire and rolled
  up server side; only the tile was absent.
- **Lý do đến khám read a size too large** (2026-09-06). The reference sets it
  at 14px, but its whole column runs a notch above ours (heading 16 vs our 14,
  facts 14 vs our 13.5). Dropped to 13.5px/20 beside the facts, with the date
  column scaled 88 → 85px to keep the two as tight as the reference's.
- **The Phân loại theo Tag filter drew coloured chips** (2026-09-06) — invented,
  not observed. The reference's two "Phân loại" filters are the same widget down
  to the markup: a search box over plain rows. The chip renderer is out of
  `SearchSelect` entirely, so the CSKH grouping filter loses it too; the
  coloured chip stays where it was actually seen, on the record's own picker.
- **Lịch hẹn gần nhất had no doctor select** (2026-09-06) — see above. Added,
  sending the whole appointment back because `UpdateAsync` rebuilds the slot and
  the details from the request: a doctor-only body would clear the note, the
  colour and the time.
- **The treatment table was the wrong shape** (2026-09-06) — uppercase 11.5px
  headers, no rules between cells, nine columns instead of ten, the service name
  printed twice (Dịch vụ *and* Nội dung điều trị), plain text where the
  reference chips, `0/0` where it shows a green **+**, and a pencil into the
  plan where it opens "Tạo phiếu thanh toán". Rebuilt to the table above; the
  columns moved into `treatmentColumns.tsx` rather than growing the tab further.
- **The card clipped its own first row** after that. `.pd-profile > .bd-cat-card`
  was `flex: 1` inside a fixed-height pane, so a two-line row did not fit in the
  240px it was left. It sizes to content now and the pane scrolls, which is what
  the reference does.
- **Lịch hẹn gần nhất** showed a compact block and, worse, filtered to
  *future* appointments only — so the card was empty for every patient between
  visits. The reference asks for `/schedules/latest` (ascending, no date
  filter) and shows the nearest appointment whether or not it has passed. Now
  matched, laid out as labelled rows (Ngày / Giờ hẹn / Bác sĩ / Nội dung) with
  the **Tiếp nhận** stepper under it: Đã đến → Đang khám → Hoàn tất.

### Reference layout, for the record

| Area | What it holds |
|------|---------------|
| Header | `‹ Quay lại / [code] - NAME`, and on the right a two-way switch: **Chi tiết hồ sơ** (the tabbed detail) / **Bệnh án** |
| Tabs (10) | Hồ sơ · Chẩn đoán & Tư vấn · Kế hoạch điều trị · Lịch hẹn · Hình ảnh · Labo · Đơn thuốc · Chăm sóc KH · Hóa đơn · Lịch sử dư nợ |
| Hồ sơ | Identity card · Lý do đến khám · Lịch hẹn gần nhất; seven money tiles; a treatment table under six filter chips |
| Endpoints | `GET /v1/patients/{id}`, `/v1/schedules/latest`, `/v1/patient-timeline`, `/v1/staff/list?isDoctor=true` |

The treatment table is fed by `patient-timeline`, whose rows are **treatment
stages**, not service lines: `patientTreatment.code` gives the `DT…` shown,
`note` carries the stage names that fill "Nội dung điều trị", and
`treatmentService.serviceStages` is that service's own stage list — confirming
công đoạn are per-service and declared in Danh mục → Dịch vụ.

### Still to build

1. **Bệnh án** — a whole second view behind the header switch: a "Mục lục bệnh
   án" index of numbered form templates (Bia hồ sơ, Bệnh án ngoại trú RHM, Bệnh
   án chỉnh nha, Phiếu tư vấn tổng quát, …), each with `+ Thêm`, an A4 canvas,
   and a bottom bar of `Từng phiếu` / `Toàn bộ`, zoom, `In biểu mẫu`, `Lưu`.
2. **Chăm sóc sau điều trị** column on the Hồ sơ treatment table. Left out
   rather than faked: it needs care records tied to a treatment stage
   (`care.status` / `stageIds` on the reference's timeline row), which
   BlueDental does not model yet — a column that could only ever say
   "Chưa chăm sóc" would state something it cannot know.
3. **Date on the visit reason.** The reference dates that line from the visit
   that raised it; BlueDental keeps the reason on the patient with no date of
   its own.
**Tiếp nhận stepper (measured 2026-09-07, patient `HN8521`, unreached).** Three
buttons; only the next one is enabled, the other two `disabled` +
`cursor-not-allowed`. Each renders **both halves** of its rail with the outer
edges `invisible`: a 2px `#DCE3EE` bar either side of a **32px** white dot that
carries the step number (`1px #DCE3EE`, 13px/600). Label 12px/600 and time 12px,
both `#1B2A41` — and the label's colour is an **inline style**, which is how the
reached colour comes to be the step's own rather than one shared tint. Reached:
the dot fills with that colour and wears a tick, the label follows, and the rail
leading into the step is coloured too — blue, amber, green across the three. The
reached colours themselves are an assumption; see docs/clone/unknowns.md.

`POST /appointments/{id}/complete` binds a body (`CompleteAppointmentDto`) where
check-in and start take none, and `Appointment.Complete(notes)` assigns `Notes`
unconditionally — so the third step must send the appointment's existing note
back or it erases it.

4. **Tiếp nhận times.** The three steps draw `--:--`: an appointment records
   when it was booked for, not when the patient walked in. The reference fills
   these from reception.
5. **Bác sĩ select** under the stepper — it reassigns the visit's doctor on the
   reference; left out until there is an endpoint behind it.
6. The remaining tabs were surveyed only far enough to map them; Chẩn đoán &
   Tư vấn in particular is large (image dropzone with three view modes, a
   diagnosis table with per-row `Tạo Dịch Vụ`, an advise table with drag
   handles and column settings, and a totals footer with a %/VNĐ discount
   toggle, `Thêm kế hoạch điều trị` and `Tạo báo giá`).

---

## Survey pass 2026-08-28 (2) — Tạo lịch hẹn, Chẩn đoán & Tư vấn, table chrome

Observed read-only against
`https://app.nfcdental.com/patient/<id>?branchId=<id>&tab=appointment|consulting`.
Screenshots and network captures stay in `reference-private/survey-patient/`.

### 1. Lịch hẹn tab

| Area | Reference |
|------|-----------|
| Counters | Four chips, left: `Đã hẹn` (blue), `Đã đến` (green), `Đã huỷ` (red), `Trễ hẹn` (amber) |
| Commands | `Lịch sử thay đổi` (outline, history icon), `Tạo lịch hẹn mới` (primary, calendar icon) |
| Columns | Ngày/ Giờ · Bác sĩ phụ trách · Nội dung · Ghi chú · Trạng thái · Thao tác |
| Empty | `Không có dữ liệu`, then `20 / trang` + `Hiển thị 0 trên 0 lịch hẹn` + Trước/Sau |

Endpoints the tab loads:

```
GET /api/v1/schedules?patientId=&branchId=&page=1&take=20&sortBy=startTime&sortDirection=desc&rootSchedule=true
GET /api/v1/schedules/schedule_stats?patientId=&branchId=&rootSchedule=true&startTime=2000-01-01&toTime=2099-12-31
GET /api/v1/schedules/stats-by-time?...&dataType=logs
GET /api/v1/schedule-logs?patientId=&page=1&take=20&fromDate=&toDate=
GET /api/v1/schedule-logs/stats?patientId=&fromDate=&toDate=
```

### 2. "Tạo lịch hẹn" dialog

Title is **Tạo lịch hẹn** (not "… mới"); the trigger button is the one that says
"mới". Shell measured at **1240 × 857**, radius 16, header 61px, scrolling body,
footer 69px with a single right-aligned `Lưu` carrying a save icon.
**No cancel button** — the X is the only way out.

Body is `flex flex-col gap-5`: a `grid-cols-3 gap-5` form (three 382px columns,
each `space-y-3`) over a bordered `rounded-xl … p-4` agenda card.

| Column | Fields |
|--------|--------|
| 1 | `Chọn bệnh nhân*` (floating-label select, **disabled** when opened from a patient) · `Chi nhánh` · `Ngày hẹn` (masked DD/MM/YYYY + calendar popover) · `Giờ hẹn` (HH:mm + clock popover) and `Phút` (duration, defaults 30) side by side |
| 2 | `Chọn bác sĩ*` (search select, magnifier prefix; its panel has a `Tìm kiếm` box then plain names) · `Nội dung đặt lịch` (textarea, `min-h-16`) · `Màu lịch hẹn` |
| 3 | `Ghi chú` card: title, `+ Thêm ngay` link, body `Chưa có ghi chú` |

`Màu lịch hẹn` — four 36px circles, `border-2`, unselected `opacity-80`,
selected `scale-110 ring-2 ring-offset-1`:

| title | fill | border |
|-------|------|--------|
| Mặc định | `#E3F2FD` | `#1565C0` |
| Xanh lá | `#E8F5E9` | `#2E7D32` |
| Cam | `#FFF3E0` | `#EF6C00` |
| Đỏ | `#FFEBEE` | `#C62828` |

**Lịch đã hẹn** — the branch's whole diary, not the patient's:

- Header: `h3` 15px/600 plus a 36px round `Đổi cách xem` button (day mode only),
  then `Ngày | Tuần | Tháng` (h-10, radius 8, p-1, border `#DCE3EE`) and a
  `‹ [calendar] date ›` nav in a 230px-min bordered group.
- Body: `h-[460px] overflow-auto rounded-lg border`.
- **Ngày**: horizontal axis 06:00 → 24:00, 60px per half hour (2160px wide),
  sticky tick row; empty reads `Chưa có lịch hẹn ngày DD/MM/YYYY`.
  `Đổi cách xem` swaps to a layout with a ~200px label gutter down the left.
- **Tuần**: seven columns, day number over `Thứ 2 … Chủ nhật`; today's column is
  blue with an underline; an empty day shows a dashed placeholder box. Range
  label `24/08 - 30/08/2026`.
- **Tháng**: 7-column grid, out-of-month days greyed on a tint; a day with
  appointments prints three tallies — `Đã đến (n)` with a green check,
  `Đã huỷ (n)` with a red slash, `Đã hẹn (n)` with a blue clock. Label `08/2026`.

Loads: `GET /api/v1/time-keepings/doctors/work-status?branchId=&date=` (the
doctor list, each row carrying `canBookAppointment`, `hasCheckedIn`, `checkIn`)
and `GET /api/v1/schedules?branchId=&page=1&take=100&startTime=&toTime=`.

### 3. Chẩn đoán & Tư vấn

Top row is a fixed ~605px band: a 350px image panel on the left, the diagnosis
card filling the rest. The consulting sheet runs full width underneath and the
page scrolls.

**The three buttons over the drop zone** (36px, stacked, 4px apart, dark navy):

| aria-label | Behaviour |
|------------|-----------|
| `Thêm ảnh` | Opens the OS file chooser directly |
| `Danh sách ảnh` | Dialog **Chọn ảnh hiển thị** — grid of the patient's images, footer `Chọn tất cả` + `Xong`, empty `Chưa có ảnh nào.` |
| `Danh mục` | Full-screen dialog **Thư viện ảnh lâm sàng** (see below). Corrected 2026-09-08: the earlier "popover" reading was wrong — the same dialog is in both the staging and the production bundle. |

**Thư viện ảnh lâm sàng** (`role=dialog`, `z-[1700]`, backdrop `bg-black/50 p-4`,
sheet `calc(100vw-30px) × calc(100vh-32px)`, `rounded-2xl`, `bg-[#F6F8FB]`,
`shadow 0 20px 60px rgba(0,0,0,.2)`; grid `256px | 1fr` from 1024px):

- **Left aside** (white, `border-r`): 40px `rounded-xl` blue-50 box with
  `lucide-stethoscope`, `h2` "Dữ liệu tư vấn" 15px/600, `p` "{n} nhóm chủ đề"
  12px; floating-label search "Tìm chủ đề nha khoa..." (h-9, 13px, debounced
  300ms, **server** search); list `px-3 py-4` of topics — each a button
  `gap-3 rounded-lg px-3 py-2.5 text-[14px]` with `lucide-file-text` tinted by
  a hash of the id (6 colours), active = `font-semibold` blue on a `#DDF1FC`
  pill, `aria-current=page`; infinite scroll at 80px from the bottom.
  Topics = `GET /api/v1/taxonomy/?group=consulting_data&perPage=20&search=&cursor=&branchId=`
  (filter `!isDeleted`; the first topic is auto-selected).
- **Header** (`h-14 border-b bg-white px-5 gap-3`): `size-2.5` dot (9-colour
  palette by topic index, red when none) · **topic name** · `lucide-chevron-right`
  · content name (both fall back to "Dữ liệu tư vấn") · badge `"{idx+1}/{count}"`
  or `0/0` (`rounded-md border blue/20 bg-blue-50 px-2 py-0.5 text-[11px]
  font-semibold`, hidden <769px) · secondary button `lucide-expand`
  "Toàn màn hình" (h-10 rounded-lg px-4) · `size-9 rounded-lg` `lucide-x`
  aria-label "Đóng thư viện ảnh".
- **Body**: the selected content's HTML in
  `article.prose max-w-5xl bg-white px-6 py-8 shadow-sm` with `style="zoom:
  {percent/100}"` (default **125%**, full-screen **75%**, ±25, 50–300), on a
  `bg-[#F6F8FB] p-2` scroller; `[&_img]:invert` when the contrast toggle is on.
  Content body = `GET /api/v1/treatment/{id}` → `{id, content}`. States:
  "Đang tải nội dung tư vấn..." (24px spinner) · "Không thể tải nội dung tư
  vấn." + "Thử lại" · `size-12 rounded-full bg-blue-50` + `lucide-file-x-corner`
  with "Nội dung tư vấn đang trống" / "Hãy cập nhật nội dung cho mục này."
  (content chosen, empty body) or "Chưa có dữ liệu tư vấn" / "Chọn một chủ đề
  để xem nội dung." (nothing chosen). While nothing is chosen, `size-11
  rounded-full bg-white/90 shadow` prev/next arrows sit `left-3`/`right-3`,
  disabled with fewer than 2 patient images (ArrowLeft/ArrowRight keys; Escape
  closes).
- **Floating toolbar** (`absolute bottom-6 left-1/2 rounded-full
  border-white/90 bg-white/75 px-2 py-2 backdrop-blur shadow`): `lucide-minus`
  "Thu nhỏ ảnh" · `{zoom}%` (min-w-12 13px semibold) · `lucide-plus` "Phóng to
  ảnh" · `lucide-rotate-ccw` "Đặt lại kích thước ảnh" · divider ·
  `lucide-contrast` "Đảo độ tương phản phim X-quang" / "Khôi phục độ tương phản
  phim X-quang" (`aria-pressed`) · divider · `lucide-pencil-line` "Bật chế độ
  vẽ" (popover: colour + pen size; while drawing a red `lucide-x` "Tắt chế độ
  vẽ") · `lucide-undo-2` "Hoàn tác nét vẽ" (disabled with no strokes).
- **Section "Nội dung tư vấn"** (`order-2 border-t bg-white px-4 py-[18px]`):
  `lucide-file-text` blue + bold "Nội dung tư vấn" + count badge; a search
  "Tìm nội dung tư vấn..." (h-8 w-56 12px) only when there are more than 10
  items or more pages; horizontal chip strip `mt-1.5 gap-2 overflow-x-auto` —
  each chip `h-11 w-44 rounded-md border px-2.5 pr-6.5 text-[13px]`: 24px
  avatar square with the first letter (10-colour palette by index),
  `line-clamp-2` name, index badge `text-[9px] font-bold` bottom-right; active
  chip = that palette's border/bg/text tint; spinner while loading more.
  Contents = `GET /api/v1/treatment/?includeContent=false&taxonomyId=&page=&perPage=20&search=&branchId=`
  (first content auto-selected).
- **Toàn màn hình**: `fixed inset-0 z-[1700] bg-[#F6F8FB]`, aria-label "Thư
  viện ảnh lâm sàng toàn màn hình"; the aside becomes a floating 256×350
  `rounded-2xl` card top-left (collapses to a 40px round `lucide-list-collapse`
  button "Mở danh mục ảnh"; "Đóng danh mục" chevron inside); the content
  section becomes a `h-28 w-[min(720px,100vw-40px)]` tray bottom-centre
  ("Đóng danh sách nội dung tư vấn" / "Mở danh sách nội dung tư vấn"); a red
  pill "Thoát" top-right; the toolbar gains a "Cuộn" / "Space + kéo" pan-mode
  toggle (`react-zoom-pan-pinch`). Escape leaves full-screen first.

BlueDental (2026-09-08): `patient-detail/library/` — `ConsultingLibraryDialog`
(portal), `ConsultingTopicAside`, `ConsultingContentStrip`,
`ConsultingLibrarySheet`, `ConsultingLibraryToolbar`, hook
`useConsultingLibrary`; topics = `useTaxonomyGroups(branchId,
consulting_data, search)`, contents = `useCatalogEntries(scope "group",
taxonomyId, filter, 20/page)` and the body is the entry's own `content` HTML
(no separate detail call). Drawing reuses `useViewerAnnotation` +
`ViewerAnnotationCanvas` + `PenPalette` of the Hình ảnh viewer. The pan-mode
toggle is **not** built (see unknowns.md); accents use `--bd-primary`.

**Tạo chẩn đoán** card — title plus a round `+`, and on the right two blue lines:
`Bác sĩ có trách nhiệm thông báo` /
`Những vấn đề răng miệng đang gặp phải – Hiểu về tiến trình của bệnh lý`.

Columns: `Số phiếu` (blue) · `Bác sĩ chẩn đoán 1` (name over date) ·
`Chẩn đoán 2` (second doctor, or **`Chưa cập nhật` in red**, over date) ·
`Răng` (teeth in blue over the diagnosis name) · `Ghi chú` · `Thao tác`
(`Tạo Dịch Vụ` primary, a calendar icon, a red trash).

`GET /api/v1/patient-diagnoses?patientId=&page=1&take=20` returns
`{ id, patientId, staffId, staffSecondId, diagnosisId, content:[{code,selected}],
note, code, status, hasTreatmentService, staff{id,name,isResigned}, staffSecond,
diagnosis{id,name,isDeleted,content} }`.

**Phiếu tư vấn** card — a primary `Phiếu tư vấn` button on the left, blue helper
text centred, then a right-aligned `Cột hiển thị` on its own row. That opens
**Cấu hình cột**: a scrollable list of drag handle + label + toggle rows with a
full-width blue `Lưu`.

Thirteen columns: [drag] [checkbox] `Ngày` · `Dịch vụ` · `Chẩn đoán` ·
`Nhân sự tư vấn 1` · `Nhân sự tư vấn 2` · `Bác sĩ chẩn đoán 1` · `Chẩn đoán 2` ·
`Số lượng` · `Đơn giá` · `Giảm giá` · `Thành tiền` · `Ghi chú tư vấn` ·
`Thao tác`. Empty reads `Chưa có kế hoạch`; the pager says
`Hiển thị 0 trên 0 dịch vụ`.

Footer **TỔNG KẾ HOẠCH**, in the right half of the card, one fact per line:
`Tổng thành tiền` · `Giảm giá:` with a `%` / `VNĐ` toggle and a number box ·
`Tổng giảm giá` and `Tổng tiền` on one line · then a `Chọn bác sĩ điều trị`
select, `+ Thêm kế hoạch điều trị`, `+ Tạo báo giá` (primary) and a print icon.

Loads: `patient-images`, `patient-diagnoses`, `patient-advises?…status=created
&sortBy=sortOrder&sortDirection=asc`, `advise-groups`, `voucher/available`.

### 4. Table chrome

Every table's scroller in the reference is
`relative w-full min-h-0 flex-1 overflow-auto`, with `sticky top-0` headers —
the same shape as BlueDental's own `.bd-cat-card`.

---

## What BlueDental now does

### Applied

- **`.pd-page` owns the viewport height** (`calc(100vh - header - 32px)`,
  `overflow: hidden`), `.pd-pane` is the scrolling pane, and `.pd-pane--fill`
  hands the height down to the card. Every table tab — Chẩn đoán & Tư vấn, Kế
  hoạch điều trị, Lịch hẹn, Labo, Đơn thuốc, Chăm sóc KH, Hóa đơn, Lịch sử dư
  nợ — now uses the app's own `.bd-cat-card`, so the header stays
  put, the rows scroll and the pager sits on the card's bottom edge **even with
  no rows**. The bespoke `.pd-table-card` chrome is gone from those tabs.
- **Tạo lịch hẹn** rebuilt to the layout above, including the colour swatches,
  the note card and the three-mode agenda drawn from the branch's real diary.
- **Chẩn đoán & Tư vấn** rebuilt: the three image commands with the reference's
  labels and dialogs, the paired-fact diagnosis columns with their three row
  actions, the thirteen-column consulting sheet behind `Cấu hình cột`, and the
  TỔNG KẾ HOẠCH block with its %/VNĐ toggle and four commands.

### Backend defects this pass turned up

1. `PatientDiagnosisDto.StaffName` and `DiagnosisName` were declared and **never
   filled**, so `Bác sĩ chẩn đoán 1`, `Chẩn đoán 2` and the diagnosis name under
   `Răng` always read an em dash. Now resolved in one read per kind, alongside a
   new `SecondStaffName`.
2. `PatientAdviseDto` likewise: `ServiceName` and `StaffName` unfilled, and no
   `SecondStaffName` or `DiagnosisName` at all — four of the reference's columns
   could not be drawn. Fixed the same way.
3. `usePrescriptionTemplateList` and `useConsultingDataList` called
   `/v1/app/prescription-templates` and `/v1/app/consulting-data`, routes that do
   not exist — both 404'd on every visit and their pickers were permanently
   empty. Both now read `/v1/app/catalog-entries` with their group, and
   `CatalogOption` carries `content` so a picked template still fills the note.

### Superseded by main (rebase 2026-08-31)

Three more defects were found and fixed on this branch, then **dropped when it
was rebased onto `main`** — `main` had solved all three independently, and
better:

- `AppointmentAppService.UpdateAsync` dropped `ChiefComplaint`, and neither
  create nor update carried `Notes`. `main` now routes both through
  `Appointment.UpdateDetails(chiefComplaint, notes, color)`.
- The editor called `create` even in edit mode, so saving an edit booked a
  second appointment. `main`'s editor branches on `appointmentId`.
- The appointment had no colour. This branch added an `AppointmentColor` enum
  and migration `20260828090000_AddAppointmentColor`; `main` had already added
  `Color` as a **nullable `varchar(20)`** in `20260829173829_AddAppointmentColor`,
  which is the shape that survives. The swatch key travels as the stored string.

The whole booking dialog likewise came from `main`
(`AppointmentEditorModal` + `AppointmentFormLeft/Center/Right` +
`AppointmentColorPicker` + `AppointmentMiniCalendar`), so this branch's own
`AppointmentAgenda` and `appointment.css` were deleted rather than merged. Two
optional props were added to `main`'s dialog for the patient screen:
`initialPatientId` / `initialReason` seed it, and `lockPatient` greys the
patient field out the way the reference greys it.

`main`'s day view also answers the `Đổi cách xem` question this branch had
logged as unknown: it toggles between "Xem theo giờ" and "Xem theo bác sĩ".

### Deliberate divergences

- **No drag handle** on the consulting sheet: reordering advises is not
  implemented, and a handle that does nothing is worse than none.
- **`Lịch sử thay đổi`** (rebuilt 2026-09-05 from a read-only look at staging)
  now reads a real per-change log, `appointment-change-log`, written on every
  appointment create / update / status change / cancel / delete. Observed
  structure, matched locally: title "LỊCH SỬ THAY ĐỔI LỊCH HẸN" + subtitle
  (title 17px under the modal top, first stat card 30px under the subtitle
  at 1600×900; an empty week swaps the cards for a dashed grey bar "Chưa có
  thao tác nào trong khoảng thời gian này.");
  stat cards (Tổng, then one per action and per resulting status **only when
  its count is above zero**: flex-1, min 112 × 62, radius 12, teal border for
  Tạo mới, orange for Cập nhật / Trễ hẹn); a 36px filter row (week navigator,
  three 160px **multi-selects** — Hành động, Trạng thái, Nguồn; chosen values
  as small tags, the overflow folded into "+n" (tag styling is BlueDental's,
  see unknowns) —, two text boxes, a bordered checkbox "Chỉ hiển thị thay
  đổi quan trọng", "Xóa lọc" once anything is set); a grey Bảng / Dòng thời
  gian switch with a white active tab and "Xuất dữ liệu" (CSV / Excel / JSON);
  the table (th 40px grey, td 12×16 padding) with Thời gian · Loại · Thay đổi ·
  Before → After · Trạng thái · Người (letter avatar) · Nguồn · chevron; the
  expanded panel (re-measured 2026-09-05: 16px of grey around white cards,
  radius 12, 16px padding, 16px apart) — a bordered strip with the action
  badge, THÔNG TIN, LỊCH HẸN and the time on the right; NGƯỜI THỰC HIỆN (28px
  pale-blue circle avatar with blue initials, name 13/600 over the role,
  then "Loại: Người dùng" on its own line); THÔNG TIN TRUY CẬP as three
  icon rows (globe IP, device "Chrome trên Windows" — browser and OS names
  only, no versions —, server Nguồn) with bold labels and blue values;
  SO SÁNH TRƯỚC / SAU with one line per field: "# Ghi chú" in a 152px column,
  a 26px red-edged TRƯỚC box, an arrow, a green-edged SAU box; CÁC TRƯỜNG BỊ
  ẢNH HƯỞNG chips; and a last card in two columns — Schedule (id in a grey
  mono pill) / Trạng thái, Actor / IP, Trình duyệt / Hệ điều hành; the
  timeline groups rows by day ("05 THÁNG 9 2026",
  "n mục") and opens the same panel inline; footer "Hiển thị a–b trên n lịch
  sử" with "‹ Trước / Sau ›" under the table, only "Hiển thị n lịch sử" under
  the timeline, which loads its next page of 20 on scroll (BlueDental's own:
  the reference's timeline was seen with one page only); the week runs
  Sunday to Saturday. Vietnamese labels for actions, statuses and
  sources are the reference's. Component: `features/appointments/components/history/`.
  The reference's export was broken while observed, so the three formats are
  BlueDental's own full-column output.

---

## Survey pass 2026-08-31 — the whole record, tab by tab

Every one of the ten tabs was captured on the reference at 1600×900 and set
beside the local screen. Captures are in `reference-private/survey-patient/`.

### Header

The tab row is a flat 40px row, not pills: `padding: 2px 16px`, `14px/600`,
inactive `#475569`, active `#2671D8` on `#E7F0FB` with a 2px `#1B2A41` rule
under it. On its right sits a two-way switch, 125×32, radius 6, `13px/500`:
**Chi tiết hồ sơ** / **Bệnh án**. Both are now built; the view rides in the URL
as `?view=medical-record`, so a bệnh án can be linked to.

### Bệnh án

| Area | Reference |
|------|-----------|
| Left | Card "Mục lục bệnh án" / "N biểu mẫu", then nine numbered rows, each a tinted card with an icon chip and a coloured `+ Thêm` |
| Right | The sheet being worked on; empty reads `Chưa có phiếu bệnh án. Chọn "Thêm" ở mục lục để tạo phiếu mới.` |
| Bottom | `Từng phiếu` / `Toàn bộ` · `Zoom` − 100% + · `In biểu mẫu` · `Đồng bộ phiếu` · `Lưu` |

The nine forms, with the tint / accent / icon background measured off the
reference's own computed styles (rows 8 and 9 repeat rows 1 and 2):

| # | Form | tint | accent |
|---|------|------|--------|
| 1 | Bìa hồ sơ bệnh án | `#F4F8FF` | `#3075CC` |
| 2 | Bệnh án ngoại trú Răng Hàm Mặt | `#F0FBF9` | `#22B5A6` |
| 3 | Bệnh án chỉnh nha | `#FFF7F1` | `#D97A40` |
| 4 | Phiếu Tư Vấn Tổng Quát | `#FAF6FF` | `#A174E0` |
| 5 | Phiếu tư vấn và xác nhận đồng ý điều trị | `#FFF9EF` | `#E2A32A` |
| 6 | Giấy đồng ý thực hiện phẫu thuật/thủ thuật | `#F2FCF5` | `#18AA65` |
| 7 | Phiếu phẫu thuật/thủ thuật | `#FFF5F7` | `#F05D79` |
| 8 | Phiếu theo dõi điều trị | `#F4F8FF` | `#3075CC` |
| 9 | Phiếu chăm sóc | `#F0FBF9` | `#22B5A6` |

Reads `GET /api/v1/patient-medical-record/files/{patientId}`, which answers a
list of *files* — several sheets of the same form may sit on one record.

### Kế hoạch điều trị

Two commands: `+ Tạo kế hoạch mới` (primary) and `👁 Xem tất cả dịch vụ`
(outlined, eye icon). Then two summary cards, each a tinted icon chip, an
UPPERCASE title with its detail under it, and the count as a round red badge on
the far right: `DỊCH VỤ ĐANG ĐIỀU TRỊ` and `DỊCH VỤ CÓ CÔNG ĐOẠN GẦN NHẤT`.
`Cột hiển thị` sits right-aligned above the table.

### The remaining tabs

| Tab | Reference | Local |
|---|---|---|
| Hình ảnh | `Giai đoạn điều trị` select + `Tải ảnh`; dashed gallery card, "Không có ảnh trong bộ lọc đã chọn" | matches |
| Labo | three chips (Đơn hàng mới / Tiếp tục công đoạn / Bảo hành), `Tạo phiếu Labo`, ten columns | column names match; cells, pills, row actions and the dialog did not (rebuilt 2026-09-05, see Tab 6) |
| Đơn thuốc | `+ Tạo đơn thuốc`; Mã đơn thuốc · Bác sĩ · Chẩn đoán · Tái khám · Ngày tạo · Thao tác | matches |
| Chăm sóc KH | eight chips, `+ CSKH đặc biệt`, nine columns, pager counts "nhật ký"; Chi tiết phiếu / Cập nhật / Xóa lượt chăm sóc dialogs | matches (rebuilt 2026-09-05; house chrome and the shared 440px confirm dialog are the only deviations) |
| Lịch sử dư nợ | Ngày giao dịch · Loại · Số tiền · Nhân viên · Ghi chú | matches |
| **Hóa đơn** | **`Nội dung đang được hoàn thiện.`** — not built on the reference | BlueDental already has a real invoice table, so it is **ahead**; left as it is |

---

## What BlueDental now does (pass 2)

### Bệnh án — built end to end

- New aggregate `PatientMedicalRecord` (patient, branch, form, title, sort
  order, JSON content) with `MedicalRecordForm` naming the nine printed forms,
  migration `20260831060000_AddPatientMedicalRecord`, an app service and an
  explicit controller at `api/v1/app/patient-medical-records`.
- A new ability subject `patientMedicalRecord` (read/create/update/delete/print)
  in the catalog and in the role-permission tree.
- The view reuses what the app already has rather than growing a second
  implementation: **`MedicalRecordSheet`** — the A4 form Danh mục draws for
  "Bệnh án mẫu" — plus `SegmentedTabs` and `ConfirmDeleteDialog`.
- Only the filled cells are stored. The printed layout lives on the client, so
  changing a form never migrates anyone's record.

### Everything else

- The tab row is the reference's flat row, scoped to this page so the shared
  pill switcher used by Danh mục and Labo is untouched.
- Kế hoạch điều trị's summary cards rebuilt to the reference's shape; the eye
  icon added to `Xem tất cả dịch vụ`.
- Chăm sóc KH's pager counts "nhật ký", as the reference counts them.

### Still divergent, on purpose

1. **Only form 2 is drawn to the reference's layout.** "Bệnh án ngoại trú Răng
   Hàm Mặt" is the one printed form BlueDental has, because it is the one Danh
   mục already builds. The other eight could only have been seen by pressing
   "Thêm" on the reference, which writes, so their layouts were never observed
   and are not reproduced. Adding one of them opens a plain A4 sheet of the
   clinic's own instead — the form's title, a ruled body, and a
   "Bắt đầu từ mẫu" picker that drops in one of the clinic's own
   **Danh mục → Bệnh án mẫu** entries. Every index row therefore produces a
   sheet that can be written on and saved; none of them claims to be the
   reference's printed form.
2. **No `Đồng bộ phiếu`.** The reference's button copies patient details into
   the sheet's header cells. What it copies was not observed, so it is left out
   rather than guessed — see `docs/clone/unknowns.md`.
3. **Table headers are uppercase.** `index.css` uppercases every table header in
   the app; the reference uses sentence case at 14px/500. Changing it would
   touch every screen including the frozen `/taxonomy`, so it is left alone and
   noted here.
4. **The tab row wears the app's pills.** The reference draws a flat underlined
   row here. BlueDental switches screens with pills everywhere else — Danh mục,
   Labo, Vật tư — and staying consistent inside the application was chosen over
   matching the reference on this one row. It sits on the same white strip
   `/materials` uses, sharing the card with the Chi tiết hồ sơ / Bệnh án switch.
5. **Hình ảnh follows the reference again.** On 2026-08-28 the gallery was
   stretched to fill the screen; on 2026-09-05 the tab was rebuilt to the
   measurements in *Tab 5* above — content-height toolbar and day timeline,
   280px cards, drag-to-reorder within a day, a free in-house viewer in place of
   lightGallery — so it is once more a short box with white space under it.
6. **`Chăm sóc sau điều trị`** column on the Hồ sơ table still needs care
   records tied to a treatment stage, which BlueDental does not model. A column
   that could only ever say "Chưa chăm sóc" would state something it cannot know.
7. **Hóa đơn** is ahead of the reference, not behind it.

### The hồ sơ dialog

`Chỉnh sửa hồ sơ` on the record opens the **same** `PatientEditorDialog` the
list opens — one dialog, 1240px, seventeen fields across three columns,
including **Thẻ hồ sơ**. It once looked like a different screen here: the
dialog's styling lives in `patient-management/components/patient.css`, which
only `PatientManagementPage` imported, so opening it from a record produced an
unstyled form whose tag field was invisible. The dialog imports its own
stylesheet now. `patient.spec.ts › the record opens the same hồ sơ dialog the
list opens` holds the two entry points to the same field list.

Beside the patient's name sits the tag chip: 32×24, `#E7F0FB` on `#2671D8`,
4px radius, no border — measured off the reference's computed styles.

---

## Survey pass 2026-08-31 (tối) — Bệnh án, đọc từ phiếu thật

Lần khảo sát trước tôi ghi "tám biểu mẫu không quan sát được vì bấm *Thêm* là
ghi". Nay trên bản gốc **đã có sẵn ba phiếu**, nên đọc được mà không cần ghi gì.
Toàn bộ phần dưới đây đo trên phiếu có thật, chỉ đọc.

### Mục lục — phiếu nằm **lồng trong hàng biểu mẫu**

Đây là điểm tôi dựng sai trước đó: tôi để phiếu thành hàng chip phía trên khung
giấy, còn bản gốc **nhét mỗi phiếu thành một thẻ ngay dưới biểu mẫu sinh ra nó**.

| Thành phần | Bản gốc |
|---|---|
| Panel | 320px, `rounded-xl`, viền `--bd-line`, dính `top: 132px` |
| Đầu panel | Icon + "Mục lục bệnh án" + "N biểu mẫu" (**đếm phiếu**, không phải biểu mẫu) + nút thu gọn (lucide `PanelLeftClose`, aria-label "Thu gọn mục lục bệnh án", title "Thu gọn mục lục") |
| Thu gọn (≥ lg) | Lưới `320px 1fr` → **`64px 1fr`** (transition 200ms); panel giữ nguyên chiều cao, đầu panel chỉ còn nút `PanelLeftOpen` căn giữa (aria-label "Mở rộng mục lục bệnh án", title "Mở rộng mục lục"); danh sách ẩn. State thường (`useState(false)`), không lưu. Đọc từ bundle 2026-09-24 |
| Hàng biểu mẫu | `rounded-2xl`, nền tint riêng, `padding: 8px 10px` |
| Thẻ phiếu | 268x113, `rounded-xl`, viền 2px `#D7E0ED`, nền trắng, `shadow-sm`; hover nhấc `-2px` |
| Thẻ đang mở | viền `#2671D8`, nền `#EAF2FD`, quầng `ring-2` 20% |
| Trong thẻ | chip icon 36px, tiêu đề (2 dòng, 14px/500 `#1B2A41`), huy hiệu `Bản 01` + `Tạo: dd/MM/yyyy HH:mm` |
| Huy hiệu | `#E5F0FF` trên `#1769E0`, 11px/700, bo 6px |
| Bên phải thẻ | ô tích (góc trên) và ba nút in / sửa / xoá, `#53657D` |

`Bản NN` đánh số **trong phạm vi từng biểu mẫu**, đệm hai chữ số.

Panel phải: `Bản NN` (12px/400 `#1B2A41`) trên tên biểu mẫu (16px/500 `#2671D8`).

Thanh dưới **nổi giữa trên tờ giấy**, bo tròn, có đổ bóng — không phải footer
chạy hết chiều ngang.

### Ba biểu mẫu đọc được

Bản gốc dựng mỗi tờ A4 trong **`<iframe>`** (cách ly để in). BlueDental dựng
thẳng trong trang; khác kiến trúc nhưng cùng kết quả in.

**1. Bìa hồ sơ bệnh án** — mẫu bìa chuẩn Bộ Y tế. Đếm được **20 checkbox** và
**36 ô contenteditable**:

- 2 checkbox giới tính (Nam/Nữ)
- 15 checkbox trong bảng "Phần kiểm soát", 3 checkbox ở ba dòng kết quả
- Bảng kiểm soát là **hai cột `Nội dung` / `Đầy đủ / Đạt` cạnh nhau**, mục ghép
  đôi theo hàng; ô nhãn phải để trống **vẫn có** ô tích; nhóm
  "6. Thanh toán ra viện" tích ngay trên **dòng tiêu đề** và không có mục con
- Hai cột `Số lượng (ngày)` của bảng thành phần **không điền được** — là chỗ
  trắng in ra viết tay
- Mã bệnh nhân, họ tên, ngày sinh, tuổi, địa chỉ **được mồi từ hồ sơ nhưng vẫn
  sửa được**

**4. Phiếu Tư Vấn Tổng Quát** — **không có ô nhập nào**. In ra rồi điền tay, nên
không có gì để lưu.

**2. Bệnh án ngoại trú Răng Hàm Mặt** — đã dựng từ trước, dùng chung tờ A4 mà
Danh mục vẽ cho "Bệnh án mẫu".

### BlueDental làm theo

- Mục lục dựng lại đúng: thẻ phiếu lồng trong hàng biểu mẫu, đủ huy hiệu
  `Bản NN`, ngày tạo, ô tích, in / đổi tên / xoá.
- Dựng mới `MedicalRecordCoverSheet` (biểu mẫu 1, 2 mặt, 20 ô tích) và
  `MedicalRecordConsultationSheet` (biểu mẫu 4, chỉ để in — nút **Lưu** khoá lại
  vì không có gì để lưu).
- Thanh dưới nổi giữa trên giấy như bản gốc.
- Sáu biểu mẫu còn lại vẫn mở tờ A4 trắng của phòng khám, bắt đầu được từ
  "Bệnh án mẫu" — bố cục in của chúng vẫn chưa quan sát được.

### Còn khác, có chủ ý

1. **View Bệnh án nằm trong URL của BlueDental** (`?view=medical-record`), bản
   gốc giữ nguyên `?tab=...` và không ghi view vào URL. Giữ bản của tôi: có thế
   mới gửi link thẳng tới bệnh án được, và test dựa vào đó.
2. **Không có `Đồng bộ phiếu`.** Bản gốc có nút này; nó chép thông tin bệnh nhân
   vào các ô đầu phiếu. Chép những gì thì chưa quan sát được — xem
   `docs/clone/unknowns.md`.
3. **Letterhead phòng khám để trống.** Bản gốc in tên/địa chỉ/điện thoại chi
   nhánh lên biểu mẫu 1 và 4. Lấy được dữ liệu đó phải import chéo feature
   (`organizations`), mà CLAUDE.md muc 4.2 cấm. Cần một hook dùng chung cho
   thông tin chi nhánh rồi mới nối vào — chưa làm trong đợt này.
4. **Ô tích trên thẻ phiếu** dùng để chọn phiếu đem in / xem ở chế độ "Toàn bộ".
   Bản gốc dùng nó làm gì thì chưa quan sát được; đây là suy đoán, đã ghi vào
   `unknowns.md`.

---

## Đối chiếu ảnh chụp — tab Chẩn đoán & Tư vấn (2026-08-31)

Chụp bản gốc và local **cùng khung 1920x900**, đặt cạnh nhau. Ảnh nằm trong
`reference-private/survey-patient/` (có dữ liệu bệnh nhân thật, không commit).

Lần chụp đầu tôi rơi vào một bệnh nhân **do e2e tạo** nên tab trống trơn —
danh sách sắp mới nhất trước, mà 20 bệnh nhân mới nhất đều là rác test hôm nay
(`BD260044`–`BD260055`, 0 chẩn đoán). Trong 63 bệnh nhân thì **43 có dữ liệu
lâm sàng**; seeder không thiếu. Đã chụp lại trên bệnh nhân có dữ liệu thật.

### Khớp

Panel ảnh bên trái (ba nút icon xếp dọc, vùng thả ảnh gạch đứt, đúng câu chữ),
thẻ "Tạo chẩn đoán" + nút tròn xanh, hai dòng chữ xanh bên phải, sáu cột, cụm
thao tác `Tạo Dịch Vụ` + lịch + thùng rác, nút "Phiếu tư vấn" và dòng chữ xanh
dưới cùng.

### Lệch, đã sửa

| Chỗ | Bản gốc | Local (trước) |
|---|---|---|
| Số phiếu | `#2671D8`, 14px/**700** | navy `#1c3566`, 600 |
| Răng | `#2671D8`, 14px/**700** | **không xanh được** |
| "Chưa cập nhật" | `#E5484D`, 500 | `#d4380d`, 600 |

Ô "Răng" là **lỗi độ đặc hiệu CSS**: `.pd-cell-link` đặt trên cùng thẻ `<b>` mà
`.pd-cell-stack > b` nhắm tới, mà selector sau đặc hiệu hơn (0,1,1 so với 0,1,0)
— nên màu xanh **chưa bao giờ hiện ra** kể từ khi viết.

Thêm token dùng chung `--bd-link: #2671d8` vào `:root`. Nó **không phải**
`--bd-blue` (`#1c3566`) — token kia là navy thương hiệu của app. Bản gốc dùng
`#2671D8` cho link và viền chrome đang chọn; trước đây màu này nằm rải rác dạng
hex thô trong `calendar.css`. Chỉ áp token vào **bốn chỗ đã đo được** là màu đó:
số phiếu, ô răng, tiêu đề panel phiếu bệnh án, viền thẻ phiếu đang mở, và chip
thẻ hồ sơ.

### Lệch, **không** sửa — vì thống nhất nội bộ thắng

| Chỗ | Bản gốc | BlueDental | Lý do giữ |
|---|---|---|---|
| Header bảng | `text-transform: none`, 14px/500, nền `#F6F8FB`, padding `8px 16px` | `uppercase`, 11.5px/700, nền `#FAFBFD` | `index.css` viết hoa header **toàn ứng dụng**. Sửa là đụng mọi màn, kể cả `/taxonomy` đang đóng băng |
| Phân trang | ô "20 / trang" **trước**, rồi "Hiển thị …" | "Hiển thị …" trước, rồi ô chọn | Thứ tự do AntD `showTotal`/`showSizeChanger` qua `useTablePagination` dùng chung |
| Cỡ chữ ô | 14px | 13px (dòng chính) / 12px (dòng phụ) | Cùng thang chữ với mọi bảng khác trong app |
| Hàng tab | gạch chân phẳng | pill | Đã chốt ở lần trước theo yêu cầu đồng bộ với `/materials` |

Ba dòng đầu là **một quyết định**: đổi thang chữ và kiểu header cho khớp bản gốc
thì phải đổi toàn ứng dụng. Cần anh chốt trước khi làm.

### Còn tồn — rác dữ liệu test

E2E tạo bệnh nhân mới mỗi lần chạy và **không dọn**, nên đầu danh sách bệnh nhân
ngày càng nhiều hồ sơ rỗng. Không phải lỗi sản phẩm nhưng làm demo khó xem và
làm chính việc đối chiếu ảnh bị sai lần đầu. Nên cho các spec đó dọn hồ sơ chúng
tạo ra, hoặc seed lại DB trước mỗi đợt đối chiếu.

---

## Đối chiếu cột từng tab (2026-08-31) — sau khi seed đủ dữ liệu

Trước đợt này bốn tab không so được vì local trống: **Hình ảnh** 0 dòng,
**Hóa đơn** 71 dòng nhưng dồn hết vào **một** bệnh nhân, **Labo** 5 bệnh nhân,
**Chăm sóc KH** 11. Nay cả bốn phủ **63/63** bệnh nhân chi nhánh 1.

Cột local đối chiếu với bản ghi khảo sát bản gốc ở trên:

| Tab | Bản gốc | Local | Kết quả |
|---|---|---|---|
| Labo | 3 chip + `Tạo phiếu Labo`, 10 cột | 3 chip + nút, 10 cột đúng tên | tên cột khớp; ô, pill, thao tác và dialog lệch — dựng lại 2026-09-05 (Tab 6) |
| Đơn thuốc | Mã đơn thuốc · Bác sĩ · Chẩn đoán · Tái khám · Ngày tạo · Thao tác | y hệt | khớp |
| Chăm sóc KH | 8 chip, `CSKH đặc biệt`, 9 cột, phân trang đếm "nhật ký" | 8 chip **có số thật**, đủ nút, 9 cột, đếm "nhật ký" | khớp |
| Lịch sử dư nợ | Ngày giao dịch · Loại · Số tiền · Nhân viên · Ghi chú | y hệt | khớp |
| Hình ảnh | select `Giai đoạn điều trị` + `Tải ảnh`, thẻ gallery | y hệt, nay có ảnh thật | khớp |
| Hóa đơn | **`Nội dung đang được hoàn thiện.`** trên bản gốc | bảng thật, 7 cột | BlueDental **đi trước** |

Hai chỗ số đếm trông sai nhưng **kiểm tra ra là đúng**:

- Chip Lịch hẹn đọc `319 Đã hẹn / 80 Đã đến / 3 Đã huỷ / 4 Trễ hẹn`. Trông như
  đếm toàn chi nhánh, nhưng bệnh nhân demo này thật sự có **406 lịch hẹn**
  (319+80+3+4). Seeder lịch hẹn dồn nhiều lịch vào một hồ sơ — lệch dữ liệu,
  không phải lỗi giao diện.
- Chip CSKH từng đọc 0 hết dù có 3 dòng. Ba dòng đó do seeder cũ tạo, đều ở
  trạng thái *chưa chăm sóc* — nên **0 là đúng**. Đã xử lý ở phần seed bên dưới.

### Seed lại cho bốn tab

Seeder mới `BlueDentalPatientTabsDemoSeeder` chạy **theo từng bệnh nhân**:
3 ảnh, 2 hóa đơn (một đã thu đủ, một thu 40% để tab dư nợ có số dư), 1 phiếu
labo, 2 lượt CSKH (một đã hoàn thành và có đánh giá, một còn mở).

Hai điều đáng ghi:

1. **Ảnh phải có file thật.** `PatientImage` giữ `BlobName`; seed suông thì
   thumbnail vỡ. `DemoPngWriter` sinh PNG gradient ngay trong code (tự dựng
   IHDR/IDAT/IEND, CRC32 trên `ZLibStream`) — không commit file nhị phân, không
   thêm thư viện ảnh. Kéo theo: **DbMigrator nay phải cấu hình MinIO** như
   HttpApi.Host, nếu không `IBlobContainer` không resolve được.
2. **Phiếu labo phải trỏ vào bản ghi supplier/material**, không chỉ tên. Seeder
   cũ đã cố ý làm vậy và có comment giải thích; bản đầu của tôi để null nên cột
   Nhà cung cấp / Vật liệu ở `/labo/mau-labo` thành "—" và test canh đúng chỗ đó
   đỏ ngay.

Điều kiện idempotent kiểm **theo đúng id sẽ tạo**, không phải "bệnh nhân này đã
có bản ghi nào chưa". Hỏi kiểu sau thì bản ghi của seeder khác chặn mất seeder
này — đó chính là lý do tab CSKH của bệnh nhân demo chính vẫn đọc 0 hết. Chạy
migrator hai lần liên tiếp cho ra **đúng cùng số dòng**.

---

## Nút tag và bảng chọn tag — đo trên bản gốc (2026-09-03)

Khảo sát **chỉ đọc**: đăng nhập, mở popover, đo, đóng. **Không bấm vào tag nào**
— bấm là gắn tag thật vào hồ sơ bệnh nhân trên production.

| Thành phần | Bản gốc |
|---|---|
| Nút | `aria-label="Thêm tag"`, **32×24**, nền `#DCEBFA`, icon `#2671D8`, bo 4px, không viền |
| Bảng | **258px**, mở **dưới nút, mép trái thẳng mép nút** (không phải canh phải), hở **9px**, **không có mũi tên** |
| Ô tìm | đặt trong khối `padding: 12px`, gạch dưới `#DCE3EE`, placeholder `Tìm tag` |
| Dòng tag | cao **40px**, `padding: 8px 12px`, `gap: 8px` |
| Chip | chữ **12px/700** trắng, nền lấy theo màu tag |
| Đang gắn | có **dấu tích** ở mép phải |

BlueDental đã chỉnh theo đúng các số này: đổi `bottomRight` → `bottomLeft`, tắt
mũi tên (chính nó tạo ra khoảng hở 16px thay vì 9px), panel 258px, dòng 40px,
chip 12px/700, nút đổi nền `#e7f0fb` → `#dcebfa`.

Đo lại sau khi sửa: rộng **258** (gốc 258), hở **8** (gốc 9), lệch trái **4**
(gốc 1), dòng **40** (gốc 40).

Một điểm **bản gốc cũng bị**: ở cửa sổ hẹp, cột `Thao tác` ghim phải của bảng
che mất phần đuôi tiêu đề `Phương thức thanh toán`. Không phải chuyện BlueDental
làm sai — nên test đo phần này chạy ở khổ đủ rộng chứ không khẳng định điều mà
bản gốc cũng không giữ.

## Chẩn đoán & Tư vấn — đo lại panel ảnh và nút "+" (2026-09-03)

Khảo sát **chỉ đọc** ở 1600×950. **Không bấm nút "Thêm ảnh"** — nó mở hộp chọn
file và dẫn tới upload thật.

### Nút "Tạo chẩn đoán +"

Cả cụm là **một** `<button>` 146×28 chứa nhãn và vòng tròn:

| Phần | Bản gốc |
|---|---|
| Nhãn | **16px/700**, `#1B2A41` |
| Vòng "+" | `<span>` **28×28**, tròn, nền `#2671D8`, icon **16px** trắng |
| Thanh đầu thẻ | `sticky top-0 z-30`, nền trắng, gạch dưới `#DCE3EE`, cao 67px |

BlueDental trước đó dùng nút tròn mặc định của AntD (**32px**) nên nhìn nặng
hơn tiêu đề. Đã ép về 28px, icon 16px, và nhãn đổi 600 → **700**.

### Panel ảnh — ba nút và hành vi

| Nút | Icon | Bấm vào ra gì |
|---|---|---|
| `Thêm ảnh` | `lucide-zoom-in` | Mở hộp chọn file để tải ảnh (**không thử**) |
| `Danh sách ảnh` | `lucide-grid-2x2` | Modal **"Chọn ảnh hiển thị"**, rỗng ghi "Chưa có ảnh nào.", footer `Chọn tất cả` + `Xong` |
| `Danh mục` | `lucide-list` | Dialog toàn khung **"Thư viện ảnh lâm sàng"** (cột chủ đề 256px + tờ nội dung + dải chip "Nội dung tư vấn"); staging rỗng ghi "0 nhóm chủ đề" và "Chưa có dữ liệu tư vấn". Ghi nhận cũ "Popover" là sai — sửa 2026-09-08, chi tiết ở mục panel ảnh phía trên |

Lưu ý: icon nút đầu là kính lúp nhưng **chức năng là tải ảnh**, không phải zoom.

| Thành phần | Bản gốc | BlueDental |
|---|---|---|
| Thẻ ảnh | 350px, trắng, viền 1px `#DCE3EE`, bo 12, đệm 8 | khớp |
| Vùng thả | `#E6EAF0`, bo 12, cao 240, rộng 332 | khớp |
| Ba nút | 36×36, `rgba(0,0,0,.8)`, bo 6, cách 4px, icon trắng | khớp |
| Chữ vùng thả | 14px/500 `#5A6B82` | khớp |

Ba hành vi và toàn bộ số đo panel ảnh **vốn đã đúng** và đã có test từ trước;
lần này chỉ nút "+" phải sửa.

### Còn khác, có chủ ý

Vòng "+" ở bản gốc là `#2671D8`; BlueDental vẽ bằng màu primary của **v2**
(indigo `#6366f1`) cho thống nhất với toàn ứng dụng sau đợt restyle. Kích thước
thì đã khớp.

### Panel ảnh — cách ảnh được chọn và xem (đo 2026-09-03)

Bên bản gốc nay đã có ảnh thật nên quan sát được đầy đủ. **Không bấm "Thêm
ảnh"** (mở hộp chọn file).

**Ngoài panel.** Ảnh được chọn xếp **dọc**, mỗi tấm bọc trong `<a>` cao 240px,
`object-fit: cover`, bo 12px, cách nhau 8px, rộng hết thẻ (332px). Bấm vào mở
**overlay xem ảnh** — bản gốc dùng lightGallery (`lg-react-element`).

**Modal "Chọn ảnh hiển thị".**

| Thành phần | Bản gốc |
|---|---|
| Modal | rộng **1024px** |
| Tiêu đề nhóm | ngày chụp, **12px/600** `#5A6B82` |
| Thẻ | **280px**, bo **22px**, đệm **12px**, nền trắng, đổ bóng `0 10px 24px rgba(15,23,42,.05)`, **viền xanh khi được chọn** |
| Ảnh trong thẻ | **254×190**, `object-fit: cover`, bo **18px** |
| Ô tích | đè lên góc trên trái của ảnh |
| Dưới ảnh | tên file, rồi `dd/MM/yyyy HH:mm` |
| Góc dưới phải | hai nút tròn: **kéo sắp xếp** và **xoá** (đỏ) |
| Footer | `Chọn tất cả` + `Xong` |

**BlueDental làm theo**, với ba điểm hành vi anh yêu cầu:

1. **Ảnh mới tải lên hiện ngay.** Trạng thái lưu là danh sách *bị ẩn*, không
   phải danh sách *được chọn* — nên một tấm vừa có là hiện luôn, không phải vào
   chọn thủ công. `Chọn tất cả` xoá sạch danh sách ẩn.
2. **Tải ảnh có loading**: nút "Thêm ảnh" quay, vùng thả đổi thành `Spin`.
3. **Bấm ảnh mở overlay**: dùng `Image.PreviewGroup` của AntD — có đếm `1 / 3`,
   nút chuyển ảnh, xoay/lật/zoom, nền mờ `rgba(0,0,0,.45)`. Dùng component sẵn
   có của app thay vì thêm lightGallery.

Nút xoá trên thẻ nối vào `useDeletePatientImage` đã có sẵn.

~~**Chưa làm:** nút kéo sắp xếp mới chỉ có hình. Bản gốc lưu thứ tự ở đâu thì
chưa quan sát được.~~ **Đã trả lời 2026-09-08** — `PUT /v1/patient-images/reorder`
với `{ id, ordering }`, kéo thả trong phạm vi một ngày. Xem mục 2026-09-08 §2.
Đoạn dưới đây cũng đã lỗi thời ở hai chỗ: bản gốc **không** xếp vùng thả lên
trên ảnh, và `Danh mục` mở **modal** chứ không phải popover — xem §1 và §3.


---

## Survey pass 2026-09-05 — Lịch hẹn row actions and the edit dialog

Observed read-only on staging from the user's screenshots; nothing that could
save was pressed on the reference, and no patient data is recorded here.

### Thao tác column

Two icon buttons per row: a pencil (edit) and a red trash. The trash opens a
confirm dialog:

| Part | Reference |
|------|-----------|
| Title | `Xoá lịch hẹn` |
| Body | `Bạn có chắc muốn xoá lịch hẹn này không?` over `Hành động này không thể hoàn tác.` |
| Footer | `Huỷ` (outline) · `Xoá` (red) |

### "Cập nhật lịch hẹn" dialog

The pencil opens the same shell and three columns as **Tạo lịch hẹn** (§2 of
the 2026-08-28 (2) pass), titled **Cập nhật lịch hẹn**, fields pre-filled.
Column 3 starts with a **Trạng thái** select above the `Ghi chú` card. On a
`Trễ hẹn` appointment it offered exactly two options, `Đã huỷ` and `Trễ hẹn`,
the current one ticked. The status is saved by the same `Lưu` as the rest.

BlueDental: the select always offers `Đã hẹn` · `Đã huỷ` · `Trễ hẹn`, in that
order, and shows `Đã đến` only as the current value of a visit that arrived
(the user's decision, 2026-09-05, so a cancelled or late appointment can be put
back on the book from the same dialog). What the reference offers for a booked
or cancelled appointment is in `unknowns.md`.

## Chẩn đoán & Tư vấn — dựng lại form chẩn đoán và chân phiếu theo staging (2026-09-07)

Nguồn: **staging.nfcdental.com** (được phép bấm/thử), đối chiếu thêm bản
production **chỉ đọc**. Chủ dự án chốt: **chỉ làm FE**, dùng component có sẵn,
màu primary của BlueDental (không lấy `#2671D8` của bản gốc), **ưu tiên giống
staging**.

### Form "Tạo chẩn đoán" — mở tại chỗ, không còn modal

Bấm "+" trên đầu thẻ chẩn đoán mở form **ngay trong thẻ** (như bản gốc);
`DiagnosisModal` cũ đã xoá. Bố cục hai cột (`.pd-diagnosis-form`):

| Vùng | Bản gốc / staging | BlueDental |
|---|---|---|
| Nút đóng | vòng tròn đỏ, X trắng, góc trên phải | `Button shape=circle danger`, `.pd-diagnosis-close` |
| Hàng bác sĩ | "Bác sĩ chẩn đoán 1" + nút tròn **36px** "+" bật thêm "Bác sĩ chẩn đoán 2" | `DiagnosisDoctorFields` — `FloatingField` + `.pd-diagnosis-round`; tắt lại thì xoá giá trị bác sĩ 2 |
| Dải tab | Chọn Răng / Hàm Trên / Hàm Dưới / Nguyên Hàm, viên xanh trượt | `ToothPickerTabs` dùng chung (`src/components/ToothChart`). **Lệch có chủ đích**: tab thứ tư đọc "Hai Hàm" (BA, 2026-11-01, R-1095) |
| Loại răng | radio vòng 16px "Răng vĩnh viễn / Răng sữa", chỉ hiện ở tab Chọn Răng | `DentitionRadio` dùng chung |
| Sơ đồ răng | chỉ hiện ở tab Chọn Răng; chọn hàm thì gập | `ToothChart`, `draft.picking` |
| Cột phải **260px** | Chẩn đoán (select có kính lúp) → Ghi chú → hộp xám "Răng đã chọn" → "Thêm chẩn đoán" → "Tạo dịch vụ" + "Lưu Chẩn Đoán" | `.pd-diagnosis-side`; `Lưu Chẩn Đoán` là nút xanh đặc |

- "Răng đã chọn": mỗi răng một chip **cao 28px**, chữ không xuống dòng, X đỏ
  ở góc trên phải (`.pd-tooth-chip`, padding `6px 16px 6px 12px`). Chọn cả
  hàm thì chỉ **một** chip "Hàm trên / Hàm dưới / Hai hàm" (bản gốc: "Nguyên hàm"; R-1095). Chưa chọn gì
  hiện "Chưa chọn răng".
- Chữ trên chip và trong bảng chẩn đoán đúng dạng bản gốc:
  `18, 16 - Mặt ngoài, Mặt nhai`. Tên mặt phụ thuộc góc phần tư
  (`surfaceLabel`): trên → Mặt ngoài ở hàm trên / Mặt trong ở hàm dưới,
  trái/phải → Mặt gần / Mặt xa, giữa → Mặt nhai. `formatTeeth` dùng chung cho
  ~14 chỗ (thẻ tư vấn, kế hoạch, labo, bảo hành…) nên đổi cách viết áp dụng
  toàn app.
- Nút **Lưu Chẩn Đoán / Tạo dịch vụ** chỉ bật khi có bác sĩ 1, chẩn đoán và ít
  nhất một răng. "Tạo dịch vụ" lưu xong mở luôn dialog tư vấn.
- **"Thêm chẩn đoán"** (2026-09-24, đọc từ bundle): cùng điều kiện bật như hai
  nút kia; lưu một chẩn đoán rồi làm trống form (tắt bác sĩ 2, xoá chẩn đoán,
  ghi chú, răng) và **giữ form mở** để tạo tiếp. "Lưu Chẩn Đoán" cũng reset
  nhưng đóng form. Không có khi mở một phiếu để sửa.

### Chân "Phiếu tư vấn" — theo staging, không có nút %/VNĐ

Staging **không** có công tắc giảm giá %/VNĐ mà bản production đang có; chủ dự
án chốt làm theo staging, nên khối đó đã bỏ.

| Dòng | Staging | BlueDental |
|---|---|---|
| Tiêu đề | TỔNG KẾ HOẠCH | `.pd-plan-summary` (`minmax(0,1fr) minmax(0,1.45fr)`) |
| Tổng thành tiền | **chỉ cộng các dòng đã tick** — chưa tick dòng nào đọc "0 đ", tick một dòng đọc đúng "Thành tiền" dòng đó (ảnh staging 2026-09-07) | `usePlanVoucher` cộng `effectiveAmount` của các dòng trong `selected`; không dùng `patient-advises/summary` nữa |
| Voucher áp dụng | nút thẻ "Chọn voucher" → popover ~520px: ô "Tìm voucher theo mã hoặc tên..." với "Đã chọn: 0" bên phải, dưới là hộp viền chứa "Không có voucher nào khả dụng cho kế hoạch điều trị."; dưới nút chữ nghiêng "Chưa có voucher nào cho kế hoạch điều trị." Staging tải `GET /voucher/available?customerTarget=returning` khi mở tab | `AdviseVoucherPicker` + `usePlanVoucher`: `GET /api/v1/app/vouchers/available?orderAmount=<tổng đã tick>` (hook `useAvailableVouchers`), giữ `scopeTarget = treatment` và, từ R-949, cả `scopeTarget = service` khi `targetIds` chứa dịch vụ hoặc nhóm dịch vụ của một dòng đã tick (thẻ có tag "Dịch vụ" + "Áp cho: <tên dịch vụ>", dòng đã áp ghi "Giảm … cho <tên>"); tìm theo mã/tên tại chỗ; mỗi voucher là một thẻ (ảnh staging 2026-09-08): vòng tròn chọn bên trái, mã đơn cách đậm, chip viền mức giảm "10đ"/"10%", tag "Kế hoạch", tên ở dòng dưới, "≈ giảm <số tiền>đ"; thẻ đã chọn viền + nền xanh lá, vòng thành dấu check; "Đã chọn: n" cạnh ô tìm. Chọn xong nút ngoài đổi thành "Voucher (n)" và câu nghiêng biến mất (staging chỉ hiện số lượng vì chọn được nhiều voucher). Cách chọn nhiều/độc quyền và cách lưu voucher lên phiếu là giả định — xem unknowns |
| Tổng tiền | đậm, xanh | `Tổng thành tiền − voucher dịch vụ − voucher kế hoạch` (`planVoucherPricing.priceVouchers`, cùng thứ tự và cách làm tròn với `TreatmentPlan.RedeemVouchers` ở BE — R-949: voucher dịch vụ trừ trước trên đúng dòng nó nhắm, chia theo giá trị dòng; voucher kế hoạch tính trên phần còn lại) |
| Hàng lệnh | select "Chọn bác sĩ điều trị" **296×40** · "Thêm kế hoạch điều trị" **200×40** · "Tạo báo giá" **131×40** · nút in **36×36** | `.pd-plan-actions`, `.pd-plan-print`; đo trùng ở 1600px |

### Sai khác chấp nhận

- Cột đầu bảng "Phiếu tư vấn" của bản gốc là **tay nắm kéo-thả** đổi thứ tự
  dòng; BlueDental không dựng vì chưa có endpoint sắp xếp (đã ghi unknowns).
- Ở 1600px, sidebar BlueDental rộng 250px (bản gốc hẹp hơn) nên radio
  "Răng vĩnh viễn / Răng sữa" rớt xuống dưới dải tab; ở khổ rộng hơn nằm cùng
  hàng. Ở 1280px nút in rớt xuống hàng hai.
- Màu nút/tab là primary của app.

`ToothPickerTabs`, `DentitionRadio`, `toothPicker.ts` chuyển từ
`treatment-management/components/plan` sang `src/components/ToothChart`;
`ToothPickerDialog` của kế hoạch dùng lại, hành vi không đổi
(`treatment-plan-detail.spec.ts` 6/6).

### Panel ảnh — xem ảnh dùng chung với tab Hình ảnh (2026-09-07)

Chủ dự án yêu cầu preview ảnh ở tab tư vấn có đủ thao tác như tab Hình ảnh.
Bấm một ô ảnh trên panel mở `PatientImageViewer` (nền đen, bộ đếm, xoay /
lật / zoom / vẽ chú thích, mũi tên, dải thumbnail, Escape hoặc bấm nền để
đóng) — đúng component của tab Hình ảnh, chỉ duyệt qua các ảnh đang tick trong
"Chọn ảnh hiển thị". Không còn dùng preview mặc định của AntD.

### Panel ảnh — ảnh thay ô kéo-thả, dialog sắp xếp được (2026-09-07, tối)

- Có ảnh thì ô xám "Kéo ảnh vào…" biến mất, ảnh xếp từ trên xuống ngay dưới
  ba nút; vẫn kéo file vào bất cứ đâu trên panel để tải lên.
- "Chọn ảnh hiển thị": mỗi ngày một hàng ngang cuộn ngang (thẻ 280px, không
  xuống dòng). Nút kẹp trước nút xoá kéo đổi chỗ trong ngày, lưu bằng cùng
  `PUT /api/v1/app/patient-images/reorder` của tab Hình ảnh; panel phía sau
  xếp theo thứ tự đó. Kẹp chỉ hiện khi có quyền sắp xếp ảnh.
- Hai nút tròn trên thẻ là 34×34 (staging), ghim đè `.ant-btn-circle`.

## Chẩn đoán & Tư vấn — dialog "Chọn Dịch Vụ" (nút Tạo dịch vụ, staging 2026-09-07)

Bấm "Tạo dịch vụ" trên một hàng của bảng chẩn đoán mở dialog này (đo trên
staging, tài khoản staging bị 403 khi tải danh sách dịch vụ nên chỉ thấy
trạng thái rỗng; xem `unknowns.md`).

| Phần | Staging | BlueDental |
|---|---|---|
| Khung | ~1240 × auto, radius 16, tiêu đề "Chọn Dịch Vụ" 24/600 + chip "Phiếu: <mã>" (h32, radius 8, nền xanh nhạt, chữ 12/600), nút X 24px góc phải | `.tp-dialog.am-dialog`, chip `.am-chip` tô `--bd-primary` 12% |
| Hàng 1 | "Vị trí răng / Vùng điều trị" (ô tĩnh, chữ xanh "Răng …", nút răng tròn xanh phải) · "Nhân sự tư vấn 1 *" (select có kính lúp) + nút tròn "+" · ô 3 trống | `.am-static` + `.tp-tooth-btn`; `FloatingField staffId`; `+` bật "Nhân sự tư vấn 2" + nút X đỏ tắt |
| Hàng 2 | "Chẩn đoán" (ô tĩnh) · "Bác sĩ chẩn đoán 1" (select disabled, nền xám) · "Bác sĩ chẩn đoán 2" (select disabled) | y hệt, đọc từ phiếu |
| Thanh lọc (đo lại 2026-09-24 từ bundle) | component chip dùng chung của bản gốc: dòng 1 = nhãn "Lựa chọn dịch vụ" 14/600 + ô "Tìm dịch vụ" 260px có kính lúp (debounce 300ms); dòng 2 = nút tròn 32px `‹` · dải chip cuộn ngang (ẩn thanh cuộn), **tách 2 hàng** khi > 12 chip (cắt tại điểm cân độ dài nhãn, cap 28 + 4) · nút `›`. Chip 13/500, padding 6×16, viền #DCE3EE nền #F8FAFD, chip chọn tô đặc; bấm lại chip đang chọn = bỏ chọn. **Không** có chip "Tất cả dịch vụ". Nhóm lấy 20/trang theo thứ tự, cuộn gần hết (≤ 96px) thì tải trang sau | `AdviseGroupPicker` + `splitChipRows`; `useTaxonomyGroupPages` |
| Dữ liệu dịch vụ | `careServiceApi.list({ taxonomyId, search, page, perPage: 20, isDeleted: false })` — lọc **ở server**, cuộn tới đáy bảng (400px) thì tải trang tiếp; không lọc `isActive` | `useAdviseCatalog` → `useCatalogOptionSearch({ includeInactive: true })` gửi `isDeleted=false`. Trước 2026-09-24 local tải 200 dòng đầu một lần rồi lọc ở trình duyệt, nên nhóm có dịch vụ nằm ngoài 200 dòng hiện "Không có dịch vụ phù hợp" |
| Bảng | thẻ radius 16; cột ☐ 52 · Dịch vụ 279 · Đơn giá 140 · Số lượng 100 · Giảm giá 260 · Thành tiền 150 · Ghi chú 209; đầu bảng nền xám 40px; rỗng "Không có dịch vụ phù hợp"; dòng chưa tick in Giảm giá "0 đ", Ghi chú "—" | `.am-table` sticky header, cuộn trong 400px; hàng tick: ô giá (`CurrencyInput`), số lượng, `%`/`VNĐ` + giá trị, ghi chú; Thành tiền tính lại ngay |
| Chân | thẻ 715px nền xám: badge tròn số dòng + "Dịch vụ đã chọn với số phiếu chẩn đoán: <mã>", Tổng cộng / Giảm giá / **Thành tiền** (xanh); nút "Lưu" 110px có icon đĩa, mờ khi chưa tick | `AdviseSummaryFooter`; Lưu gọi `POST patient-advises` một lần cho mỗi dòng tick |

Mặc định khi mở: răng và bác sĩ lấy từ phiếu chẩn đoán, nhân sự tư vấn 1 =
bác sĩ chẩn đoán 1, chưa tick dòng nào, không chip nhóm nào được chọn. Đổi răng bằng
`ToothPickerDialog` dùng chung với kế hoạch điều trị.

Mã: `treatment-management/components/AdviseModal.tsx` + thư mục
`components/advise/` (`AdviseHeaderFields`, `AdviseServiceTable`,
`AdviseServiceRow`, `AdviseSummaryFooter`, `useAdviseSelection`,
`useCreateAdvises`, `adviseTypes`, `advise-modal.css`).

## Chẩn đoán & Tư vấn — "Chi tiết phiếu" và hai bản in (2026-09-08)

Nút máy in cạnh "Tạo báo giá" ở chân "Phiếu tư vấn" mở dialog "Chi tiết
phiếu". Bố cục lấy từ ảnh chụp production do chủ dự án gửi và từ bundle
tĩnh của bản gốc (`reference-private/chunk-print.css`, `chunk-quote-*.txt`);
không bấm gì trên production. Mọi màu xanh của bản gốc thay bằng
`--bd-primary`.

| Phần | Bản gốc | BlueDental |
|---|---|---|
| Nút mở | icon máy in, tooltip "In Báo giá"; mờ khi chưa tick dòng nào | `PatientAdviseCard`: `Tooltip` + `disabled={selected.length === 0}` |
| Khung | ~1240px, radius 16, tiêu đề "Chi tiết phiếu" 24/600, X góc phải | `.tp-dialog` dùng chung với kế hoạch điều trị |
| Cột trái | thẻ "Ảnh chẩn đoán" / "Chọn ảnh để đưa vào form in.", nút vuông 36px mở "Danh sách ảnh"; danh sách ảnh cuộn, mỗi ảnh một ô tick "in"; mặc định không tick | `QuoteImageAside` (sticky ≥1024px, tải thêm 10 ảnh khi cuộn) + `QuoteImageListDialog` (ẩn/hiện ảnh trong danh sách, "Chọn tất cả", "Xong") |
| Thông tin | hai khối "THÔNG TIN CHI NHÁNH" (Phòng khám, Địa chỉ, ĐT, Email) và "THÔNG TIN KHÁCH HÀNG" (Mã KH, Họ và tên, SĐT, Địa chỉ) | `QuoteFacts`; chi nhánh từ `useBranchInfo`, tên/logo dự phòng từ `clinicName`/`clinicLogoUrl` của user |
| Bảng | Dịch vụ · Chẩn đoán (xanh, đậm) · Đơn giá "<giá> (SL. n)" · Giảm giá · Thành tiền; chỉ các dòng đã tick | `QuoteServiceTable` (`DataTable` size small, không phân trang, cuộn ngang trong dialog) |
| Tổng | "TỔNG TIỀN:" — Giá dịch vụ / Giảm giá dịch vụ / Giảm giá bác sĩ / **Báo giá** | `QuoteTotalsBlock`; "Giảm giá bác sĩ" = voucher kế hoạch đang chọn |
| Chân | "In hóa đơn kèm chẩn đoán" (viền) · "In Hoá Đơn" (đặc) | `.pq-footer`, mở `QuotePreviewModal` tương ứng |

### Xem trước và in

Cả hai nút mở dialog "Xem trước: <tên phiếu>" (~1000px, thân cuộn tối đa
80vh) với hai nút trên tiêu đề: "Gửi Khách Hàng (Zalo/FB)" (bản gốc cũng
chỉ là nút chờ; local hiện toast "sắp ra mắt") và "In Bản Này" (`window.print`,
CSS `@media print` chỉ giữ lại `.pq-preview-body`, ẩn tiêu đề/nút/mask).
`@page { margin: 0 }` đặt toàn cục trong `styles/index.css` nên trình duyệt
không in ngày giờ / tiêu đề / URL / số trang; phiếu tự mang lề 12mm × 15mm.

| Bản in | Nội dung |
|---|---|
| "Phiếu Báo Giá" (`QuoteSheet`) | Times New Roman 13px; đầu phiếu chi nhánh trái / khách hàng phải; "PHIẾU BÁO GIÁ" + "Ngày: dd/MM/yyyy"; bảng 5 cột; các dòng tổng TỔNG TIỀN / GIẢM GIÁ (âm, đỏ) / GIẢM GIÁ BÁC SĨ (chỉ khi > 0) / THÀNH TIỀN (nền accent 8%); **không** có phần chữ ký (ảnh production 2026-09-08 không in) |
| "Hóa Đơn Kèm Chẩn Đoán" (`DiagnosisInvoiceSheet`) | đầu phiếu 3 cột (logo + phòng khám · "PHIẾU CHẨN ĐOÁN & HÓA ĐƠN" · khách hàng, kẻ đậm dưới); "I. HÌNH ẢNH CHẨN ĐOÁN" (chỉ khi có ảnh tick, lưới 2 cột) ; mỗi chẩn đoán một mục "N. CHẨN ĐOÁN & TƯ VẤN ĐIỀU TRỊ - <TÊN>" với chip "n dịch vụ đang chọn", nút "Sao chép", câu dẫn, thẻ mỗi bác sĩ (Chẩn đoán + "Răng …", Nội dung chẩn đoán, nút "Sửa" mở `RichTextField` tại chỗ, chỉ sống trong bản xem trước), dòng "* Lời dặn của Bác sĩ"; "DANH SÁCH DỊCH VỤ BÁO GIÁ" + dòng tổng; **không** có chữ ký (production không in, 2026-09-08) |

Nội dung chẩn đoán của bác sĩ lấy từ ghi chú phiếu chẩn đoán (`note`) của
dòng tư vấn; khi trống dùng đoạn văn mẫu giống bản gốc. Xem `unknowns.md`.
Quill 2 (`react-quill-new`) xuất mọi dấu cách thành `&nbsp;`, nên khi "Lưu
lại" HTML được chuẩn hoá (`normalizeEditorHtml`) để đoạn văn ngắt dòng bình
thường; nút "Sao chép" lấy chữ thuần qua `htmlToPlainText` (mỗi đoạn một
dòng).

Mã: `patient-management/components/patient-detail/quote/` (`QuoteDetailModal`,
`QuotePreviewModal`, `QuoteImageAside`, `QuoteImageListDialog`, `QuoteFacts`,
`QuoteServiceTable`, `QuoteSheet`, `DiagnosisInvoiceSheet`,
`DiagnosisGroupBlock`, `DiagnosisDoctorCard`, `useQuoteSheet`, `quoteModel`,
`printQuote`, `quote.css`); nối vào `PatientConsultingTab` qua `quoteOpen`.

## Chẩn đoán & Tư vấn — sửa theo phản hồi chủ dự án (2026-09-08, chiều)

Nguồn: ảnh chụp production do chủ dự án gửi, staging (được bấm), bundle tĩnh
`reference-private/chunk-quote.js`. Không bấm gì trên production.

| Việc | Bản gốc | BlueDental |
|---|---|---|
| Click dòng "Phiếu tư vấn" | mở dialog "Cập nhật phiếu dịch vụ" (cùng khung với "Tạo kế hoạch điều trị") | dùng lại `CreatePlanDialog` với prop `advise` (không tạo modal mới); click ô tick / nút thao tác không mở |
| Form "Tạo chẩn đoán" | form nằm **ngoài** bảng, cuộn xuống vẫn thấy hết bảng | `PatientDiagnosisCard` nhận form qua `children`, đặt giữa header sticky và `.pd-diagnosis-table`; thẻ tự cuộn (`overflow:auto`), header `position:sticky` |
| Click dòng "Phiếu chẩn đoán" | mở lại form phía trên với dữ liệu phiếu, nút xanh lá "Cập nhật Chẩn Đoán" | `useDiagnosisEditor.edit(row)` → `PatientDiagnosisForm editing=…` (select Chẩn đoán **sửa được** — sửa 2026-09-22, R-450: `PUT patient-diagnoses/{id}` nay nhận `diagnosisId`, đi qua `PatientDiagnosis.ChangeDiagnosis` nên phiếu đã huỷ / đã điều trị vẫn khoá), `PUT patient-diagnoses/{id}` + toast; **tự cuộn** thẻ lên đầu để lộ form (`revealForm`: `scrollTo top 0` + `scrollIntoView nearest`), cả khi mở bằng nút "+" trên header |
| Nút "Cột hiển thị" | nút 32px, cách bảng 8px, bảng có viền | `.pd-advise-tools` gap 8 + `.pd-advise-table` |
| Toolbar thư viện | mỗi nút có tooltip: "Thu nhỏ", "Phóng to", "Đặt lại", "Đảo tương phản", "Bật chế độ vẽ" / "Đổi màu hoặc độ dày nét vẽ", "Hoàn tác nét vẽ" | `Tool` bọc `Tooltip`, popup mount trong `.pd-lib` (dialog z-index cao hơn body) |
| Bút vẽ | lần đầu bấm: bật vẽ + mở popover "Màu bút / Độ dày nét / Tắt chế độ vẽ"; đang vẽ bấm lại chỉ mở popover; **đóng popover khi đang vẽ** → hiện nút **X đỏ** cạnh bút (tooltip "Tắt chế độ vẽ", nền đỏ 10%, hover 20%); vẽ được cả trên trạng thái rỗng "Chưa có dữ liệu tư vấn" | `ConsultingLibraryToolbar`: `drawing && !paletteOpen` → `Tool danger` (lucide `X` 16); `ConsultingLibrarySheet` đặt `ViewerAnnotationCanvas` lên cả `.pd-lib-body` rỗng; điều kiện hiện X theo bản gốc (không phụ thuộc đã có nét vẽ hay chưa) |
| Nét vẽ khi tờ zoom 125% | nét nằm đúng dưới con trỏ | `ViewerAnnotationCanvas.pointOf` chia offset con trỏ cho hệ số CSS `zoom` (= bề rộng box trên màn / bề rộng layout sau ma trận transform) trước khi nghịch đảo transform — viewer Hình ảnh (transform) không đổi |
| Mũi tên ‹ › trên tờ | đứng yên khi bấm | `.pd-lib-arrow:active` giữ `translateY(-50%)` + `transition:none` (rule toàn cục `button:active { transform: scale(.97) }` đè mất translate → nút tụt nửa chiều cao rồi bật lại) |
| Kéo sắp xếp thẻ trong "Chọn ảnh hiển thị" | thẻ đổi chỗ ngay khi thả, không giật | `ConsultingImageDay` (mỗi ngày một `DndContext`) + hook `useDraggedOrder`: thứ tự vừa thả được giữ cục bộ trong cùng batch với lúc thả, cache TanStack xác nhận sau; thứ tự cục bộ bỏ khi `day.images` đổi identity (cache/rollback). Xem R-301 |

Ghi chú kỹ thuật:

- antd 6 không còn `.ant-popover-inner` / `.ant-tooltip-inner`; DOM là
  `.ant-popover > .ant-popover-container > .ant-popover-content` và
  `.ant-tooltip > .ant-tooltip-container`. CSS mới trong `consulting-library.css`
  / `patient-image.css` nhắm `-container`. Các selector `-inner` cũ ở
  `patient-detail.css`, `treatment-plan.css`, `calendar.css` có thể đã chết —
  chưa đụng.
- Popover bút mount trong `.pd-lib` bị lệch ~200px lúc mở: rc-trigger đo lại
  vị trí khi popup còn đang zoom-in ở scale 0.8 (motion `zoom-big-fast`). Tắt
  motion bằng `motion={{ motionName: "" }}` (`NO_MOTION`), popover đứng đúng
  trên bút (gap 12px, giữa).
---

## Chẩn đoán & Tư vấn — panel ảnh, "Danh mục", và "In chẩn đoán" (2026-09-08)

> **Sau rebase lên `main` (2026-09-08)**: phần **"Danh mục" / thư viện tư vấn**
> ở §3 dưới đây đã được `main` đo kỹ hơn và dựng riêng — xem bảng
> "Thư viện ảnh lâm sàng" ở mục panel ảnh phía trên, và
> `library/ConsultingLibraryDialog`. Bản `ConsultingLibraryModal` của đợt này đã
> xoá. Phần **kéo thả "Chọn ảnh hiển thị"** do `ConsultingImageDay` của `main`
> thực hiện. Phần **"In chẩn đoán"** (§4) là của đợt này và vẫn nguyên vẹn.

Khảo sát **chỉ đọc** trên `staging.nfcdental.com` bằng tài khoản chủ dự án cấp.
Không submit form nào; các nút được bấm chỉ mở dialog. Không ghi giá trị bệnh
nhân thật vào tài liệu — chỉ cấu trúc, theo `.claude/rules/01-production-data.md`.

Ba chỗ bản gốc đã đổi so với đợt đo 2026-09-03, và một chỗ ta đọc sai từ đầu.

### 1. Panel ảnh — ảnh nằm **trên cùng**, không nằm dưới vùng thả

Trước đây ta vẽ vùng thả `Kéo ảnh vào hoặc bấm nút để tải lên` **luôn luôn**,
rồi xếp ảnh xuống dưới. Bản gốc không làm vậy:

```
{shown.length > 0
  ? <LightGallery images={shown} />        // ảnh chiếm cả thân thẻ
  : <div class="h-[200px] xl:h-[240px] bg-[#E6EAF0]">Kéo ảnh vào…</div>}
```

Vùng xám là **chỗ đứng thay** cho ảnh khi chưa có tấm nào — không bao giờ nằm
đè lên trên chúng.

| Thành phần | Bản gốc |
|---|---|
| Thẻ | `w-[350px] rounded-[12px] border-[#DCE3EE] bg-white p-2`, `max-height: 600px`, cuộn dọc |
| Kéo file vào thẻ | viền đổi thành `border-[#2671D8] border-dashed`, phủ `bg-[#2671D8]/10` + chữ **"Thả ảnh để tải lên"** |
| Đang tải | phủ `bg-white/70 backdrop-blur-[1px]` + spinner |
| Ba nút | `absolute left-5 top-5`, `size-9 rounded-md bg-black/80 text-white`, cách 4px |
| Icon | `lucide-zoom-in` · `lucide-grid-2x2` · `lucide-list` (nút đầu **là tải ảnh**, không phải zoom) |
| Mỗi tấm ảnh | `h-[200px] xl:h-[240px] w-full rounded-xl bg-[#E6EAF0]`, `object-fit: cover`, cách nhau 8px, hover `scale-[1.02]` |

**BlueDental làm theo**, và bỏ `Image.PreviewGroup` của AntD: bấm vào một tấm mở
`PatientImageViewer` — trình xem của chính tab Hình ảnh, đã có đếm `n / N`,
zoom / xoay / lật, kéo ảnh khi phóng to và lớp vẽ chú thích. Bản gốc dùng
lightGallery + `LightGalleryAnnotationControls`, tức cùng một bộ chức năng.

### 2. "Chọn ảnh hiển thị" — kéo thả **có lưu**, và card dùng chung với tab Hình ảnh

Đợt trước ghi *"nút kéo sắp xếp mới chỉ có hình; bản gốc lưu thứ tự ở đâu thì
chưa quan sát được"*. Nay đã đo được:

- Dialog dựng bằng `react-beautiful-dnd`: `DragDropContext` → `Droppable`
  **một cái cho mỗi ngày**, `direction="horizontal"` → `Draggable` là từng thẻ,
  tay cầm là nút `lucide-grip-vertical`.
- Thả xong gọi **`PUT /v1/patient-images/reorder`** với `{ id, ordering }`.
- `GET /v1/patient-images` trả về `ordering` trên mỗi bản ghi; trong một ngày
  các thẻ xếp theo `ordering` tăng dần, và chỉ khi cả ngày đó không có
  `ordering` nào thì mới xếp theo `createdAt`.
- Thả sang **ngày khác bị bỏ qua** (`source.droppableId !== destination.droppableId → return`).

Thẻ trong dialog **giống hệt** thẻ của tab Hình ảnh — bản gốc dùng chung một
component, chỉ bật thêm ô tích trên ảnh và tắt nút "xem":

| Phần | Bản gốc |
|---|---|
| Thẻ | `w-[280px] rounded-[22px] p-3 shadow-[0_10px_24px_rgba(15,23,42,.05)]`, viền `#2671D8` khi được tích |
| Ảnh | `aspect-[4/3] rounded-[18px] object-cover` |
| Ô tích | `size-5 rounded-[4px]`, đè góc **trên trái** ảnh |
| Dưới ảnh | tên file `14px/600`, rồi `dd/MM/yyyy HH:mm` `12px` |
| Góc dưới phải | nút tròn `size-9`: kéo sắp xếp, và xoá (`bg-[#FFF1F1] text-[#E5484D]`) |
| Tiêu đề nhóm | ngày, `12px/600 uppercase tracking-wide` |
| Footer | `Chọn tất cả` (secondary) · `Xong` (primary) |
| Rỗng | `Chưa có ảnh nào.` trên nền `#F6F8FB` |

**BlueDental làm theo** bằng đúng component đó: `PatientImageCard` nhận thêm
`checked` / `onCheckedChange` / `showView`, và phần kéo thả tách ra
`PatientImageSortableRow` để tab Hình ảnh và dialog này dùng chung. Việc lưu đi
qua `usePatientImageReorder` sẵn có — hook này gửi `ordering` **của tấm đang
đứng ở chỗ đến**, chứ không phải `index + 1` như bản gốc: `PUT /reorder` của ta
đánh số lại cả chuỗi ảnh của bệnh nhân, nên chỉ số trong phạm vi một ngày sẽ sai
chỗ khi hồ sơ có nhiều ngày.

### 3. "Danh mục" — là **modal**, không phải popover

Đây là chỗ ta đọc sai từ đầu (đợt 2026-08-28 và 2026-09-03 đều ghi *"Popover
Dữ liệu tư vấn"*). Bản gốc mở hẳn một khung
`role="dialog" aria-label="Thư viện ảnh lâm sàng"`:

```
grid  h-[calc(100vh-32px)]  w-[calc(100vw-30px)]  rounded-2xl
      grid-cols-[256px_minmax(0,1fr)]   (dưới 1024px thì cột trái ẩn)
```

| Vùng | Bản gốc |
|---|---|
| Cột trái | avatar ống nghe `size-10 rounded-xl bg-blue-default-50`, tiêu đề **Dữ liệu tư vấn**, phụ đề **"{n} nhóm chủ đề"**, ô tìm **"Tìm chủ đề nha khoa..."** |
| Danh sách nhóm | mỗi dòng: icon `file-text` (một màu cố định theo id), tên, badge `itemCount`, `chevron-right`; dòng đang chọn nền `#DDF1FC`, chữ `#2671D8` đậm |
| Header | chấm tròn màu nhóm → **tên nhóm** → `chevron-right` → **tên mục**, rồi badge `n/N`; nút **Toàn màn hình** (`lucide-expand`) và nút đóng |
| Đáy | `Nội dung tư vấn` + badge số lượng; ô tìm **chỉ hiện khi nhóm có hơn 10 mục**; hàng thẻ `h-11 w-44`, mỗi thẻ có chữ cái đầu, tên 2 dòng, và số thứ tự ở góc dưới phải |
| Sân khấu | nội dung của mục đang chọn, `prose max-w-5xl bg-white px-6 py-8`, phóng bằng `zoom` |
| Rỗng | icon `file-x`, **"Chưa có dữ liệu tư vấn"** / *"Chọn một chủ đề để xem nội dung."*; khi đã chọn nhóm mà mục trống thì **"Nội dung tư vấn đang trống"** / *"Hãy cập nhật nội dung cho mục này."* |
| Thanh nổi | `− · {phần trăm} · + · đặt lại` ‖ `đảo tương phản phim X-quang` ‖ `bút vẽ · hoàn tác`, bo tròn, `bg-white/75 backdrop-blur` |
| Mặc định | 125%; vào **Toàn màn hình** thì đặt lại về **75%** |

API: `GET /v1/taxonomy/?group=consulting_data&perPage=20[&search=][&cursor=]` cho
cột trái, `GET /v1/treatments?taxonomyId=…&includeContent=false&page=&perPage=20`
cho hàng thẻ, và `GET /v1/treatments/{id}` cho thân bài. BlueDental đọc đúng hai
danh mục đó qua endpoint của mình — `/v1/app/taxonomies` và
`/v1/app/catalog-entries` — và **không** cần lần gọi thứ ba: `content` đã nằm
sẵn trên `CatalogEntryDto`.

Thân bài **không** đổ thẳng vào trang: nó đi qua `RichTextView`, tức Quill ở chế
độ chỉ đọc, nên chỉ những thẻ trình soạn thảo biết mới sống sót (§5 CLAUDE.md).

### 4. "In chẩn đoán" — nút giữa của cột Thao tác

Cột `Thao tác` của **Tạo chẩn đoán** có ba nút: `Tạo Dịch Vụ`, một nút icon, và
thùng rác đỏ. Nút giữa vẽ bằng **`lucide-calendar-days`** (viền `#2671D8`,
20px), nhưng tooltip của nó là **"In chẩn đoán"** và bấm vào mở dialog in — nó
**không** đặt lịch hẹn. BlueDental trước đây gán nhầm nó cho `Đặt lịch hẹn`.

Dialog: `size="full"`, tiêu đề **`In chẩn đoán {mã phiếu}`**, thân chia
`grid lg:grid-cols-[320px_minmax(0,1fr)]`.

**Cột trái — "Ảnh chẩn đoán"** (`max-h-[570px] rounded-xl border-2 border-[#c1bfbf] p-3`):

- Đầu thẻ: **Ảnh chẩn đoán** `16px/700` trên *"Chọn ảnh để đưa vào form in."*
  `14px/500`, cạnh nút `size-9 rounded-lg bg-[#2671D8]` icon `lucide-images`,
  tooltip **Danh sách ảnh**.
- Hai tầng chọn: dialog con **"Danh sách ảnh"** quyết định thẻ *bày ra* những
  tấm nào; tích trên thẻ quyết định tấm nào *lên tờ in*.
- Danh sách: `max-h-[480px] space-y-2 overflow-y-auto`, mỗi tấm
  `aspect-[4/3] rounded-md object-cover`, ô tích ở góc **trên phải**.
- Rỗng: nút `h-[180px] bg-[#F6F8FB]` ghi *"Chưa có ảnh hiển thị. Bấm để mở danh
  sách ảnh."*
- Dialog con: lưới `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`, thẻ có ô tích
  góc trên trái và tên file; rỗng ghi *"Chưa có ảnh trong album."*; footer
  `Chọn tất cả` · `Xong`.

**Cột phải — "Phiếu chẩn đoán"** (`rounded-xl border-2 border-[#c1bfbf]`):

- Đầu thẻ: **Phiếu chẩn đoán** `18px/700` trên *"Chỉnh nội dung trước khi in."*,
  cạnh nút secondary **Cập nhật** (`lucide-square-pen`), bị khoá khi đang sửa.
- Thân là tờ A4 `.nfc-diagnosis-print`: `Times New Roman`, `13px`,
  `padding: 20px 28px`.

| Khối | Nội dung |
|---|---|
| Đầu tờ | lưới **3 cột**: `PHÒNG KHÁM / Địa chỉ / ĐT` ‖ `PHIẾU CHẨN ĐOÁN` + *PHÒNG KHÁM NHA KHOA* (căn giữa) ‖ `Mã KH / Họ tên / Ngày sinh / Chẩn đoán / Răng` (căn phải, `Răng` cách trên 16px) |
| Ảnh | chỉ khi có tấm được tích: `h2` **I. HÌNH ẢNH CHẨN ĐOÁN** rồi lưới 2 cột khung `420×220`, ảnh `object-fit: contain` |
| Ghi chú | `Ghi chú: …`, `15px`, cách trên 18px |
| Tư vấn | `h2` **I. TƯ VẤN CHẨN ĐOÁN** — đánh số **II** khi khối ảnh có mặt — rồi khung viền `#d1d5db`, `min-height: 128px` |
| Chân tờ | hai khối chữ ký `Bác sĩ chẩn đoán` / `Khách hàng`, tên cách trên 60px, `(Ký, họ tên)` `15px` |

**"Cập nhật"** biến mọi ô fact thành `contenteditable` (nền `#FFF3E0`, viền
`#F59E0B/45`, focus `#FFE7BA`) và đổi khối tư vấn thành trình soạn thảo. Footer
lúc đó thêm nút **Lưu chẩn đoán** cạnh **In chẩn đoán**.

**Lưu cái gì:** chỉ `{ contentDiagnosis, note }`. Letterhead sửa trên tờ là sửa
cho **lần in này**, không ghi xuống. `contentDiagnosis` đọc lại từ chính dòng
chẩn đoán; chưa có thì tờ mở bằng đoạn văn mặc định của bản gốc.

BlueDental thêm `PatientDiagnosis.ContentDiagnosis` (`text`, migration
`20260908000000_AddDiagnosisPrintContent`) và
**`PUT /v1/app/patient-diagnoses/{id}/print-content`**. Endpoint riêng chứ không
dùng `PUT /{id}`: `UpdatePatientDiagnosisDto` bắt gửi lại bác sĩ và răng, và
`UpdateNote` đi qua `GuardEditable` — mà tờ này thường được viết **sau khi** đã
có dịch vụ, nên một chẩn đoán `Treated` vẫn phải in được với lời tư vấn của nó.

### Chỗ cố ý khác bản gốc

- **Mũi tên trái/phải trên sân khấu Dữ liệu tư vấn.** Bản gốc nối chúng vào
  *danh sách ảnh của bệnh nhân* (`aria-label` là "Ảnh trước"/"Ảnh sau"), nhưng
  sân khấu chỉ bao giờ vẽ `content` của mục tư vấn — nên bấm vào không thấy gì
  đổi. BlueDental nối chúng vào **danh sách nội dung tư vấn**, khớp với badge
  `n/N` ngay trên đầu (badge đó bản gốc cũng đếm theo mục, không theo ảnh). Ghi
  ở `unknowns.md`.
- **Toàn màn hình.** Bản gốc dựng lại bố cục: cột trái và hàng thẻ thu thành hai
  panel nổi bật/tắt được. BlueDental cho khung tràn hết viewport và giữ nguyên
  bố cục. Ghi ở `unknowns.md`.

---

## Chẩn đoán & Tư vấn — dải tab báo giá, và ba chỗ đo lại (2026-09-08, tối)

Nguồn: ảnh chụp chủ dự án cung cấp (bản gốc **chỉ đọc**, không bấm gì thêm).

### 1. Dải tab "Phiếu tư vấn" / "BG n"

`Tạo báo giá` **không** mở tờ in. Nó hỏi trước:

| Phần | Bản gốc |
|---|---|
| Tiêu đề | `Xác nhận` |
| Nội dung | "Tạo báo giá từ các phiếu tư vấn đã chọn đã chọn, bạn có thể chỉnh sửa ở phần báo giá" — chỗ lặp "đã chọn đã chọn" là **của bản gốc**, giữ y nguyên theo quy tắc clone 1:1 |
| Lệnh | `Không` (viền) và `Có` (primary, có icon tick) |

`Có` mở một tab **"BG 1"** ngay cạnh tab `Phiếu tư vấn`, chứa đúng các dòng vừa
tick. Tab đang mở là primary xanh, tab kia là nút viền trắng; tab báo giá có một
**✕ đỏ tròn** ở góc trên-phải để bỏ bản báo giá đó. Bảng trên tab báo giá mang
đúng bộ cột của Phiếu tư vấn, vẫn có `Cột hiển thị`, grip, ô tick và pager.

BlueDental: `useAdviseQuotes` + `AdviseQuoteTabs`. Số "BG n" chỉ tăng. Chân
`TỔNG KẾ HOẠCH` **không** lặp lại dưới tab báo giá. Việc bản gốc có lưu bản báo
giá xuống server hay không thì chưa soi được — xem `docs/clone/unknowns.md`.

~~UNKNOWN_REFERENCE_BEHAVIOR (suy luận…): bấm tab `Phiếu tư vấn` lúc đang mở thì
mở "Tạo phiếu tư vấn".~~ **Đã bỏ 2026-09-22** — chủ dự án xác nhận bản gốc không
làm vậy: bấm vào tab đang mở thì **không có gì xảy ra**. Phiếu tư vấn được tạo
từ dòng chẩn đoán ("Tạo Dịch Vụ"), không phải từ tab strip này.

✕ trên tab báo giá **hỏi trước khi xoá** (đo lại 2026-09-22): hộp "Xóa báo giá"
với câu "Phiếu báo giá BG n sẽ bị xoá và thao tác này không thể khôi phục.", một
dòng phụ "Hành động này không thể hoàn tác.", `Huỷ` và `Xoá` đỏ — đúng hộp
`ConfirmDeleteDialog` mà mọi chỗ xoá khác của app dùng.

### 2. Grip là ô ngoài cùng bên trái

Bản gốc xếp: **grip**, rồi ô tick, rồi `Ngày`. AntD luôn chèn cột chọn lên đầu
bất kể thứ tự `columns`, nên phải khai báo `Table.SELECTION_COLUMN` **sau** cột
grip để antd đặt cột chọn vào đúng chỗ đó.

### 3. Tên bác sĩ trên tờ "In hóa đơn kèm chẩn đoán" sửa được

Chân tờ đó vẽ tên bác sĩ trong một **ô nền vàng nhạt** — sửa được ngay trên tờ,
không phải chữ tĩnh. Tên khách hàng bên cạnh thì không. BlueDental:
`QuoteSignatures` nhận `onLeftNameChange`; ô dùng nền `#FDF6E0`, viền `#E8D9A8`,
và khi in thì bỏ viền/nền để in ra là một cái tên.

### 4. Ảnh trong panel

Danh sách ảnh về nhanh, **file** ảnh mới là chỗ chậm — nên thẻ ảnh phải tự báo
đang tải (vệt sáng chạy trên nền `#E6EAF0`) tới khi chính nó vẽ xong, thay vì để
trống 240px. Xem R-336.

### 5. Panel "Cột hiển thị" (đo lại 2026-09-08 khuya)

Bản gốc dựng panel này giống panel của **Kế hoạch điều trị**, không phải một
danh sách công tắc đơn thuần:

| Phần | Bản gốc |
|---|---|
| Head | `Cấu hình cột` + nút **✕** đóng |
| Mỗi dòng | grip kéo, tên cột, công tắc |
| Chân | nút **`Lưu`** chiếm hết bề ngang |

Tức là **thứ tự cột cũng do người dùng**, và bật/tắt chỉ áp dụng khi bấm `Lưu`.
BlueDental: `adviseColumns.ts` + `AdviseColumnConfig.tsx`, dùng lại
`useDragReorder` và `bd-grip` của Danh mục. Panel sửa bản nháp; đóng bằng ✕ hoặc
bấm ra ngoài là bỏ nháp.

### 6. Hai chỗ đo lại của chân tờ in và cột grip

- Ô tên bác sĩ sửa được vẫn phải **chừa khoảng ký** phía trên như cột khách hàng.
  Trong `<input>` thì khoảng đó phải là `margin-top`, không phải `padding-top` —
  padding chỉ làm ô cao thêm. Ô cũng nằm **giữa** cột, không dán mép trái.
- Cột grip chỉ rộng bằng cái grip (28px). Đặt `width` thôi không đủ: padding
  mặc định của ô bảng antd vẫn giữ cột rộng gần bằng một cột thường, nên cần
  class riêng cắt padding.

### 7. Tab báo giá: chân phiếu và "Sao chép báo giá" (2026-09-09)

Đo lại từ ảnh chụp chủ dự án cung cấp, sửa hai chỗ ghi sai ở mục 1:

- **Chân `TỔNG KẾ HOẠCH` vẫn ở đó trên tab báo giá.** Mục 1 ghi là không lặp lại
  — sai. Bản gốc giữ nguyên khối đó, tính theo **các dòng đã tick của chính bản
  báo giá**, và chỉ đổi lệnh giữa:

  | Tab | Hàng lệnh |
  |---|---|
  | `Phiếu tư vấn` | Chọn bác sĩ điều trị · `+ Thêm kế hoạch điều trị` · `+ Tạo báo giá` (primary) · 🖨 |
  | `BG n` | Chọn bác sĩ điều trị · `+ Thêm kế hoạch điều trị` · `⧉ Sao chép báo giá` (viền) · 🖨 |

- **Thứ tự tab: mới nhất đứng trước.** Sau khi sao chép `BG 1`, dải tab đọc
  `Phiếu tư vấn | BG 2 | BG 1`. Và **✕ chỉ có ở tab đang mở**, không phải ở mọi
  tab báo giá.

`Sao chép báo giá` tạo một bản báo giá **mới** mang cùng dòng và cùng tick, đánh
số tiếp (`BG 2`) và mở luôn. Số thứ tự chỉ tăng: bỏ `BG 1` không làm `BG 2` đổi tên.

BlueDental: trạng thái báo giá nằm ở `PatientConsultingTab` (không phải trong
card), vì `usePlanVoucher` phải nhận đúng bộ dòng và tick của tab đang mở. Mỗi
bản báo giá giữ `selected` riêng.

UNKNOWN_REFERENCE_BEHAVIOR: voucher đã chọn hiện dùng chung giữa các tab (số
tiền thì tính lại đúng theo tab). Hai ảnh đều chưa chọn voucher nên không biết
bản gốc có tách riêng cho từng bản báo giá không.

## Kế hoạch điều trị — tooltip hàng và modal "In bệnh án" (staging 2026-09-09)

Đo trên `staging.nfcdental.com`, tab `?tab=treatment-plan`. Chỉ đọc: mở modal,
đổi file, bấm zoom. Không bấm `In bệnh án` (lệnh in thật), không lưu gì.

### 1. Ba nút hàng đều có tooltip

Bản gốc bọc ba nút này bằng `tooltip-trigger`; nút `+` **không** có tooltip.

| Icon (lucide) | Cột | Tooltip |
|---|---|---|
| `clipboard-list` | Thao tác | `In bệnh án` |
| `receipt` | Thao tác | `Hóa đơn` |
| `eye` | Danh sách dịch vụ | `Danh sách dịch vụ` |

### 2. Modal "In bệnh án"

Bấm `clipboard-list` mở modal `In bệnh án` — **theo bệnh nhân, không theo phiếu**:
request duy nhất khi mở là `GET /patient-medical-record/clinic-files` cùng một
lần đọc lại bệnh nhân. Không có mã `DT…` nào trên modal.

```
┌ In bệnh án                                                              ✕ ┐
│ [Chọn file bệnh án ▾]   Thông tin bệnh nhân được điền từ API; ô nền vàng  │
│                          vẫn có thể chỉnh trước khi in   [−] 85% Fit [+]  │
│ ┌────────────────────── khung xám #F5F5F5, bo 16, viền #E0E0E0 ────────┐ │
│ │                     tờ A4 xem trước, canh giữa, cuộn                 │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
│                                              [ Đóng ]  [ 🖨 In bệnh án ] │
└──────────────────────────────────────────────────────────────────────────┘
```

- Thân modal cao `78vh`, `overflow:hidden`; chỉ khung xem trước cuộn.
- Bản xem trước là `<iframe srcdoc>` rộng 860px, bọc trong một div
  `transform: scale(z); transform-origin: left top` và một hộp ngoài đúng
  kích thước đã thu — nên khung cuộn đo được đúng cỡ tờ giấy đang vẽ.
- **Zoom: 40% → 120%, bước 5%.** Nút `−`/`+` disable ở hai đầu.
- **`Fit` không phải fit-width — nó reset về 85%.** Đo ở khung rộng 1511px,
  811px và 599px đều ra 85%.
- `Chọn file bệnh án` là select có ô tìm kiếm, dấu ✓ ở dòng đang chọn, mở sẵn
  ở **Bìa hồ sơ bệnh án**. Danh sách chín file trùng đúng thứ tự và tên với
  `MEDICAL_RECORD_FORMS` của BlueDental.
- Ô nền vàng sửa được tại chỗ; bản gốc nói rõ là "chỉnh trước khi in", không lưu.
- `Esc` đóng modal.

Ghi chú lệch có chủ ý: bản gốc in **hai** nhãn "Chọn file bệnh án" (một nhãn
tĩnh phía trên, một nhãn nổi trên viền). BlueDental chỉ giữ nhãn nổi —
`FloatingLabel` như mọi form khác trong source.

### 3. Dữ liệu bệnh nhân trên từng file

Mỗi file của bản gốc khai `data-medical-record-field="…patient.…"`, nên danh
tính bệnh nhân được điền sẵn ở **tám trên chín** file (chỉ `Phiếu Tư Vấn Tổng
Quát` không có ô nào).

BlueDental hiện điền cho `Bìa hồ sơ bệnh án` (mã, họ tên, ngày sinh, tuổi, giới
tính, địa chỉ). Các tờ còn lại vẫn để chỗ trống / dòng chấm như trước.

UNKNOWN_REFERENCE_BEHAVIOR
Trang: In bệnh án
Điều khiển: nút `In bệnh án` ở chân modal
Lý do: là lệnh in thật trên hệ thống chạy thật — không bấm.
Action taken: NONE

### 4. Modal "Hóa đơn" — các ô nhập là floating label

Đo lại vì bản BlueDental đang để nhãn tĩnh phía trên ô. Bản gốc dùng đúng kiểu
nhãn nổi như phần còn lại của source (ảnh "Chỉnh sửa hồ sơ"):

| Đo | Giá trị |
|---|---|
| Ô nhập | cao 40px, `padding 0 12px`, viền `#DCE3EE`, bo 8px, chữ 14px |
| Nhãn khi nổi | 13px, `#5A6B82`, nền trắng, `top:0; translateY(-50%)`, `left:18px`, `padding: 0 4px` |
| Nhãn khi nghỉ | 14px, `rgba(90,107,130,.8)` — nằm trong ô, thay placeholder |
| Hai cột | `grid gap-5` (20px), mỗi cột 750px |
| Lưới trong cột | 2 cột, gap 12px |
| Tiêu đề mục | `<h3>` 16px/700 `#1B2A41` |
| `Mẫu` | select có **kính lúp bên trái (prefix)** và chevron bên phải |

BlueDental dùng `FloatingLabel` (không phải `FloatingField` — modal này không
nằm trong `Form`), `floated` lấy từ chỗ ô có giá trị hay không.

## Bệnh án — dựng lại chín tờ A4 từ chính bản in (staging 2026-09-09)

Khảo sát **chỉ đọc**: mở tab, bấm đổi tờ, bấm zoom, đọc `getComputedStyle`, và
đọc **asset tĩnh** (bundle JS) — rule 00 cho phép. Không bấm In, không tick
"có tem", không chọn bác sĩ, không lưu gì lên bản gốc.

### 1. Vì sao phải đổi cách dựng

Bản gốc **không** vẽ chín biểu mẫu bằng component. Mỗi biểu mẫu là **một tài
liệu HTML** của phòng khám (`GET /patient-medical-record/clinic-files`), render
trong `<iframe srcdoc>`. Đo được tổng cộng:

| | Bìa | Ngoại trú | Chỉnh nha | TVTQ | TV+đồng ý | Đồng ý PT | Phiếu PT | Theo dõi | Chăm sóc | **Tổng** |
|---|---|---|---|---|---|---|---|---|---|---|
| Ô nhập | 56 | 142 | 182 | 23 | 82 | 49 | 38 | 111 | 118 | **801** |
| Ô tick | 20 | 18 | 64 | 0 | 21 | 26 | 2 | 2 | 2 | **155** |
| Trang A4 | 3 | 3 | 3 | 1 | 2 | 2 | 1 | 1 | 1 | **17** |

BlueDental trước đó vẽ tay **ba** tờ bằng React và cho sáu tờ còn lại một trang
kẻ dòng trống. Không có cách nào để ba component React đuổi kịp 801 ô trên 17
trang — nên tab này chuyển sang đúng kiến trúc của bản gốc: **tài liệu + lớp
điền ô**, một đường code cho cả chín tờ.

### 2. Hợp đồng của một biểu mẫu

```html
<span data-medical-record-field="cover.patient.code"
      data-field-source="patient.code"        <!-- không bắt buộc -->
      data-placeholder="" data-field-width="100" data-field-full-width="false"
      class="nfc-medical-record-text-field" data-field-type="text"
      contenteditable="true" style="min-width: 100px;"></span>

<input data-medical-record-field="cover.patient.gender-male"
       class="nfc-medical-record-checkbox" type="checkbox" aria-label="Nam">
```

- Ô được điền theo **id của chính nó trước**, rồi mới tới `data-field-source`.
  Nhờ vậy tám tờ dùng chung `patient.nameUppercase`, còn tờ Bìa (vẽ trước khi có
  `data-field-source`) được đặt tên từng ô một.
- `{{branch.name}}`, `{{branch.address}}`, `{{branch.phone}}`, `{{patient.reason}}`
  là token thay trong **text**, không phải trong thuộc tính.
- Trang phân cách bằng `<hr>`: trên màn là nét đứt `2px #b7c0ce`, khi in là
  ngắt trang.
- Các nguồn `data-field-source` bản gốc dùng: `patient.` + `code · name ·
  nameUppercase · dateOfBirth · birthDay · birthMonth · birthYear · age ·
  genderMale · genderFemale · phone · cccd · email · job · reason · history ·
  insuranceNumber · address · country`.
- **`address` và `country` khai ô nhưng bản gốc cố tình không điền** — để phòng
  khám viết tay. BlueDental **có điền địa chỉ** theo yêu cầu chủ dự án
  (2026-10-14, R-942): "Số nhà, Phường, Tỉnh" ở Bìa, Chỉnh nha, TVTQ, TV+đồng ý;
  tờ Ngoại trú tách ba ô Số nhà / Xã, phường / Tỉnh (Thôn và Huyện để trống —
  hồ sơ không lưu). `country` vẫn không điền.
- **Chẩn đoán** (R-942, thiết kế của BlueDental): ô "Chẩn đoán" đầu tiên của sáu
  mẫu (không gồm "II. CHẨN ĐOÁN" của TV+đồng ý — chủ dự án muốn để trống, bác sĩ
  viết tay) nhận các chẩn đoán chưa huỷ ở tab Chẩn đoán & Tư vấn, dạng
  `Tên (răng 16, 26); …`. Mẫu có ngày lấy chẩn đoán từ ngày đó trở đi (như bản
  gốc gọi `patientDiagnoses?fromDate=`), không có thì lấy tất cả. Ô nhận dạng
  còn sót cũng được nối: TVTQ (họ tên, năm sinh, số hồ sơ), TV+đồng ý (mã hồ sơ),
  Chỉnh nha (CCCD).
- Ô nào **không** khác với dữ liệu hồ sơ thì **không lưu**. Bản gốc chỉ lưu ô đã
  ghi đè; nhờ vậy sửa hồ sơ bệnh nhân sau này vẫn hiện lên phiếu.

### 3. Bộ style của tờ A4 (đo nguyên văn từ `<style>` của iframe bản gốc)

| Thứ | Giá trị |
|---|---|
| Chữ | `'Times New Roman', Times, serif` · 13px · line-height 1.5 · `#000` |
| Trang | `210mm × min 297mm`, padding `12mm`, nền trắng, `box-shadow 0 0 10px rgba(0,0,0,.1)` |
| Nền quanh trang | `#f0f0f0`, body padding 20px |
| Ô nhập | `inline-block · min-width 72px · min-height 1.3em · padding 0 3px · border-bottom 1px dotted #000 · background #fffde7 · outline 1px dashed #f4b942` |
| Ô đã có chữ | `color #1769E0 · background #EAF2FD` |
| Ô đang focus | `background #fff9c4 · outline 2px solid #f59e0b` |
| Ô gợi ý | `outline 1px solid #f59e0b` |
| Ô rỗng | in `data-placeholder` màu `#9ca3af`, in nghiêng |
| Ô tick | `15×15 · margin 0 3px · vertical-align -2px · accent-color #2671d8` |
| Bìa | `h1/h2 29pt · h3 18pt · h4 11pt` |
| Khi in | chữ về đen, nền trong suốt, bỏ outline, `@page{size:A4;margin:0}` |

### 4. Tab và các nút

```
┌ Mục lục bệnh án ──────┐┌ Bản 01 / <tên phiếu>              [🔍 Bác sĩ ▾] ┐
│ N biểu mẫu        [⇤] ││                                                 │
│ ┌ 1. Bìa hồ sơ [+Thêm]││              tờ A4 xem trước, cuộn              │
│ │  ┌───────────────┐  ││                                                 │
│ │  │[icon] tên   [ ]│  ││   [Từng phiếu|Toàn bộ] Zoom [−] 100% [+]        │
│ │  │ Bản 01  🖨 ✏ 🗑│  ││   [In biểu mẫu] [Đồng bộ phiếu] [Lưu]           │
│ │  │ Tạo: …         │  ││                                                 │
└───┴────────────────┴──┘└─────────────────────────────────────────────────┘
```

- Tiêu đề phụ **đếm số phiếu đã tạo**, không phải số biểu mẫu (ảnh chủ dự án:
  3 thẻ → "3 biểu mẫu").
- Thẻ phiếu: `rounded-xl border-2`, đang mở thì `border #2671D8 · bg #EAF2FD ·
  ring 2px`; chip icon `36px`; tên `line-clamp 2`, **chừa `padding-right 40px`**;
  hàng meta chừa `84px`; pill `Bản NN` nền `#E5F0FF` chữ `#1769E0`.
  Ô tick nằm **tuyệt đối** ở góc phải trên (8/8, 16×16), ba nút hành động nằm
  **tuyệt đối** giữa cạnh phải — nếu để chúng trong luồng thì cột chữ chỉ còn
  121px và tên bị cắt giữa chữ ("Bệnh án chỉnh nh|a").
- Nhãn thật của ô tick là **"Phiếu … có tem"**, và nó là thứ bật/tắt nút
  **"Đồng bộ phiếu"** (`disabled: !checked.size`).
- **Zoom 60% → 140%, bước 10%**, mặc định 100%.
- **"In biểu mẫu" có hai dạng**: ở `Từng phiếu` là nút thường (in phiếu đang mở);
  ở `Toàn bộ` là **popover "Chọn phiếu in"** — dòng nhắc *"Chọn các phiếu cần in
  trong cùng một lần."*, ô "Tất cả phiếu" (có trạng thái indeterminate), danh
  sách phiếu kèm pill `Bản NN`, chân có nút `In` primary.
- Bản gốc **không** có nút "Xoá phiếu" ở thanh dưới — xoá nằm ở icon thùng rác
  trên thẻ. BlueDental đã bỏ nút đó.
- Khi in, bản gốc đẩy nội dung vào một khối ẩn `.nfc-tpl` rộng `180mm` đặt ở
  `left:-100000px`, và ngắt trang bằng `<hr>` + `[data-batch-print-document]`.

### 5. Sửa dòng trên tờ, và bản in (đo 2026-09-09, chiều)

**Hai ảnh của biểu mẫu.** Tờ "Bệnh án ngoại trú" mục IV-3 là **hình vẽ**, trỏ
`/medical-record-templates/outpatient-dental-diagram.png` và
`…-legend.png`. BlueDental để hai file đó trong `public/` cùng đường dẫn, nên
markup của template không phải sửa gì.

**Số ngoại trú không bám mã bệnh nhân.** Tờ "Phiếu theo dõi điều trị" khai ô
`treatment-tracking.page-N.patient.code` **có** `data-field-source="patient.code"`,
nhưng bản gốc **bỏ nguồn đó khi render** — số ngoại trú là số chạy của phòng
khám. Bỏ nguồn chứ không bỏ ô, nên vẫn còn chỗ viết.

**Nút `+` / `−` khi hover.** Nằm trong tài liệu của tờ, `position: fixed`:

| | `−` Xóa dòng | `+` Thêm dòng |
|---|---|---|
| Màu | `#dc2626` | `#16a34a` |
| Cỡ | 20×20, bo tròn, chữ `700 18px/1 sans-serif`, `box-shadow 0 1px 3px rgba(0,0,0,.25)` | như trái |
| Vị trí | `left = right(dòng) − 10`, `top = top + 4` | `left = right(dòng) + 4`, `top = top + 4` |
| Có ở tờ | 8 (`file-7`), 9 (`file-9`) | 5 (`file-4`), 8, 9 |
| Điều kiện | dòng là con trực tiếp của `tbody` **và** có ít nhất một ô (dòng tiêu đề in sẵn thì không) | dòng thuộc một trong ba bảng-danh-sách |
| Quyền | quản trị phòng khám | quản trị phòng khám |

Ba bảng là danh sách, nhận ra qua tên ô:

- `treatment-cost`: `consultation.treatment-cost.row-N.…`, **hoặc** 8 dòng in
  sẵn còn tên cũ `consultation.text.21…44` (3 ô một dòng, `floor((n−21)/3)+1`)
- `treatment-tracking`: `treatment-tracking.page-N.row-M.…`
- `care`: `care.row-N.…`

**Thêm dòng** = nhân bản dòng dưới con trỏ, đánh số lại quá dòng cao nhất
(`serial`/`service`/`amount` với bảng chi phí, còn lại thay `.row-\d+.`), bỏ
`data-field-source`, xoá nội dung, đánh dấu `data-medical-record-generated-row`.

**Xoá dòng** = bỏ `<tr>` và để lại một ô **ẩn** mang
`custom.deleted-table-row.<hash>`, trong đó `hash` là băm 32-bit của id ô đầu
dòng (`t = t*31 + charCode | 0`, in base 36) — khoá theo ô chứ không theo vị
trí, nên chèn dòng phía trên sau này không làm nó sống lại.

BlueDental: `rowEditing.ts` (nhận dạng, đánh số, thêm, xoá, dựng lại) và
`rowHandles.ts` (hai nút hover). Dựng lại hình dạng đã lưu chạy **trước** bước
điền ô, và ô của dòng do người dùng thêm thì **luôn** được lưu kể cả khi rỗng —
ở đó sự rỗng là thứ nói rằng dòng đó tồn tại.

**Thẻ phiếu đang mở ăn màu của biểu mẫu**, không phải một màu xanh dùng chung:
viền, nền, chip icon (đặc + chữ trắng) và pill `Bản NN` đều theo accent của
biểu mẫu — đo trên ảnh chụp tờ "Bệnh án chỉnh nha" (cam) của bản gốc.

**Bản in.** Bản gốc đẩy nội dung vào một khối ẩn `.nfc-tpl` rộng `180mm` ở
`left:-100000px` rồi in. BlueDental **không** làm được vậy: tờ là iframe, chuyển
chỗ là nó tải lại và mất chữ vừa gõ. Thay vào đó in tại chỗ — `printing.ts` gỡ
khỏi layout mọi nhánh không chứa `.mr-doc` rồi trả lại ở `afterprint`. Chỉ
`visibility:hidden` thì không đủ: hộp vô hình vẫn chiếm giấy (đo được tờ bắt đầu
ở y=946px, in ra một trang trắng trước). Class riêng `mr-printing`, **không**
dùng `pd-printing` — class đó mang hợp đồng ngược lại của ba dialog in cũ
("ẩn mọi con của body trừ `.pd-print-sheet`") và sẽ ẩn luôn cả tờ.

### 6. Responsive của tab Bệnh án (đo 2026-09-09, chiều muộn)

Đo bằng resize + đọc computed style trên bản gốc, **không bấm gì**.

Khung chứa mục lục + khung tờ:

```
grid min-w-0 gap-4 transition-[grid-template-columns] duration-200
lg:h-[calc(100dvh-180px)] lg:min-h-0 lg:overflow-hidden
lg:grid-cols-[320px_minmax(0,1fr)]
```

| | ≥ 1024px (`lg`) | < 1024px |
|---|---|---|
| Cột | `320px` + `minmax(0,1fr)`, gap 16 | **một cột** |
| Chiều cao | `calc(100dvh − 180px)`, `overflow: hidden` — mỗi cột tự cuộn | **bỏ hẳn**: cả hai cao theo nội dung, trang cuộn |
| Mục lục | `sticky top-[132px]`, flex-col, cao hết cột | **thu về đúng thanh tiêu đề** (đo được 70px), danh sách `display: none` |
| Khung tờ | cuộn trong cột | cao tự nhiên (đo được 4072px) |
| Thanh dưới | `lg:absolute` — canh giữa **trên cột tờ** | `fixed inset-x-3 bottom-3` |

Thanh dưới: `flex flex-wrap items-center justify-center gap-2 rounded-xl border
bg-white px-2 py-2 shadow-lg`, bọc trong `pointer-events-none … flex
justify-center`. `flex-wrap` là thứ làm nó **tự xuống hai hàng** khi hẹp — đo
được ở 1100px: hàng 1 `Từng phiếu|Toàn bộ` + `Zoom − 100% +`, hàng 2
`In biểu mẫu | Đồng bộ phiếu | Lưu`.

Thẻ phiếu: tên `line-clamp-2`, hộp chữ 200px kể cả `pr-10`, và **thẻ cao theo
tên** — 93px khi tên một dòng, 113px khi hai dòng. Bản gốc không bao giờ cắt tên.

BlueDental: chốt breakpoint **1024px** cho khớp; mục lục tự thu khi qua
breakpoint (`matchMedia`, vẫn nhường quyền cho lần bấm tay của người dùng); dưới
breakpoint khung tờ giữ **cuộn ngang của riêng nó** (`overflow-x: auto`) để cả
app không trượt ngang; và thanh dưới đổi từ `left: calc(50% + 168px)` sang cấu
trúc bọc của bản gốc, nhờ vậy nó canh giữa đúng cột tờ (đo lại: tâm thanh 961,
tâm cột 961) và không lệch khi mục lục thu lại.

Một chỗ nằm **ngoài** CSS của tab và là thứ thực sự bóp hai vùng lại: vỏ trang
`.pd-page` tự chặn mình ở chiều cao cửa sổ (`height: 520px; overflow: hidden` đo
ở khổ 768×604). `flex: 1` của lưới bên trong bị thuật toán flex co lại theo đó,
nên `height: auto` khai ở lưới không thắng được — đo ra mục lục và khung tờ chỉ
còn **148px / 181px**. Dưới breakpoint phải nhấc chính cái chặn đó
(`.pd-page:has(.pd-medical)`), và đổi `flex` của lưới / khung tờ sang `0 0 auto`
để chúng nhận đúng chiều cao nội dung. Đo lại cùng khổ: khung tờ **2856px**, mục
lục mở **1561px**, trang cuộn. Khoảng chừa cho thanh dưới đặt ở **đáy cả vùng**
(132px), không đặt ở khung tờ — vì khi gập một cột, mục lục có thể là thứ cuộn
tới cuối cùng.

### 7. Ô ngày của từng mẫu, và chỗ cuộn khi hẹp (đo 2026-09-09, tối)

**Ô ngày.** Bảng cấu hình của bản gốc (đọc từ bundle) chỉ khai bốn mẫu, cộng
`file-7` được bật qua một cờ riêng — ra đúng **năm** mẫu:

| Mẫu | Key | Nhãn | Ô in ngày vào |
|---|---|---|---|
| 4. Phiếu Tư Vấn Tổng Quát | `file-8` | Ngày thực hiện | `general-consultation.text.14`, `consultation.text.4` |
| 5. Phiếu tư vấn và xác nhận đồng ý điều trị | `file-4` | **Ngày tư vấn** | `consultation.text.4` |
| 6. Giấy đồng ý thực hiện PT/TT | `file-5` | Ngày thực hiện | *(không có)* |
| 8. Phiếu theo dõi điều trị | `file-7` | Ngày thực hiện | *(không có)* |
| 9. Phiếu chăm sóc | `file-9` | Ngày thực hiện | *(không có)* |

Bốn mẫu 1, 2, 3, 7 không có ô này. Ô nằm cạnh ô chọn **Bác sĩ**, mở sẵn ở
**hôm nay**.

Ngoài việc in vào tờ, ngày còn là **tham số truy vấn** trên bản gốc: nó gọi
`patientDiagnoses` theo `fromDate` để sinh các dòng chẩn đoán
(`generatedFieldPrefix`, `generatedRowAttribute` trong bảng cấu hình), và với
`file-4`/`file-7` gọi thêm `patient-timeline?type=stage&startTime=…`. Phần đó
**chưa dựng** — ghi ở `unknowns.md`.

BlueDental: khai trong `medicalRecordForms` (`dateLabel`, `dateFieldKeys`); chọn
ngày ghi ngay vào ô in trên tờ đang mở (không dựng lại tài liệu, nên không mất
con trỏ) và lưu cùng phiếu.

**Chỗ cuộn khi hẹp.** Cột tờ của bản gốc là
`h-[calc(100dvh-180px)] min-h-[560px] overflow-y-auto pb-20 lg:h-full` — tức
**ở mọi bề rộng** nó có scroller riêng, không phải chỉ để trang cuộn. Đo ở khổ
768×604: cột cao **560px** (sàn `min-h` thắng vì 604−180 = 424), `scrollHeight`
4152 → cuộn nội dung của chính nó; trang cũng cuộn thêm một chút vì cả layout
cao 933px. BlueDental làm đúng vậy; đo lại cùng khổ: cột **560px**,
`overflow-y: auto`, cuộn được, tờ bên trong **2800px**, app không trượt ngang.

### 8. Ba lớp của khung tờ, và số đo thẻ phiếu (đo 2026-09-09, khuya)

Đo bằng đọc DOM + computed style trên bản gốc, **không bấm gì**.

**Khung tờ có ba lớp, không phải một.** Đây là chỗ trước đó tôi dựng gộp:

```
div.relative.min-w-0.lg:h-full                              ← cột: neo thanh dưới, KHÔNG cuộn
  div.h-[calc(100dvh-180px)].min-h-[560px].space-y-4         ← vùng cuộn (client 720 / scroll 4146)
     .overflow-y-auto.pb-20.lg:h-full.lg:min-h-0
    article.rounded-xl.border.bg-white                       ← thẻ trắng
      header.sticky.z-10.rounded-t-xl.border-b               ← dính, cao 65px, nền trắng,
             .bg-white.px-4.py-3                                bóng 0 8px 16px -14px rgba(27,42,65,.45)
             .shadow-[0_8px_16px_-14px_rgba(27,42,65,0.45)]
      div.overflow-auto.rounded-b-xl.bg-[#EEF2F7].p-3.sm:p-4  ← giấy: cao theo tờ (3999),
        div.mx-auto > iframe                                     scrollH == clientH
```

Hai điều rút ra:

1. `Bản NN` + tên phiếu + ô ngày/bác sĩ **đứng yên** khi cuộn tờ — đo được lúc
   `scrollTop = 800`, đầu thẻ vẫn ở đúng mép trên vùng cuộn (viewportTop 175).
2. Thanh dưới **không** nằm trong vùng cuộn. Nếu nằm trong, hộp `absolute` sẽ
   neo vào padding box của scroller và trôi theo giấy — đó là lý do bản gốc
   phải có hai div lồng nhau.

BlueDental dựng đúng ba lớp: `.pd-medical-canvas` › `.pd-medical-canvas-scroll`
› `.pd-medical-canvas-head` (sticky) + `.pd-medical-paper`. Giấy giữ
`overflow: auto` của riêng nó cho ca A4 rộng hơn cửa sổ, và cao bằng tờ
(`flex: 1 0 auto`) nên `scrollHeight == clientHeight` như bản gốc.
`@media print` phải trung hoà **cả** lớp scroller mới, không thì nó chặn ở
678px và in ra đúng một trang.

**Thẻ phiếu — số đo đầy đủ.** Thẻ là `div.relative` viền 2px, nút mở là con thứ
nhất, ô tích và hàng nút là hai con `absolute`:

| | Bản gốc | Ghi chú |
|---|---|---|
| Thẻ | **268 × 93**, viền 2px `#D7E0ED`, bo 12px, `shadow-sm` | 113px khi tên hai dòng |
| Nút mở | `flex-1 items-center gap-2`, `padding: 12px 10px` → 89px | chip icon 36px + hộp chữ 200px |
| Tên | `line-clamp-2 pr-10`, 14px/**20px** | `pr-10` = 40px, chừa cho ô tích |
| Meta | `mt-1 gap-x-2 gap-y-1 pr-[84px]`, 11px/**16,5px**, cao **41px** | **hai** hàng: pill 20,5 + 4 + ngày 16,5 |
| Ô tích | 16px ở `top: 10 / right: 10`, bo 4px, viền `slate-400` | |
| Hàng nút | **82 × 26** (3 nút 26px, gap 2) ở `right: 8`, canh giữa (`top-1/2 -translate-y-1/2`) | in / sửa / xoá, `#53657D` |
| Khe tích → nút | **7,5px** (26 → 33,5) | |

Chiều cao thẻ **là** thứ giữ khe đó mở: 93 = 20 (tên) + 4 + 41 (meta) + 24
(padding) + 4 (viền). Khi mục lục rộng ra một cột, dòng meta gộp lại **một**
hàng và thẻ tụt xuống ~65px — hàng nút canh giữa dạt lên ngang ô tích, đó là
lỗi "checkbox dính nút". Bản gốc không gặp ca này vì dưới breakpoint nó ẩn hẳn
danh sách. BlueDental đặt sàn `min-height: 93px` (chính con số của bản gốc) và
`line-height: 16.5px` cho meta → ra đúng 93 / 113px.

Còn lệch cố ý: ô tích của ta là AntD 6, hộp **20px** thay vì 16px. Giữ cỡ tích
chung của app, đặt **tâm** trùng tâm bản gốc (`top/right: 6px` + 2px viền), khe
còn **5,5px**.

**Mục lục khi hẹp.** Panel bản gốc là
`self-start rounded-xl border border-line bg-white lg:sticky lg:top-[132px] lg:flex lg:h-full lg:min-h-0`
— **không có** chiều cao dưới `lg`, vì dưới breakpoint nó ẩn hẳn danh sách
(panel còn 70px). BlueDental cho mở lại ở khổ hẹp, nên phải tự quyết: chặn
panel vào `calc(100dvh − 180px)` sàn 560px như cột tờ, để `.pd-medical-forms`
cuộn bên trong và thanh tiêu đề đứng yên. Bản thu gọn nhả cả `height` và
`min-height`.

Vùng cuộn thật của app khi hẹp là `main.app-content` (đo 768×604: client 542 /
scroll 1455), **không** phải `documentElement` — vỏ app cao đúng cửa sổ. Đừng
đo chỗ cuộn ở `document.documentElement`.

### 9. Hai lỗi của tờ A4: nút `+` không bấm được, và bản in cụt (2026-09-10)

**`+` biến mất khi đưa chuột tới.** Bản gốc đặt `−` ở `right − 10` (đè lên mép
hàng) và `+` ở `right + 4` (**ngoài** hàng). Cách ẩn cũ của ta nghe `mouseout`
của hàng: đi tới `+` là phải băng qua 4px trống, phần tử bên kia khoảng trống
là trang giấy chứ không phải cái nút, nên `relatedTarget` không khớp và nút bị
ẩn **ngay dưới bàn tay đang với tới nó**. `−` không dính vì nó nằm đè lên mép.

Nay việc ẩn quyết định bằng **con trỏ đang ở đâu**, không phải nó vừa rời phần
tử nào: một `mousemove` ở tài liệu của tờ, giữ nút khi con trỏ còn trong hàng
nới rộng thêm 44px sang phải (đủ khoảng trống + nút 20px) hoặc đang trên chính
nút đó. Kèm `mouseleave` ở `documentElement` cho ca con trỏ rời hẳn tờ —
`mouseleave` là sự kiện của phần tử, `document` không bao giờ nhận.

Đo bằng cách cho con trỏ **đi từng bước** như tay người (`page.mouse.move` 3px
một nhịp) trên cả ba mẫu có nút:

| Mẫu | Nút hiện khi hover | Còn hiện sau khi đi tới | Bấm ra dòng mới |
|---|---|---|---|
| 5. Phiếu tư vấn | `+` | có | 27 → 28 |
| 8. Phiếu theo dõi | `+` và `−` | có | 28 → 29 |
| 9. Phiếu chăm sóc | `+` và `−` | có | 23 → 24 |

Chạy lại y hệt trên bản code cũ: nút hiện khi hover nhưng **mất** khi đi tới,
bấm không thêm dòng (27 → 27). `locator.click()` của Playwright không bắt được
lỗi này vì nó nhảy thẳng con trỏ vào nút.

**Bản in chỉ ra một trang.** Tờ dài hơn cửa sổ nhưng in ra đúng một trang, và
trong bản xem trước còn thấy cả **thanh cuộn** của app. Nguyên nhân: máy in
phân trang theo cái mà **gốc tài liệu** dàn ra, mà từ `.app-shell` → `main.app-content`
→ `.pd-page` → cột tờ → vùng cuộn, mỗi lớp đều là một hộp cao cố định và cắt.
Bước cô lập cũ chỉ *ẩn* các nhánh ngoài tờ, không mở các lớp mà tờ treo vào.

Nay `printing.ts` đánh dấu **cả hai** loại nhánh, và `@media print` mở hết các
lớp trên đường đi (`height: auto; overflow: visible; …`), cộng `html`/`body`.
Đo trên mẫu 5 (tờ 2312px):

| | Số trang in ra | Gốc tài liệu | Tờ bắt đầu ở |
|---|---|---|---|
| Không mở đường đi | **1** | 900px (đúng bằng cửa sổ) | — |
| Có mở | **2** | 2312px (đúng bằng tờ) | y = 0 |

**Đánh dấu bằng attribute, không phải class.** `className` là prop React dựng,
nên một lần render đè giá trị của nó lên dấu ta thêm tay — đo được: mục lục
**in cả vào giấy** ở lần chụp sau khi React render lại. `data-mr-print` thì
không ai dựng, nên không ai đè. Sau khi đổi, cùng phép đo: tờ ở y=0, gốc tài
liệu = đúng chiều cao tờ, không lớp nào còn cắt.

Cùng cách đó cho modal "In bệnh án" ở tab Kế hoạch điều trị — ở đó còn thêm bốn
lớp modal giữa tờ và trang, và chúng cũng được mở bằng chính dấu đường đi.

### 10. "Chọn phiếu in", và vì sao bản in bị rách (đo 2026-09-21)

**Popover "Chọn phiếu in".** Số đo bản gốc, đọc trực tiếp:

| | Bản gốc | Ghi chú |
|---|---|---|
| Thẻ | **320 × 408**, padding **12px**, bo **16px**, viền 1px `#DCE3EE`, bóng `0 6px 16px rgba(27,42,65,.08)` | z-index 1200 |
| Panel | 294 rộng, `space-y-3` (12px) | |
| Tiêu đề | 600 14px/20px `#1B2A41`; phụ đề 12px/16px `#5A6B82`, cách 2px | |
| "Tất cả phiếu" | `gap 10px`, gạch dưới, `padding-bottom 10px`, 14px/**20px**/500 | cao 31 |
| Danh sách | `max-height 224px`, cách nhau 8px, `padding-right 4px` | cao 224 |
| Dòng | **284 × 54**, padding 4px, gap 10px, `align-items: flex-start`, bo 6px, hover `#F4F7FB` | bước dòng **62** |
| Ô tích | 20 × 20, bo 4px | |
| Chân | gạch trên, `padding-top 12px`; nút "In" 40px cao, bo 8px | |

BlueDental đã khớp gần hết phần trong panel, nhưng **thẻ ngoài chỉ có padding
4px**: luật cũ nhắm `.ant-popover-inner-content` / `.ant-popover-inner`, mà AntD
6 dựng `.ant-popover-container` — luật không trúng đâu cả nên rơi về mặc định.
Đó chính là cảm giác "chật" anh thấy. Sửa: nhắm đúng class của AntD 6, thêm
viền + bo 16 + bóng, panel 294. Đo lại: thẻ **320 × 415**, dòng 54, bước 62.

Lệch còn lại và cố ý: viền của ta là token chung `--bd-line` (`#E7EAF6`) so với
`#DCE3EE` của bản gốc — đó là khác biệt bảng màu toàn app, không sửa riêng ở
đây; và ô tích/nút mang màu primary của ta.

**Bản in bị rách.** Ảnh chủ dự án gửi: một dải nội dung chồng lên nhau giữa
trang, cắt ngang hàng "Giấy cam kết chấp thuận phẫu thuật…".

Gốc rễ: ta in **tài liệu của app**, mà tờ thì nằm trong `<iframe>`. Với máy in,
một iframe là **một khối**, bị cắt đúng chỗ trang giấy hết — bất kể bên trong
nó có `break-after:page` hay `tr{break-inside:avoid}`. Toàn bộ hợp đồng in mà
tờ tự mang theo đều vô hiệu.

Bản gốc không in iframe: nó **chép nội dung tờ vào một khối ẩn** trong chính
tài liệu của trang (`left:-100000px`) rồi in khối đó. Và trong stylesheet của
tờ, bản gốc khai:

```css
@page{size:A4;margin:5mm;@bottom-right{content:counter(page);
      font-family:'Times New Roman',Times,serif;font-size:10pt;color:#000}}
```

Hai điều rút ra: **lề 5mm cho mọi trang** (ta đang để `margin:0`, nên chỉ trang
đầu có lề — padding 12mm nằm trên cả khối chứ không trên từng trang — còn các
trang sau chạy sát mép và tràn), và **số trang ở góc dưới phải**.

BlueDental làm theo: `printing.ts` chép `.nfc-tpl` của từng tờ cần in vào một
khối `.mr-print-copy` là con trực tiếp của `<body>`, mang theo trạng thái ô
tích (thuộc tính `checked` không đi theo `cloneNode`), kèm một `<style>` chỉ
gồm các luật phạm vi `.nfc-tpl` cộng `@page`. Nhờ khối nằm ngay dưới `body`,
việc cô lập chỉ còn **một** luật (`body.mr-printing > *:not(.mr-print-copy)`)
thay cho cả bộ đánh dấu đường đi trước đây.

Đo trên tờ Bìa (3 trang) sau khi sửa: in ra **3 trang**, chữ và số ô tích của
bản chép **trùng khít** bản đang mở, và dựng ảnh từng trang PDF để nhìn tận
mắt — trang 2 và trang 3 liền lạc, không hàng nào bị cắt, có số trang góc dưới
phải. Đúng chỗ rách trong ảnh chủ dự án gửi nay nguyên vẹn.

Hai lỗi cùng đường đi, lộ ra khi sửa và sửa luôn:

- Ô tích trong "Chọn phiếu in" **không có tác dụng**: `printSheets` chỉ kiểm
  tra danh sách rỗng rồi in tất cả những gì đang vẽ. Nay chỉ chép đúng các tờ
  được tick.
- "In nhanh" từ thẻ phiếu in **nhầm tờ trước đó**: nó gọi in ngay sau
  `setActiveId`, trước khi React kịp vẽ tờ mới. Nay chờ khung của đúng tờ xuất
  hiện và tải xong (`framesForSheets`) rồi mới in.

### 11. Lược đồ phẫu thuật/thủ thuật — bác sĩ vẽ trên phiếu (yêu cầu chủ dự án, 2026-10-14)

**Tự phát triển, không phải hành vi bản gốc.** Bản gốc in ô "LƯỢC ĐỒ PHẪU THUẬT/ THỦ THUẬT"
của mẫu số 7 trống để vẽ tay. Chủ dự án yêu cầu vẽ ngay trên màn hình; công cụ
theo Snipping Tool của Windows (ảnh mẫu kèm yêu cầu).

- Ô là một blank `data-medical-record-field="procedure-record.diagram"`, `data-field-type="drawing"`.
  Giá trị lưu là **đường dẫn** tới ảnh (`/api/v1/app/patient-medical-records/{id}/drawings/{drawingId}`),
  không phải base64 trong `Content`.
- Ô là bản preview: ảnh lấp đầy ô (`object-fit: contain`); ô cao theo cột "Trình tự" bên cạnh (đo: 334 × 219 px).
  Trên mép trên của ô: "Vẽ lược đồ" (ô trống), hoặc "Sửa bản vẽ" + "Xoá". Nhấp đúp vào ảnh cũng mở được. Nút không in ra.
- Dialog "Vẽ lược đồ phẫu thuật/thủ thuật" (vòng 2, theo phản hồi chủ dự án cùng ngày):
  - Công cụ: **Chọn**, Bút, Bút dạ quang, Tẩy, Hình (đường thẳng, mũi tên, chữ nhật, elip), **Chữ**.
    Mũi tên cạnh công cụ có cỡ nét chỉ mở cỡ nét (và loại hình).
  - **Bảng màu chung kiểu Paint** cho mọi công cụ: ô màu đang dùng, 20 màu của Paint, 10 ô màu tuỳ chỉnh
    (bảng chọn màu hệ thống, giữ trong phiên). Vòng 3: bỏ Màu 2 cùng "Tô nền", nới rộng ô màu.
  - **Chữ kiểu Paint**: bấm lên trang → ô nhập tại chỗ + thanh định dạng nổi (phông, cỡ chữ pt, đậm, nghiêng,
    gạch chân, gạch ngang, căn trái/giữa/phải). Enter xuống dòng; bấm ra ngoài / Ctrl+Enter / đổi
    công cụ / Áp dụng thì chốt; Esc huỷ, không đóng dialog. Cỡ 1pt = 4 px trang (trang gấp 3 ô in).
  - **Chọn**: trỏ lên nét/hình/chữ → con trỏ di chuyển; bấm → khung nét đứt + thanh (độ dày nét, Xoá;
    chữ thì "Sửa chữ"). Kéo để di chuyển, Delete xoá, bấm màu để đổi màu, nhấp đúp vào chữ để sửa, Esc bỏ chọn.
  - **Tẩy theo nét** (như Snipping Tool): chạm vào nét nào xoá cả nét đó.
  - Hoàn tác / Làm lại theo phiên bản của cả bản vẽ (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z), "Xoá tất cả".
  - **Mở lại vẫn sửa được từng nét**: danh sách nét/hình/chữ được nhúng vào chính file PNG (chunk `tEXt`
    `bluedental-sketch`); BE vẫn chỉ thấy một PNG. Bản vẽ lưu trước vòng 2 (không có chunk) mở ra như ảnh nền.
  - Vẽ mượt: không qua React khi đang vẽ, vẽ ngay trong sự kiện chuột (như tab Hình ảnh), nét lên trang
    ngay khi nhả chuột. Vòng 3: bút/dạ quang vẽ trên lớp "mực" riêng dùng canvas `desynchronized`
    (bỏ chờ khung hình), chỉ vẽ nối thêm đoạn mới, không xoá-vẽ lại; dạ quang vẽ đặc, lớp hiện mờ 40%.
    Nét lưu là polyline qua mọi điểm mẫu, trùng với nét đang vẽ. Không dùng điểm dự đoán (làm giật đầu bút).
    Lưu ý: ảnh chụp headless của Playwright có thể hiện khung cũ của lớp mực — đọc điểm ảnh thay vì chụp.
- "Áp dụng" chỉ đưa ảnh lên phiếu (PNG trong bộ nhớ). Ảnh được tải lên khi bấm **Lưu** phiếu
  (`POST …/{id}/drawings`, multipart), rồi phiếu lưu đường dẫn. Xoá cũng chỉ có hiệu lực khi Lưu.
- BE: chỉ nhận PNG (kiểm theo chữ ký file, ≤ 5 MB từ R-1395 — trước đó 2 MB, lỗi `BlueDental:Patient:0024`); ảnh nằm trong MinIO dưới
  `patient-medical-records/{id}/drawings/`. Upload cần `patientMedicalRecord.update`, đọc cần `.read`,
  phiếu ngoài chi nhánh → 404. Ảnh không bao giờ sửa tại chỗ (sửa = ảnh mới, cache `immutable`);
  khi phiếu lưu xong mà không còn trỏ tới ảnh cũ, ảnh cũ bị xoá khỏi kho.
- In: bản sao để in chờ ảnh tải xong (`copiedPicturesReady`) mới gọi `window.print()`.

#### 11a. Tải ảnh lên + mẫu lược đồ dùng chung (BA 2026-12-22, R-1395 / F-102)

**Tự phát triển, không phải hành vi bản gốc.** Cột trái của dialog (cột vẽ rộng, danh sách hẹp, chỉ danh sách cuộn; dialog vừa mọi màn hình):

- **"Tải ảnh lên"**: ảnh từ máy (JPG, PNG, WEBP, GIF, BMP — đọc được là nhận) đặt lên trang như **ảnh kiểu Paint**:
  vừa khung (tối đa 80% trang, không phóng to), ở giữa, đang chọn sẵn: khung nét đứt, 8 tay nắm đổi cỡ,
  nút xoay phía trên, kéo để di chuyển; thanh dưới ảnh: "Lật ngang", "Lật dọc", Xoá. Ảnh là một đối tượng
  của bản vẽ (Hoàn tác/Làm lại, mở lại vẫn chọn được). File không đọc được → toast, trang không đổi.
- **"Mẫu đã lưu"**: danh sách ảnh PNG phẳng, **chung toàn hệ thống** (không theo chi nhánh), mới nhất trên cùng.
  Bấm một mẫu: trang trống → lấy ngay; trang đã vẽ → hỏi "Thay bản vẽ hiện tại?" (Thay thế / Huỷ), Hoàn tác lấy lại.
- **Chỉ người có `patientMedicalRecord.manage`** ("Quản lý mẫu lược đồ", mặc định chỉ admin) được
  "Lưu làm mẫu", đổi tên, xoá, cập nhật; người khác chỉ thấy danh sách để dùng (server từ chối, nút không hiện).
- **Đang sửa mẫu**: sau khi lấy hoặc lưu một mẫu, trang gắn với mẫu đó — thẻ "Đang sửa mẫu" (tên, "Chưa có thay đổi" /
  "Có thay đổi chưa lưu", nút "Cập nhật mẫu" chỉ bật khi có thay đổi, × "Thôi sửa mẫu này"); mẫu trong danh sách được
  tô viền, có chấm cam khi trang đã khác mẫu. Hoàn tác về đúng lúc gắn → hết "thay đổi". "Lưu làm mẫu" đổi thành
  "Lưu thành mẫu mới". Lưu xong **không xoá trang** — vẫn gắn với mẫu vừa lưu; × để bỏ gắn mà giữ nguyên trang.
  Mẫu bị xoá (ở đây hay chỗ khác) → tự bỏ gắn. Đóng dialog khi còn thay đổi chưa cập nhật vào mẫu: không hỏi
  (thay đổi vẫn đi vào phiếu khi Áp dụng).
- Tên mẫu: bắt buộc, cắt khoảng trắng, ≤ 128 ký tự (`BlueDental:Patient:0043`), không trùng không phân biệt hoa thường
  (`BlueDental:Patient:0044`). Ảnh: PNG ≤ 5 MB (`BlueDental:Patient:0024`).
- Phiếu đã vẽ từ mẫu giữ bản sao riêng: xoá/cập nhật mẫu không đổi phiếu cũ.
- API `/api/v1/app/medical-record-drawing-templates`: `GET` (read), `POST` multipart name+file, `PUT {id}/image`
  multipart file ("Cập nhật mẫu"), `PUT {id}/name`, `DELETE {id}` (xoá mềm, ảnh xoá sau commit), `GET {id}/image`
  (cache immutable; `imageUrl` mang `?v={PictureVersion}`, tăng mỗi lần cập nhật ảnh nên trình duyệt tải ảnh mới).
  Ảnh trong MinIO `medical-record-drawing-templates/{id}.png`. Bảng `bd_medical_record_drawing_templates`.
- **Tab Trái / Phải + kéo thả sắp xếp (BA 2026-12-29, R-1398)**: trên danh sách có 2 tab **Trái** và **Phải**; mẫu có từ trước nằm ở Trái; dialog luôn mở ở Trái. "Lưu làm mẫu" / "Lưu thành mẫu mới" lưu vào tab đang mở (hộp tên có Radio "Tab" chọn sẵn tab đó), mẫu mới lên **đầu** tab, xem chuyển sang tab đã lưu. Bút chì mở "Sửa mẫu lược đồ" (tên + tab): chuyển tab → mẫu lên đầu tab kia, toast `Đã chuyển mẫu "…" sang tab …`, xem giữ tab hiện tại; đổi tên không đổi chỗ. Người có `patientMedicalRecord.manage` thấy tay nắm "Kéo thả để sắp xếp" (chuột hoặc Space + ↑↓); thứ tự lưu server, **chung toàn hệ thống**. API: `GET` trả `side` (1 Trái, 2 Phải) + `ordering` (1..n trong tab), `POST` thêm field `side`, `PUT {id}/name` thêm `side` tuỳ chọn (sai → `BlueDental:Patient:0049`), `PUT reorder {id, ordering}` (204, vị trí kẹp 1..n).

#### 11b. Mẫu trình tự phẫu thuật/ thủ thuật (BA 2026-12-28, R-1397 / F-103)

**Tự phát triển, không phải hành vi bản gốc.** Mẫu 7 "Phiếu phẫu thuật/ thủ thuật", ô **TRÌNH TỰ PHẪU THUẬT/ THỦ THUẬT**:

- Nút biểu tượng danh sách (list-ordered) ở góc phải trên của ô, đặt như nút bút của Lược đồ; tooltip "Trình tự đã lưu".
  Hai dòng đầu chừa chỗ bên phải cho nút. Nút **không in** (ẩn trong `@media print` và bị gỡ khỏi bản sao in, để
  việc đo trang in không lệch). Chỉ hiện khi phiếu đang sửa được; mẫu khác không có.
- Bấm nút mở popup "Trình tự đã lưu": **"Tự điền"** đầu tiên (xoá trắng mọi dòng ngay, không hỏi — Ctrl+Z lấy lại),
  sau đó các trình tự đã lưu (mới nhất trên cùng, tên dài cắt "…"). Chọn một trình tự → điền từng dòng vào ô
  (thiếu dòng thì thêm dòng như khi gõ, thừa dòng thêm thì bỏ). Popup đóng khi bấm ra ngoài, Esc, cuộn, đổi cỡ.
- Điền / xoá trắng chỉ sửa phiếu; phải bấm **Lưu** của phiếu mới lưu vào bệnh án. Mỗi lần chọn là một bước Hoàn tác.
- Người có `patientMedicalRecord.manage` (mặc định chỉ admin) thấy chân popup:
  - chưa chọn mẫu (hoặc vừa chọn "Tự điền"): **Lưu** → hộp "Tên trình tự phẫu thuật/ thủ thuật" (Huỷ / Lưu) → lưu các
    dòng đang ghi thành mẫu mới;
  - vừa chọn một mẫu: **Xoá** (hỏi "Xoá trình tự …?", nội dung trên phiếu giữ nguyên) và **Cập nhật** (mở lại hộp tên
    điền sẵn tên cũ → lưu tên mới + các dòng hiện tại).
  Người khác chỉ chọn mẫu, popup đóng sau khi chọn; server từ chối ghi (403).
- Ô trống mà bấm Lưu → báo "Chưa có nội dung …", không gọi API.
- Lưu theo dòng: mỗi dòng bỏ xuống dòng (CR/LF → khoảng trắng), cắt khoảng trắng cuối; dòng trống ở giữa giữ, dòng
  trống cuối bỏ. Tên bắt buộc, cắt khoảng trắng, ≤ 128 (`BlueDental:Patient:0045`), không trùng không phân biệt hoa
  thường (`0046`); phải có ít nhất một dòng có chữ (`0047`); ≤ 200 dòng, mỗi dòng ≤ 2000 ký tự (`0048`).
- Dùng chung toàn hệ thống (không theo chi nhánh). Xoá mềm; tên đã xoá dùng lại được.
- API `/api/v1/app/medical-record-procedure-step-templates`: `GET` (read), `POST {name, lines}`, `PUT {id} {name, lines}`,
  `DELETE {id}` (manage). Bảng `bd_medical_record_procedure_step_templates` (`lines text[]`).

## Chẩn đoán & Tư vấn — bác sĩ chẩn đoán mặc định (yêu cầu BA, 2026-10-03)

Đây **không** phải hành vi quan sát từ bản gốc. Xem R-665 trong `docs/testing/03-regression-log.md`.

- Form "Tạo chẩn đoán" mở mới: "Bác sĩ chẩn đoán 1" = bác sĩ của lịch hẹn hôm nay, tức bác sĩ trên thẻ Tiếp nhận (`useAppointmentDoctor`). Người dùng đổi được.
- Không có lịch hẹn hôm nay thì ô để trống.
- "Thêm chẩn đoán" giữ nguyên bác sĩ 1 và bác sĩ 2, chỉ làm mới chẩn đoán, ghi chú và răng.
- Mở phiếu cũ để sửa thì giữ bác sĩ đã lưu trên phiếu.

## Bệnh án — Enter trong một ô (staging 2026-10-16, mẫu 5)

Quan sát trên `staging.nfcdental.com`, tài khoản owner đưa, phiếu mẫu 5 có sẵn. Cách làm:
- Chỉ thao tác trên DOM; không bấm Lưu, không bấm Thêm.
- Sau khi đăng nhập, mọi request không phải GET đều bị chặn, trừ `/api/auth/*`. Không có request ghi nào do thao tác gây ra; chỉ có `POST /api/v1/earnings/completed-by-treatment-services` lúc tải trang (là request đọc, cũng bị chặn).
- Mỗi ca tải lại trang. Ảnh chụp nằm trong `reference-private/2026-10-16-m5-enter/`.

Quy tắc đo được:

- Xét **khối ngay dưới** khối đang chứa ô (`nextElementSibling` của `<p>`):
  - Khối đó có ô nhập → con trỏ nhảy vào ô đầu tiên của nó, không thêm gì.
    - Ví dụ: Chẩn đoán dòng 1 → dòng 2; Trong điều trị → Sau điều trị.
    - "Họ tên" → "Địa chỉ", không sang "Ngày sinh" cùng dòng.
    - "Khác" → ô của "1. Bác sĩ điều trị:", bỏ qua nhãn.
  - Không có (tiêu đề mục, hết ô) → chèn ngay dưới một `<p data-medical-record-generated-row="true">` chứa đúng một ô `custom.text.<uuid>`. Ô mới chép `data-field-width` / `data-field-full-width` của ô gốc, không có nhãn. Con trỏ vào ô mới.
    - Ví dụ: Chẩn đoán dòng 2, Bác sĩ tư vấn, Sau điều trị.
- Trong ô bảng (bảng chi phí), dòng mới nằm **trong chính ô đó**; bảng không thêm hàng. Thêm hàng là việc của nút `+`.
- Enter lần nữa trong ô vừa thêm → lại thêm một dòng nữa.

BlueDental (`lineEditing.ts`) làm theo quy tắc trên. Khác ở chỗ đặt tên ô: `custom.line.<id ô gốc>.<n>`, để dựng lại đúng chỗ sau khi tải lại. Phiếu chỉ lưu giá trị các ô, không lưu HTML.

UNKNOWN_REFERENCE_BEHAVIOR (xem unknowns.md):
- Shift+Enter.
- Enter ngay trên một bảng.
- Enter trong ô "Vị trí" của bảng răng sứ: lần thử không đặt được con trỏ vào ô.
- Xoá dòng đã thêm (Backspace trên dòng trống).

## Bệnh án — mẫu 5: Răng sứ / Implant và "Loại" từ Danh mục (2026-10-16)

Owner yêu cầu (ảnh chú thích trên tờ phiếu), không có trên bản gốc.

- **III. Phương pháp điều trị:** lưới thành 5 cột, thêm "Niềng răng" (`consultation.checkbox.22`) cạnh "Nhổ răng".
- **"Chi tiết răng sứ" / "Chi tiết Implant"** (tiêu đề + bảng):
  - Gắn `data-show-when="consultation.checkbox.6"` / `…7`. Ẩn tới khi tick "Răng sứ" / "Implant" (`sheetSections.ts`, chạy cả lúc dựng phiếu lẫn khi tick).
  - Số thứ tự là `data-item-number="consultation-items"`, đánh lại theo các mục đang hiện. "1. Bác sĩ điều trị" luôn là 1; chỉ Implant thì "2. Chi tiết Implant"; cả hai thì 2 / 3.
- **Bảng chi tiết:** nhãn cột trái căn trái.
- **"Loại"** (`consultation.crown.types` / `consultation.implant.types`, `data-field-type="materials"`, `materials/materialField.ts`):
  - Liệt kê các loại đang hoạt động của Danh mục → Vật liệu nha khoa theo phân loại (nhóm Răng sứ / Răng Implant). Danh sách đi qua dữ liệu tự điền `materials.1` / `materials.2`.
  - Ô lưu các loại đã tick dạng JSON `[{ id, name }]`. Loại đã bị xoá khỏi Danh mục mà phiếu từng tick vẫn hiện, đã tick, theo tên.
  - Tick / bỏ tick điền lại Hãng / Xuất xứ / Bảo hành:
    - Một loại: in giá trị của loại đó.
    - Nhiều loại: `giá trị (tên loại)` nối bằng `; `, ví dụ `Lava (Lava); Cercon (Cercon HT)`.
    - Loại không có giá trị thì bỏ qua.
  - ⊕ (tooltip "Thêm loại") mở `MaterialTypeDialog` (Loại, Hãng, Xuất xứ, Bảo hành). Lưu sẽ ghi vào Danh mục, vào nhóm của phân loại, loại mới được tick ngay trên phiếu.
  - Double click lên một loại: mở cùng dialog để sửa, ghi vào Danh mục, rồi điền lại chi tiết.
  - Phiếu vẫn chỉ được lưu bằng "Lưu" của phiếu. Khi in, ⊕ bị ẩn.
- **Phiếu cũ:** các ô cố định Zirconia / Cercon HT / Lava / E.max (`consultation.checkbox.10–13`), "Khác: …" (`checkbox.14` + `text.11`) và loại implant gõ tay (`text.17`) được đọc thành lựa chọn theo tên khi phiếu chưa có giá trị ô "Loại" mới. Tên nào khớp loại trong Danh mục (không phân biệt hoa thường) thì tick loại đó; không khớp thì hiện thành một lựa chọn đã tick.

## Bệnh án — Bộ hồ sơ bệnh án (thiết kế của phòng khám, 2026-10-17)

Thiết kế riêng của phòng khám (`save/P1710.drawio`), **không phải hành vi của bản
gốc**, nên không có mục UNKNOWN_REFERENCE_BEHAVIOR. Regression log: R-982.

- Phiếu bệnh án nằm trong **bộ hồ sơ**. Mỗi bộ gắn với một hoặc nhiều phiếu điều trị (DT).
  Mã bộ: `HS{Mã KH}-{DDMMYYYY}-xx`, xx đếm số bộ của bệnh nhân trong ngày (theo giờ phòng khám).
- Chưa có bộ nào: màn hình trống chỉ có một khung nền trắng rộng hết pane, liệt kê phiếu điều trị
  chưa thuộc bộ nào (Phiếu · Chẩn đoán · Điều trị · Bác sĩ). Tick rồi "Tạo hồ sơ" mở popup tạo bộ.
  Phần giới thiệu và 9 mục phía trên đã bỏ; checkbox viền đậm như bảng toàn app (R-1077).
- Popup tạo / sửa bộ có hai phần:
  - 1. Phiếu điều trị: Phiếu · Chẩn đoán · Điều trị · Trạng thái phiếu · Trạng thái hồ sơ.
  - 2. Mục hiển thị: 10 mục (9 của bản gốc + mẫu 10 của phòng khám), bỏ tick chỉ ẩn khỏi mục lục.
- Quy tắc chọn phiếu điều trị:
  - Phiếu "chưa điều trị" (nhãn Đã tạo) được thêm, bỏ ra, hoặc chuyển từ bộ khác sang.
  - Phiếu đã bắt đầu điều trị mà đã thuộc một bộ thì bị khoá, không bỏ ra, không chuyển bộ.
  - Phiếu điều trị đã hủy không vào bộ nào.
  - Mỗi phiếu điều trị chỉ ở một bộ còn hiệu lực; DB có unique index lọc theo `Released = false`.
- Bộ lưu lại bác sĩ của từng phiếu điều trị lúc gắn vào.
- Đầu mục lục là dropdown chọn bộ:
  - Ô chọn: mã bộ, dòng dưới là "{Mã phiếu chẩn đoán} - {Mã phiếu điều trị}" của phiếu điều trị mới nhất trong bộ.
  - Danh sách: mỗi bộ chỉ hiện tên chẩn đoán của phiếu mới nhất. Bộ mới nhất trên cùng, bộ đã hủy xuống cuối.
- Hủy bộ hồ sơ: bộ được giữ lại, gắn nhãn Đã hủy, chỉ xem, không sửa được.
  Các phiếu điều trị trong bộ trở lại "Chưa thêm vào bệnh án".
- Hủy phiếu (nút thùng rác trên thẻ "Bản NN"):
  - Bắt buộc nhập lý do. Ghi lại người hủy và thời điểm.
  - Phiếu được giữ, giữ số Bản NN (gạch ngang), gắn nhãn Đã hủy, chỉ xem và in.
  - API `DELETE` của phiếu đã bỏ, thay bằng `POST …/{id}/cancel`.
- Bỏ ô tick đóng dấu trên thẻ phiếu. Ẩn ô chọn Bác sĩ phía trên tờ phiếu.
- Phiếu có trước khi có bộ: migration `MedicalRecordSets` gom phiếu của mỗi bệnh nhân vào một bộ
  (chưa gắn phiếu điều trị), đặt mã theo ngày của phiếu đầu tiên.

## Bệnh án — Mẫu 10: Hợp đồng thỏa thuận niềng răng (biểu mẫu của phòng khám, 2026-10-29)

Biểu mẫu riêng của phòng khám, dựng từ file Word của phòng khám
("Hợp Đồng thỏa thuận niềng răng.docx"). **Bản gốc không có mẫu này**, nên không có
mục UNKNOWN_REFERENCE_BEHAVIOR.

- Enum `MedicalRecordForm.OrthodonticContract = 10`, template
  `medical-record/templates/orthodonticContract.ts`, id ô `orthodontic-contract.*`.
- Mục lục: dòng "10. Hợp đồng thỏa thuận niềng răng", màu nối tiếp chu kỳ 7 màu (trùng dòng 3).
- Bộ hồ sơ tạo trước ngày có mẫu 10 vẫn hiện mẫu 10: `HiddenFormMask` lưu mục bị ẩn, mẫu mới
  không có bit nên mặc định hiện. Không cần migration. Câu gợi ý "Bộ hồ sơ luôn gồm đủ {0} mục"
  trong popup lấy số mục thật. Host chạy bản build cũ (enum 9 mục) bỏ qua mục 10 khi lưu mà vẫn
  trả 200 — phải khởi động lại host sau khi cập nhật (R-1079).
- Gồm hai phần, 5 trang:
  - Hợp đồng (2 trang): ngắt trước "3. Cam kết về kết quả điều trị". Chỗ ngắt của file Word trước
    "- Sau khi được tháo mắc cài" chỉ để sửa phân trang trong Word; ở cỡ chữ mới giữ nó thì trang 1
    tràn khổ, nên bỏ.
  - Bản thỏa thuận & đồng ý (3 trang): đúng các chỗ ngắt trang của file Word (trước mục 17 và
    trước mục 5 của "Sự đồng ý và thỏa thuận").
- Trình bày đồng bộ với các mẫu khác, theo mẫu 6 (giấy đồng ý, cũng là văn xuôi có ô trống)
  (chủ dự án, 2026-10-29): Times New Roman 15px, giãn dòng 1.5 cho mọi đoạn và tiêu đề, lề 15mm
  (nhóm `margin-15mm` cùng mẫu 2/6/7), quốc hiệu 14pt, hai tiêu đề `h1` 18pt căn giữa, tiêu đề mục
  in đậm cùng cỡ thân chữ, khoảng cách đoạn dùng chung. Bản thỏa thuận vẫn canh đều, các mục đánh
  số thụt đầu dòng như file Word. Đường chấm sau nhãn chạy tới lề phải (độ rộng đo bằng Chromium,
  chừa 2px).
- Điền sẵn (sửa được trên phiếu), mỗi ô theo tiền lệ của một mẫu khác:
  - Bên B: Họ và tên (in hoa), Mã hồ sơ, Số điện thoại, Địa chỉ, Số CCCD — như các mẫu khác.
  - **Bộ có mẫu 3 (BA, 2026-11-01, R-1097)**: mẫu 10 tự điền theo tờ mẫu 3 mới nhất chưa hủy của
    bộ (`contractFromOrthodontic.ts`), một chiều — chữ gõ trên mẫu 10 thắng, không ghi ngược về mẫu 3:
    - Nhổ răng ← ô 95.
    - ~~"1. Chẩn đoán" ← VIII; "- Kế hoạch điều trị" ← IX~~ — **bỏ từ R-1324** (xem dưới).
    - "Thời gian điều trị dự kiến" ← ô 99, in "24 tháng" (mẫu 3 in chữ "tháng" sau ô).
    - Dòng mới "- Loại mắc cài" ngay sau Thời gian điều trị dự kiến, trình bày như mẫu 3 (hai
      dòng: Kim loại, Kim loại tự động / KLTĐ Cánh cam, Invisalign, mỗi loại một ô giá "… triệu"),
      id `orthodontic-contract.checkbox.1..4` + `text.34..37` ← mẫu 3 checkbox 61..64 + ô 100..103.
    - Không lấy: Cắm minivis, Vị trí mắc cài răng cửa HT, Khâu răng, Bác sĩ. Khí cụ và II. Chi phí
      giữ như cũ.
  - **"1. Chẩn đoán", "- Kế hoạch điều trị" và II. Chi phí (Chi phí ban đầu / Giảm giá / Chi phí
    sau giảm giá) KHÔNG tự điền nữa (BA, 2026-11-26, R-1324)** — để trống cho nhân viên gõ tay, dù
    bộ có hay chưa có mẫu 3. Lý do: hợp đồng chỉ nói về dịch vụ niềng, còn chẩn đoán / phiếu điều trị
    của bệnh nhân gồm cả dịch vụ khác (nhổ răng khôn, viêm quanh cuống…), hệ thống không biết dịch
    vụ nào là niềng. Trước R-1324: Chẩn đoán = mọi chẩn đoán (`DIAGNOSIS_FIELDS`) hoặc VIII mẫu 3;
    Kế hoạch = mọi dịch vụ mọi phiếu (R-1094) hoặc IX mẫu 3; Chi phí = cộng `grossAmount` /
    `discountAmount` / `totalAmount` của mọi phiếu (server vẫn gửi ba số này trong sheet facts,
    FE không dùng nữa). Tờ đã lưu chỉ giữ chữ người dùng tự gõ (bản lưu chỉ chứa giá trị khác bản tự
    điền), nên tờ cũ chưa gõ tay ba mục này sẽ hiện trống.
  - III. Đồng ý điều trị: Họ tên khách hàng (như hồ sơ, không in hoa), Ngày/tháng/năm sinh; "Họ
    tên cha mẹ/người giám hộ" = người giám hộ chính, **chỉ khi khách hàng dưới 18 tuổi** (đúng như
    nhãn). Người lớn hoặc không rõ ngày sinh thì để trống.
- Để trống cho viết tay: ngày ký, Cấp ngày / Nơi cấp CCCD (hồ sơ bệnh nhân không lưu hai trường
  này — chỉ người giám hộ có), Chẩn đoán, Kế hoạch điều trị, II. Chi phí (R-1324), Nhổ răng, Phục hồi – Phục hình, Khí cụ, thời gian điều trị / duy
  trì (Nhổ răng, thời gian điều trị và Loại mắc cài lấy từ mẫu 3 khi bộ có mẫu 3, R-1097), Cam kết, chữ ký, Địa chỉ / Số điện thoại cuối trang (file Word không nói là của khách hàng
  hay người giám hộ).
- Bảng phí là chữ in của file Word, không phải ô nhập.
- **Bên A (phòng khám, 2026-11-03, R-1139)**: năm dòng Bên A, Địa chỉ, Điện thoại, MST, Đại diện là
  ô nhập (`orthodontic-contract.party-a.name/address/phone/tax-code/representative`, nguồn
  `contract.partyA.*`), điền sẵn theo `CONTRACT_PARTY_A` + `contractPartyAValues` (`fieldValues.ts`):
  - Bên A, MST, Đại diện: chữ cứng của phòng khám ("Công ty Cổ phần dịch vụ Nha Khoa Đức Hạnh",
    "0318531468", "Bác sĩ Bùi Văn Tới – Bác sĩ phụ trách"). MST **không** lấy TaxCode của chi nhánh.
  - Địa chỉ, Điện thoại: ô "Địa chỉ" và "Số điện thoại" trong cài đặt chi nhánh — chỉ ô Địa chỉ,
    không ghép phường/tỉnh. Chi nhánh để trống thì dùng chữ cứng của file Word.
  - Dòng không sửa thì không lưu (chỉ lưu giá trị khác bản tự điền) nên vẫn theo cài đặt chi nhánh;
    dòng đã sửa giữ riêng cho tờ đó.
  - Câu "…tại Công ty Cổ phần dịch vụ Nha Khoa Đức Hạnh, chúng tôi gồm" và tên ký "BÙI VĂN TỚI"
    vẫn là chữ in. Mẫu 10 giờ có 53 ô (trước 48), vẫn 5 trang.
- Giữ nguyên văn file Word: phần bản thỏa thuận đánh số "I." rồi "Sự đồng ý và thỏa thuận…" (không
  có "II.") rồi "III. Đồng ý điều trị".

## Bệnh án — Mẫu 11 và mẫu 12: hai bảng kiểm phẫu thuật (biểu mẫu của phòng khám, 2026-11-16)

Hai tờ giấy phòng khám gửi qua chat ("thêm 2 hs này vào nữa nha", "11, 12 để theo tên của phiếu
luôn đi"). **Bản gốc không có hai mẫu này**, nên không có mục UNKNOWN_REFERENCE_BEHAVIOR.

- Enum `MedicalRecordForm.SurgicalSafetyChecklist = 11`, `SurgicalCountSheet = 12`; template
  `medical-record/templates/surgicalSafetyChecklist.ts` (id ô `surgical-safety.*`) và
  `surgicalCountSheet.ts` (id ô `surgical-count.*`); khung chung (quốc hiệu, ô MS, ô tick, chữ ký)
  trong `templates/sheetMarkup.ts`.
- Mục lục: "11. Bảng kiểm an toàn phẫu thuật", "12. Bảng kiểm đếm gạc, dụng cụ sắc nhọn, dụng cụ".
  Bộ hồ sơ cũ tự hiện hai mục mới (`HiddenFormMask` chỉ lưu mục bị ẩn) — không cần migration.
- Điền sẵn trên cả hai tờ (sửa được): Họ và tên (in hoa), Tuổi (tính theo ngày sinh), Nam/Nữ,
  Mã người bệnh. **MS cố định**: PT-04 (mẫu 11), PT-06 (mẫu 12), chữ thường như MS của mẫu 2/6/7.
  **Số vào viện để trống** (chủ dự án chốt 2026-11-16) — chỉ mẫu 12 có ô này; mẫu 11 bỏ từ R-1241
  vì tờ giấy PT-04 không có.
- **Mẫu 11 — Bảng kiểm an toàn phẫu thuật (MS PT-04)**:
  - Tờ duy nhất in **A4 ngang** (khung trên màn 1122.5 × 793.7px = 297 × 210mm), lề **5mm trên/dưới,
    10mm hai bên** (phòng khám: lề trên/dưới ít nhất có thể), chữ **13px**, 1 trang (R-1241; 12px
    phòng khám chê nhỏ, 14px lại "lớn hơn 1 tí"). Trong bảng giai đoạn dòng 1.36, ô và đường kẻ
    sát (lề trong `3px 10px 4px`); khoảng trống dồn lên trên — đầu tờ cách 22px, dòng Họ tên /
    Chẩn đoán cách 12px, ô tiêu đề giai đoạn cách 20px trên / 14px dưới. Nội dung 717/756px. Trang in riêng
    `@page surgical-safety{size:A4 landscape;margin:10mm}`; trên màn hình khung tờ rộng 1163px.
  - **Bố cục theo tờ giấy PT-04 (R-1241, phòng khám 2026-11-16 "chưa giống lắm")**:
    - Đầu tờ một hàng: tên phòng khám chữ thường nhỏ 12px bên trái ("**Sở Y tế Thành Phố Hồ Chí
      Minh**" in đậm như tờ giấy / "Phòng khám Chuyên khoa Răng Hàm Mặt – / thuộc Công ty Cổ phần Dịch vụ Nha Khoa Đức
      Hạnh"), tiêu đề 22px ở giữa, **chỉ "MS: PT-04"** ở góc phải — tờ giấy không có Số vào viện /
      Mã người bệnh ở góc; Mã NB nằm trên dòng Họ và tên. Dưới tiêu đề cách 14px rồi mới tới dòng
      Họ và tên; tiêu đề giai đoạn cách dòng Chẩn đoán 10px.
    - Ba ô tiêu đề giai đoạn **riêng**, viền bo góc, nối bằng **mũi tên khối rỗng viền đen** như tờ
      giấy (SVG `.ss-arrow` 46×22, không dùng ký tự ⟹) (bảng `surgical-safety`, 5 ô cùng hàng:
      27% · 9.5% · 27% · 9.5% · 27% — ô hẹp hơn cột bên dưới để mũi tên có khoảng hở hai bên).
    - Dưới đó **một bảng kẻ liền** 3 cột × **4 hàng có ô gộp dòng** (`surgical-safety-stages`),
      như tờ giấy — đường kẻ thẳng hàng giữa các cột là cùng một cạnh hàng: đường trên "Vùng mổ"
      (cột 1) = đường trên "Dự kiến" (cột 2); đường trên "Thuốc…" (cột 1) = đường trên "Đối với
      PTV…" (cột 3). Cột 1: giấy tờ người bệnh · Vùng mổ · **Thuốc + Máy đo chung một ô** (không kẻ
      giữa) · nguy cơ người bệnh. Cột 2: tới Kháng sinh · gộp hàng 2–4 từ Dự kiến; hai đường kẻ
      riêng của cột 2 (trên Kháng sinh, trên Chẩn đoán hình ảnh) là `p.ss-rule`. Cột 3: gộp hàng
      1–2 liền mạch tới "□ Có □ Không áp dụng" của Dán nhãn · gộp hàng 3–4 "Đối với PTV…" + ghi
      chú. Mỗi cột mở đầu bằng dòng vai trò in nghiêng trong ngoặc. Cột rộng 35% · 33% · 32%. Câu trả lời "□ Có  □ Không áp dụng" xuống dòng riêng dưới
      câu hỏi, lựa chọn thứ hai thẳng một mốc trong cột (`.ss-opt`). **Chữ và chỗ xuống dòng theo
      đúng tờ giấy** (`<br>`): "…người bệnh và / hoạt động bình thường:", "…(7ml/kg ở / trẻ em):",
      "…trung tâm / và dịch truyền/máu.", "…vị trí rạch da / bằng lời", "…các loại / dụng cụ dùng
      cho phẫu thuật", "…nhãn bệnh phẩm / bao gồm cả tên người bệnh)", "…và chăm / sóc sau mổ".
      Cuối cột 3: "Đối với PTV…" in đậm một dòng, "Những vấn đề…" dòng dưới, rồi **6 dòng ghi
      chú** (`text.1–5`, `text.9`) — **khi in có đường chấm** (ô trong bảng kẻ mặc định in trơn,
      `.ss-note` được in chấm lại).
    - Dưới mỗi cột một dòng chữ ký in nghiêng: "ĐD chạy ngoài/vòng ngoài (Ký, ghi rõ họ tên)",
      "ĐD dụng cụ/vòng trong (…)", "Phẫu thuật viên (…)", rồi chỗ ký và ô họ tên. **Khi in, ô họ
      tên này không có đường chấm** (phòng khám 2026-11-16); trên màn vẫn là ô nhập.
    - Thứ tự ô tick (`check.1…33`) và ô chữ (`text.1…8`) giữ nguyên như bản đầu nên tờ đã lưu không
      lệch dấu tick.
  - Chẩn đoán: các chẩn đoán của bệnh nhân như mẫu 7 (`DIAGNOSIS_FIELDS`), tính từ Ngày thực hiện.
  - Ô chọn **"Ngày thực hiện"** trên đầu tờ (như các mẫu có ngày), in vào "Ngày … tháng … năm 20…"
    tách ba ô (`datePartKeys` + `sheetDay.ts`; năm in hai số sau chữ "20"). Mặc định là hôm nay;
    tờ đã lưu thì đọc lại ngày từ ba ô.
- **Mẫu 12 — Bảng kiểm đếm gạc, dụng cụ sắc nhọn, dụng cụ (MS PT-06)**:
  - A4 dọc, lề 15mm, chữ 14px (như mẫu 7), 1 trang. Không có ô chọn ngày (tờ giấy không có ngày).
  - Tiêu đề 3 dòng **15pt** dòng 1.25, cách dòng họ tên 22px; bảng đếm cách dòng "Họ và tên người bệnh" 16px; khi in,
    2 ô tên dưới chữ ký không có đường chấm (R-1242).
  - Bảng đếm 6 dòng × 8 ô số (Trước khi rạch da, 5 ô Số lượng cung cấp thêm, Đếm khi đóng khoang
    rỗng, Khi đóng da): hai dòng Gạc có ô kích thước "…x…cm", Kim, Dao, Dụng cụ, và một dòng để trống
    tên. Ô trong bảng in không có đường chấm (lưới đã kẻ), trừ ô kích thước gạc.
  - Phần cuối: Kiểm đủ/Không đủ, Mô tả vật dụng mất, Thông báo PTV, Kiểm tra XQ, Kết quả, Xử lý,
    2 chữ ký (Điều dưỡng vòng trong / vòng ngoài).
- **Không in header của trình duyệt (R-1242, mọi mẫu)**: `@page` gốc có một ô lề trên trống
  (`@top-center{content:""}`), nên Chrome không in ngày giờ + tiêu đề trang ở lề trên (các tờ lề 15mm
  từng bị); footer đã không có vì ô số trang `@bottom-right`. Lề và bố cục không đổi.
- **In "Toàn bộ"**: một lượt in có cả tờ ngang và tờ dọc — mẫu 11 in trang ngang, các mẫu khác giữ
  trang dọc của chúng. Trang cuối lượt in theo tờ cuối nên không thừa trang trắng.
- **Tờ rộng hơn cột (2026-11-16, R-1238)**: `.pd-medical-paper` căn giữa bằng `align-items: safe
  center`. Trước đây `center` làm tờ rộng hơn cột (mẫu 11 trên màn 1280px) tràn ra cả hai mép, phần
  mép trái không cuộn tới được và nằm dưới mục lục. Giờ tờ vừa cột vẫn căn giữa, tờ rộng hơn bắt
  đầu từ mép trái và cuộn ngang.
- **Ngày đã chọn không còn mất khi ghi tiếp (2026-11-16, R-1238, mọi mẫu có ngày)**: tờ chỉ giữ
  những ô khác với bản tự điền, mà ngày vừa chọn lại chính là bản tự điền — nên hễ tick hay gõ thêm
  sau khi chọn ngày thì ngày bị bỏ khỏi lần lưu, tải lại thấy về hôm nay. Giờ mỗi lần tờ báo thay
  đổi, ngày đã chọn (hoặc ngày đã lưu trên tờ) được giữ lại trong các ô in ngày.

## Bệnh án — dán nhiều dòng và Ctrl+Z (phòng khám, 2026-11-21, R-1263)

Yêu cầu của phòng khám (tester), không quan sát trên bản gốc. UNKNOWN_REFERENCE_BEHAVIOR: bản gốc dán nhiều dòng và hoàn tác thế nào (chưa thử, vì dán là sửa phiếu).

Dán (`sheetPaste.ts`, chủ dự án chọn phương án A):

- Chỉ dán chữ (`text/plain`), không mang định dạng của trang đã sao chép. Tab thành dấu cách, CRLF thành xuống dòng, bỏ một dòng trống cuối.
- Dòng 1 vào ô đang có con trỏ, đúng chỗ con trỏ (thay vùng đang chọn trong ô, nếu có).
- Mỗi dòng sau:
  - dòng ngay dưới là dòng chỉ để viết (một ô chữ, chưa có chữ) → vào dòng đó;
  - dòng dưới đã có chữ, có nhãn của mẫu ("5. Chẩn đoán…"), có nhiều ô, hoặc không có → thêm một dòng ngay đó như Enter thêm (`custom.line.<ô gốc>.<n>`), phần dưới bị đẩy xuống.
- Phần đứng sau con trỏ nối vào cuối dòng dán cuối; con trỏ đặt ở cuối phần vừa dán.
- Trong ô bảng: dòng thêm nằm trong chính ô, bảng không thêm hàng.
- Ô không nằm trong một dòng (p / h1–h4 / li) giữ cách cũ: xuống dòng ngay trong ô.
- Dán đè vùng bôi đen qua nhiều dòng (R-1179): vùng đó bị xoá rồi dán vào chỗ đầu vùng.

Hoàn tác (`sheetHistory.ts`):

- Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z (và Undo / Redo của trình duyệt) hoàn tác được: dán, xoá vùng bôi đen, dòng Enter thêm, dòng thêm trống bị Backspace / Delete xoá. Dán đè vùng chọn là **một** bước.
- Chữ gõ tay vẫn là của trình duyệt. Gõ sau khi dán thì Ctrl+Z gỡ chữ gõ trước, rồi mới tới lần dán. Gõ chữ mới thì không làm lại (Ctrl+Y) được nữa.
- Giới hạn: bước gõ tay **trước** một lần dán, trong ô bị dán viết lại, không còn hoàn tác được.

## Bệnh án — Ngắt trang khi in, và trang trắng thừa (phòng khám, 2026-11-20/21, R-1264)

Phòng khám gửi ảnh mẫu 10 "Hợp đồng thỏa thuận niềng răng" đã điền Kế hoạch điều trị dài: trên màn hình
vạch ngắt trang (vạch đứt xám = `<hr>` của mẫu) nằm sau "- Thời gian mang duy trì", nhưng bản in đã sang
tờ 2 từ "- Khí cụ". Nguyên nhân: trang nào chứa nhiều hơn mẫu thiết kế thì dài hơn khổ A4, Chrome tự sang
tờ trước `<hr>`; màn hình chỉ vẽ `<hr>`. Bản gốc không có tính năng này (mẫu 10 là biểu mẫu riêng của phòng
khám), nên không có mục UNKNOWN_REFERENCE_BEHAVIOR.

- **Đã thử rồi bỏ** (chủ dự án, 2026-11-21): vòng 1 vẽ vạch đỏ + nhãn "Trang N" chỗ máy in tự sang trang;
  vòng 2 tách tờ trên màn hình thành từng trang A4 như Word. Cả hai bỏ theo yêu cầu — màn hình **giữ y như
  cũ** (một tờ liền, vạch đứt xám ở `<hr>`), không vạch / nhãn nhận diện hết trang. Kinh nghiệm đo được (nếu
  làm lại): tính trên bản sao dựng bằng CSS in trong document của app, vùng viết cao làm tròn **lên** px,
  rộng làm tròn **xuống** px; ở tờ lề 15mm lề trên 6px của bảng đầu tờ vẫn chiếm chỗ đầu trang 1; đo thẳng
  trên tờ màn hình lệch tới một dòng; hàng bảng nhiều cột cao hơn trang thì mỗi cột ngắt một chỗ.
- **Giữ lại — hết trang trắng khi in**: khi nội dung đầy tới sát đáy, phần đệm 7mm cuối tờ (mẫu lề 5mm),
  đoạn trống 3px `data-spacer` cuối trang, hoặc lề dưới của khối cuối tờ / khối ngay trước `<hr>` bị đẩy
  sang tờ mới → máy in ra **một trang trắng chỉ có số trang** (mẫu 8 của bệnh nhân demo BD269006; mẫu 4/6/7/9
  khi gần đầy). Khi in (`SHEET_PRINT_CSS`): `padding-bottom:0`, ẩn spacer cuối tờ / trước `<hr>`, khối cuối
  tờ và khối trước `<hr>` không lề dưới. Lề giấy 5mm dưới dòng cuối vẫn còn; số trang mẫu trống không đổi.

## Bệnh án — Nội dung mọi mẫu lên 17px, giữ bố cục (chủ dự án, 2026-11-21, R-1265)

> **Đã bỏ** (R-1267, cùng ngày): chủ dự án "lấy lại code cũ ngoại trừ mẫu 10" — các mẫu về cỡ chữ và giãn dòng trước R-1265; mẫu 10 giữ như R-1266. Phần dưới chỉ còn để tra lịch sử.

Chủ dự án: "cho nội dung lên hết 17px …, ráng phải giữ layout nhất có thể". Trước đó mỗi mẫu một cỡ
(mẫu 2 14px, 3 15px, 4–5 16px, 6 15px, 7 14px, 8 14px, 9 15,5px, 10 15px, 11 13px, 12 14px; bìa 17px),
cộng phần phóng nét chữ ~11% của R-1234 (`font-size-adjust` 0,5) — giữ nguyên.

- **Cỡ chữ** (`sheetCss.ts`): `.nfc-tpl[data-form]{font-size:17px}` cho mọi mẫu, **trừ mẫu 10** (20px theo bản của phòng khám, R-1266 bên dưới) và **mẫu 11** (bảng kiểm an
  toàn phẫu thuật, A4 ngang 3 cột hẹp): ở 17px — kể cả 14px — nó tràn 1/5 trang và gãy sang tờ 2 theo từng
  cột, nên giữ 13px. Dòng "SỞ Y TẾ…" (10pt), MS (9pt) và tiêu đề lớn giữ cỡ riêng như cũ; tiêu đề mục theo
  cỡ nội dung như trước.
- **Giữ bước dòng cũ**: mọi giãn dòng của phần nội dung nhân `--nfc-pitch` = cỡ cũ / 17 (hàm `pitch()`),
  nhưng không dưới 1,15 (giãn "single" của Word) để dòng không dính. Siết thêm cho vừa trang (đo trên bản
  sao in): mẫu 2 theo bước 13px, mẫu 6 14,5px, mẫu 7 13,2px; ô bảng kẻ đệm trên/dưới 2px (mẫu 8: 1px);
  đoạn trong mẫu 2 cách nhau 1px.
- **Giữ dòng một dòng** (`drawnSizes.ts`, dùng chung `fitBlanks` / `holdLines`): dòng nào ở cỡ cũ nằm trên
  một dòng thì vẫn một dòng — trước hết rút chấm điền (`fitBlanks`), còn rớt thì riêng dòng đó thu nét chữ,
  thấp nhất về bằng cỡ cũ (`holdLines`; ví dụ mẫu 2 "9. Đối tượng … 4. Khác ☐"). Đoạn văn nhiều dòng giữ
  17px và được phép dài thêm.
- **Số trang** (bệnh nhân demo, đo trên PDF thật): bằng hệt trước — mẫu 1–12: 3/3/4/1/2/2/1/1/1/5 (mẫu 10
  trống; phiếu demo điền thêm 9 dòng: 6)/1/1. Mẫu 10 sau đó đổi theo R-1266 (7 trang).

## Bệnh án — Mẫu 10 theo bản của phòng khám `docs/mau10-mac-cai.html` (chủ dự án, 2026-11-21, R-1266)

Chủ dự án gửi `docs/mau10-mac-cai.html` (bản lưu tờ mẫu 10 có chỉnh của phòng khám; có dữ liệu một bệnh nhân →
**không commit**): "update font + style mẫu 10 cho giống". Chữ in sẵn hai bên giống hệt; khác về style và cấu trúc:

- **20px**, giãn dòng **1,5** cố định cho mọi đoạn, quốc hiệu, tiêu đề, tiêu đề mục (`sheetCss.ts`, trong
  `SHEET_CSS` để bản in cũng vậy). Mẫu 10 ra khỏi `drawnSizes.ts` (không thu chữ về cỡ cũ) và khỏi `--nfc-pitch`.
- **Dòng nhãn + ô điền** (trừ dòng có ô tick và dòng "Hôm nay, ngày…"): `display:flex`, không xuống hàng, ô chấm
  giãn tới lề phải (`width:100%`, bỏ độ rộng cố định). Chữ dài chảy sang dòng chấm kế tiếp (`flowLines`), như
  "Họ tên cha mẹ/người giám hộ…" mà nhãn chiếm gần hết dòng.
- **Bên A**: nhãn "Bên A:" và tên công ty in đậm; "Bên B: Khách hàng" in đậm.
- **Loại mắc cài**: một đoạn `data-record-section="bracket-types"` — nhãn một dòng, dưới là lưới 2 hàng × 2 cột
  (Kim loại | Kim loại tự động / KLTĐ Cánh cam | Invisalign), ô tiền co giãn. Mã ô giữ nguyên (`checkbox.1–4`,
  `text.34–37`), dữ liệu đã lưu không đổi.
- **Ngắt trang**: chỉ còn `<hr>` trước "BẢN THỎA THUẬN & ĐỒNG Ý…"; bỏ ba chỗ ngắt cố định trước "3. Cam kết…",
  mục 17 và mục 5 — hợp đồng và bản thỏa thuận tự chảy sang trang. Mẫu trống in **7 trang** (trước 5).
- **Lỗi gặp khi làm, đã sửa cho mọi mẫu** (`flowLines.ts`, `lineFit.ts`): canvas đo chữ không biết
  `font-size-adjust` (chữ phóng ~11%, R-1234), nên dòng đầu của ô dài nhận quá nhiều chữ và gói lại trong ô thay vì
  chảy xuống dòng chấm kế tiếp. Nay đo ở cỡ chữ hiển thị (`drawnLetterSize`, x-height Times New Roman 916/2048).
  Chẩn đoán mẫu 5 (`consentLines`) tách theo 17px có phóng.

## Bệnh án — Về cỡ chữ cũ, trừ mẫu 10 (chủ dự án, 2026-11-21, R-1267)

Chủ dự án: "lấy lại code cũ ngoại trừ mẫu 10". Bỏ R-1265: mỗi mẫu về cỡ riêng như trước — mẫu 1 17px,
2 14px (Tóm tắt hồ sơ 13px), 3 15px, 4–5 16px, 6 15px, 7 14px, 8 14px, 9 15,5px, 11 13px, 12 14px —
cùng giãn dòng cũ; `fitBlanks` / `holdLines` về bản cũ, `drawnSizes.ts` xoá.

Giữ lại: mẫu 10 theo bản của phòng khám (R-1266, 20px), cách đo chữ ở cỡ hiển thị khi chảy chữ xuống
dòng chấm (`flowLines` / `lineFit`, mọi mẫu — Chẩn đoán mẫu 5 tách theo 16px có phóng), và luật in
không ra trang trắng (R-1264).

# CRM Business Flow — GreenOrange (Vệ Sinh & Thi Công)

Reference for the Công Trình lifecycle and the per-entity state machines.
This is the source of truth we iterate on — code (`apps/crm-web` enums,
`apps/crm-api-nest/prisma/schema.prisma`) should follow this doc, not the
other way around.

**Status: WIP.** The stage pipeline below is confirmed. The entity state
machines are being redefined one by one — sections marked ⚠️ still show the
old (wrong) model and will be replaced as each entity is discussed.

## Công Trình stage pipeline (confirmed)

```mermaid
flowchart LR
  KHAO_SAT[Yêu cầu & Khảo sát] --> BAO_GIA[Báo giá] --> HOP_DONG[Hợp đồng]
  HOP_DONG --> CHUAN_BI[Chuẩn bị hồ sơ] --> THI_CONG[Thi công] --> NGHIEM_THU[Nghiệm thu]
  NGHIEM_THU --> QUYET_TOAN_THANH_TOAN[Quyết toán & Thanh toán] --> DONG[Đã đóng]
```

**8 stages.** Two merges so far: 2026-07-23 Quyết toán + Chờ thanh toán →
"Quyết toán & Thanh toán"; 2026-07-25 Yêu cầu + Khảo sát → "Yêu cầu & Khảo
sát" (the appointment _is_ the survey visit, same day — two stages for one
event was friction, not tracking).

Enum: `ProjectStage` (`apps/crm-web/src/app/(dashboard)/projects/enums.ts`),
display order in `src/constants/labels.ts` (`PROJECT_STAGE_ORDER`) — code still has
the old 10 stages; update when implementing.

## Client model (confirmed)

```mermaid
erDiagram
  CLIENT ||--o{ LOCATION : "has sites"
  CLIENT ||--o{ CONTACT : "has people"
  CONTACT ||--o{ LOCATION : "manages (0..n)"
  CLIENT ||--o{ CONG_TRINH : ""
  LOCATION ||--o{ CONG_TRINH : "happens at"
```

- **Client** — the commercial entity that is invoiced. `type: cong_ty | ca_nhan`
  (companies and individuals are both served). Most company clients are
  **multi-site**, so Location is first-class in the UI, not hidden.
- **Location** — a client's site: address + `manager` (a Contact). Project
  history is visible per location (repeat business at the same site).
- **Contact** — a person at the client (name, phone/Zalo, title). The person
  who calls in is a Contact (often a middle manager), never the Client
  itself. One Contact can manage several Locations.
- **Công Trình** — belongs to one Client + one Location, and records two
  people:
  - `working contact` — who we coordinate with day-to-day; defaults to the
    Location's manager, overridable.
  - `decision maker` — who approves the báo giá / signs the hợp đồng.
    Sometimes HQ, sometimes the location manager, so it's a per-project
    Contact field (defaults to the working contact).
  - `types` — **1..n**, not one. A single công trình is often both vệ sinh
    and thi công (and can pick up more as scope grows), so type is a
    many-to-many tag, never a single field. `ProjectType` is a user-managed
    entity (`GET /project-types`, editable in Settings), not an enum —
    minimum one per project, enforced in the DTO.
- **Individuals** (`ca_nhan`) — the client is one person: auto-create a
  single Contact (themselves) and one Location (their address) behind the
  scenes; the UI shouldn't ask an individual homeowner about "sites".

## Stage details (confirmed, one by one)

### 1. Yêu cầu & Khảo sát ("Gặp khách")

The client contacts the boss directly (inbound — the client reaches out).
Together they set up an **appointment**, which usually happens **within the
same day** as the first contact — and that appointment _is_ the khảo sát
visit, which is why these are one stage.

- Entry: client makes contact.
- Action: agree on an appointment (date/time + location); at the visit,
  record survey notes, photos, measurements against the Công Trình.
- Exit: survey data is enough to build a quote → stage 2 (Báo giá).
- Data captured: Client (existing or quick-created), the Contact who called,
  the Location concerned, appointment date/time; then notes, photos,
  measurements (attached to the project; a dedicated Khảo sát record stays a
  deferred exercise for now).
- Khảo sát is **notes + photos + measurements only** — input for the quote.
  No verbal price is ever given, at first contact or on site; pricing always
  waits for Báo giá.
- Note: because the turnaround is same-day, the CRM must make
  Yêu cầu → appointment → khảo sát a near-zero-friction path (quick create,
  today pre-filled), not a long-lived pipeline stage.

**Inside the stage:** the "Đã gặp khách / Bắt đầu khảo sát" tap survives as a
manual one-tap that records the **real visit date** on the project. Nothing
flips automatically on the clock (appointments slip). No visit date yet = still
waiting on the appointment; visit date set = surveying. That date is the
sub-state — no separate sub-status enum.

Branches while in stage 1:

- **Postponed** → reschedule: update the appointment date, stay in stage 1.
- **No-show / client cancels / dead lead** → project status becomes `huy`
  (see "Project status" below).

### 2. Báo giá

The boss builds the quote from the khảo sát data and sends it to the client
via **Zalo, email, or printed** — channel depends on the client (record
which channel(s) were used on the quote).

- Entry: khảo sát data ready.
- Action: build quote → send → wait / bargain.
- Exit:
  - Quote **Chốt** → stage 3 (Hợp đồng — contract signing).
  - Quote **Hủy** → project status `huy` (frozen at Báo giá).
  - Quote **Hoãn** → project parked (client wants it, just not now).
- Bargaining: a rejection from the client is not immediately final — it
  opens a bargaining loop (revise price → resend → Chờ again) until the
  quote lands on Chốt, Hoãn, or Hủy.

### 3. Hợp đồng

A written contract is **optional** — some jobs run on the chốt quote alone
(the quote is the agreement). When there is one: printing is done by the
secretary / any operator on our side; **signing on our side is always the
boss**.

- Entry: quote `chot`.
- Action: (optionally) draft + print contract, both sides sign, collect cọc.
- Exit — stage 3 is passed when **both** are done (a checklist on the
  project, independent of whether a written contract exists):
  1. Client signed confirmation (contract, or confirmation of the chốt
     quote).
  2. First payment — **Cọc** (deposit) received. This is the payment
     milestone `tam_ung`, and it officially closes stage 3.
- Building authorization / permits belong to **stage 4** — but to
  streamline, permit paperwork is sometimes sent together with the
  contract, so stage-4 work may start in parallel while stage 3 is open.
- Data captured: signed doc (if any), cọc amount + received date.

### 4. Chuẩn bị hồ sơ

Requirements **vary per client/site**, so this stage is a **per-project
paperwork checklist**, not a fixed form. New projects are seeded with the
common items; operators add/remove items freely per site.

Default checklist (the most common requirements):

1. **Giấy phép thi công** (working permit) — required by _all_ sites.
2. **PCCC** (fire protection & prevention) — required by most buildings,
   rarely waived.
3. **Danh sách nhân sự** (worker list).
4. **Danh sách thiết bị** (equipment list).
5. **Hợp đồng** (signed contract copy, submitted alongside the permit file).
6. **Đề nghị thanh toán** (payment request).
7. **Biên bản nghiệm thu khối lượng** (quantity acceptance minutes).
8. **Biên bản quyết toán** (settlement minutes).

Items 6–8 are later-stage documents seeded up front so the checklist is the
single place to track the whole paper trail (added 2026-09-10). Each item
carries a **`needed_for`** stage (2026-10-05): items 1–5 → `execution`,
Biên bản nghiệm thu khối lượng → `acceptance`, Đề nghị thanh toán + Biên bản
quyết toán → `settlement`. Items an operator adds default to `execution`. Only
`execution` items count toward the stage-4 exit, so the later documents never
hold up Thi công.

- Entry: cọc received (stage 3 done) — though paperwork may have started in
  parallel (sent along with the contract).
- Action: work the checklist — prepare each document, submit to the
  building/client, get it approved.
- Exit: every `needed_for: execution` item is approved **and** the cọc is in
  → the project auto-advances to Thi công.
- See "Paperwork item" entity below for per-item states.

### 5. Thi công (WIP — requirements still being gathered)

Stage 5 has its own **sub-status** on the project, advancing in order, with
a note on each step:

```text
khoi_cong (Initiate — kick off on site)
  └─→ dung_rao (Set up hoardings — hoarding/advertising covering the site)
        └─→ thi_cong (Actual works — execution)
```

General data on the project for this stage:

- Start date.
- Working duration — estimated, in days.
- **Actual work duration** — dual-sourced: manual input is the **source of
  truth**, timekeeping-derived duration is secondary. When the two
  conflict, the UI shows a conflict modal to resolve.
- Worker list — who is assigned to the project.
- Approaches — _optional_, some projects need different ways of working.
  Shape unclear yet (free-text per project until a real structure emerges).

**Timekeeping:** workers will eventually clock in/out via a **Zalo mini
app** (chosen because workers already use Zalo), pushing hours back into
the CRM. That integration is a future improvement — for now the CRM does
**manual timekeeping** (operator enters worker hours/days on the project),
designed so an external app can later feed the same records through an
ingest endpoint instead of manual entry.

**Costs are NOT part of this stage** — costs are their own separate
page/flow (they can bleed across projects or stand alone). See the Cost
entity section.

- Entry: paperwork cleared (stage 4 done).
- Exit: a **"works done" confirmation button** — confirms all works are
  complete, optionally with **image logs** as evidence (photo upload, stored
  in the attachments bucket).

### 6. Nghiệm thu

Starts by mailing a "Nghiệm thu" request to the host/client, requesting:

1. Lịch nghiệm thu (acceptance schedule).
2. Biên bản nghiệm thu (acceptance minutes — to be signed).
3. Finish images (same attachment upload as stage 5 image logs).

Stage 6 sub-status, with a **rework loop**:

```text
request_sent (Gửi yêu cầu: letter sent, waiting for the client's date)
  └─→ inspecting (Thực hiện Nghiệm thu: appointment date recorded)
        ├─→ rework (Bổ sung: client found issues, crew reworks)
        │     └─→ inspecting (re-inspect; loop until the client agrees)
        └─→ signing (Chờ ký biên bản: client agreed, minutes to be signed)
              ├─→ inspecting ("Quay lại", undo the agreement)
              └─→ passed (Đạt: stamps acceptance_passed_date) → stage 7
```

- Entry: works-done confirmation (stage 5 exit).
- Leaving `request_sent` requires the appointment date
  (`acceptance_scheduled_date`); it can be changed later and each change is
  written to the history.
- Exit: "Hoàn tất nghiệm thu" (`passed`) → stage 7. The signed minutes are
  recommended, not required; completing without one shows a warning.
- The UI shows this as a 3-step stepper: Hẹn ngày nghiệm thu, Thực hiện
  Nghiệm thu, Biên bản đã ký & hoàn tất.

### 7. Quyết toán & Thanh toán (merged stage)

One stage covering settlement and payment, in order:

1. **Quyết toán** — settlement minutes/paper + **draft Bill** prepared and
   sent; client **signs off on both** → draft Bill becomes the **official
   Bill**. Quyết toán is its own entity (decided at stage 2), not a quote
   type. **Exactly one per Công Trình** (2026-07-25) — a project settles
   once; corrections revise that single Quyết toán, they don't create a
   second one.
2. **Mail the official Bill.**
3. **Payment schedule** — payments tracked as milestones against the
   official Bill.
4. **Final payment received** → stage 8 (Đã đóng).

- Entry: biên bản nghiệm thu signed.
- Exit: final payment received.

### 8. Đã đóng

Project finished. No warranty/retention in practice (no "giữ bảo hành"
holdback) — final payment closes the project outright.

## Project status (orthogonal to stage)

The pipeline has no "lost" stage — instead every Công Trình carries a status
next to its stage:

```text
dang_hoat_dong (Đang hoạt động) ⇄ hoan (Hoãn — parked)
dang_hoat_dong | hoan → huy (Hủy, + reason, terminal)
```

- `huy` is terminal and reachable from any stage before Thi công (no-show,
  client goes silent, quote rejected…).
- `hoan` — client wants the job but not now (e.g. quote on hold). Revivable
  back to `dang_hoat_dong`; should carry a follow-up date so parked jobs
  resurface instead of being forgotten. That follow-up date can be moved
  (earlier or later) while parked — the Hoãn quote itself stays frozen; only the
  project's date changes (2026-09-08).
- The stage is **frozen where the project died/parked**, so reports can show
  _where_ leads are lost (in practice: usually at Báo giá, and rarely).

## Entity state machines

Template for each entity as we redefine it:

- **States** — enum values (snake_case) + Vietnamese label.
- **Transitions** — from → to, who/what triggers it (user action vs. side
  effect of another entity), guards.
- **Dead ends / backward moves** — terminal states, rework loops.
- **Cross-entity effects** — e.g. "quote approved ⇒ project may advance to
  Hợp đồng".

### Quote (Báo giá) — confirmed 2026-07-23

Built by the boss, sent via Zalo / email / print (per client). Sent
channel(s) are recorded on the quote. Quote is **báo giá only** — Quyết toán
is its own entity (see stage 7), no more `type` field. **A quote usually
belongs to a project but can be standalone** (`project_id` nullable, 2026-07-24)
— a walk-in / speculative quote created from `/quotes`, attachable to a project
later; attaching auto-advances that project to Báo giá.

```text
nhap (Nháp — being built, not sent)
  └─→ cho (Chờ — sent, waiting for approval)
        ├─→ chot (Chốt — DEAL → contract signing, stage 3)
        ├─→ hoan (Hoãn — HOLD, client won't do it now; project → hoan)
        └─→ huy  (Hủy — rejected for good; project status → huy)
```

**Bargaining = new version each time.** A quote is never edited after being
sent: client pushback ⇒ create a new version (v1, v2, …) linked to the same
project, which starts at `nhap` again. Every sent version is kept for
history/printables; the **latest version carries the live status**, older
versions are frozen as superseded.

### Contract (Hợp đồng) — partially confirmed 2026-07-23

Optional entity — small jobs run on the chốt quote alone. Printed by
secretary/operator, signed by the boss (our side) + the client. Also
**`project_id`-optional** (2026-07-24) — creatable standalone from
`/contracts`; attaching to a project auto-advances it to Hợp đồng.

```text
nhap (Nháp — drafted/printed, not yet signed by both)
  └─→ da_ky (Đã ký — both sides signed)
```

Open points:

- Old model had `dang_thuc_hien` and `thanh_ly` — do those exist in
  reality, or is `da_ky` the end of the contract's own life (everything
  after lives on the project)? Decide when we reach stages 5–8.

### Paperwork item (Hồ sơ) — confirmed 2026-07-23

One row per required document on a Công Trình (seeded from the defaults in
stage 4, freely added/removed per site). Fields: name, note, attachment.

```text
chua_xong (Chưa xong — being prepared)
  └─→ da_nop (Đã nộp — submitted to building/client, waiting)
        └─→ da_duyet (Đã duyệt — approved/cleared)
```

### Acceptance (Nghiệm thu) — replaced by stage-6 sub-status

No separate Acceptance entity: nghiệm thu is the stage-6 sub-status on the
project (`gui_yeu_cau → nghiem_thu ⇄ bo_sung → dat`), and the signed biên
bản nghiệm thu is an attachment on the project. The old
`cho_nghiem_thu/da_nghiem_thu/co_van_de` model is dead.

### Quyết toán — confirmed 2026-07-23, 1-to-1 since 2026-07-25

Its own entity (not a quote type): paperwork + status, nothing more. The
settlement papers are prepared in stage 7, sent with the draft Bill, and
signed by the client.

**One Quyết toán per Công Trình (1:1).** A project is settled once — the
final settlement covers the whole job. If numbers change (correction, khối
lượng adjusted, client pushes back), the **same** Quyết toán is revised, not
a second one: while `nhap`/`da_gui` it's editable, and a signed one can be
unsigned back to `nhap` to correct it (which pulls its Bill back to `nhap`
and re-derives the milestones — the cọc is kept). Once money has actually
come in on the Bill, un-signing is refused: fix it with a new milestone /
adjusted amount instead.

```text
nhap (Nháp) → da_gui (Đã gửi) → da_ky (Đã ký — client signed)
                                   └─→ back to nhap (correction — reverts Bill + milestones)
```

The payment schedule (milestones) **derives from the signed Quyết toán**.
Because there's one Quyết toán, there's one official Bill per project too
(the Bill is created alongside it).

### Bill (Hóa đơn) — confirmed 2026-07-23

Created as a draft alongside the Quyết toán; becomes official when the
client signs off (stage 7). Sent/paid tracking is **manual status
flipping** for now — a future sub-system may read incoming payments from a
bank app and flip `da_thanh_toan` automatically (same pattern as
timekeeping: manual is source of truth, external feed secondary).

```text
nhap (Nháp) → chinh_thuc (Chính thức — client signed off)
  └─→ da_gui (Đã gửi — mailed to client)
        └─→ da_thanh_toan (Đã thanh toán — fully paid)
```

### Payment milestone (Đợt thanh toán) — confirmed 2026-07-23

- Derived from the signed **Quyết toán** (the schedule lives there),
  tracked against the official Bill in stage 7.
- `tam_ung` = the **Cọc** collected at stage 3.
- `giu_bao_hanh` is **dropped** — no warranty retention in practice.

```text
chua_den_han (Chưa đến hạn) → cho_thanh_toan (Chờ thanh toán) → da_thu (Đã thu)
```

Three stored statuses. **Quá hạn is not stored** — it's derived (due date
passed and not `da_thu`), so it can never disagree with the calendar.

### Cost (Chi phí) — separate module, flow TBD

Costs are **not a tab of the Công Trình** — they get their own page/flow,
because the reality is more complicated:

- A cost can belong to one project, **bleed across several projects**
  (needs allocation/splitting), or be **standalone** (company-level,
  attached to no project).
- Old categories (`vat_tu`, `nhan_cong`, `thiet_bi`, `su_co`, `khac`) kept
  until the dedicated cost flow is designed.

Design session for the cost module is pending — treat everything here as
placeholder except "it's separate from the project pipeline".

### Crew (Nhân sự) — confirmed 2026-07-23

Crew answers _who is where_ — the CRM does **not** compute wages (pay
lives in the future Cost module, if ever).

**Crew member** (roster): name, **phone/Zalo** (captured from day one — it
becomes the worker's identity when the Zalo mini app arrives), default
role, employment type, status. Day-hires are common, so the roster
tolerates people who appear for one project and vanish — keep their record
for re-hire.

```text
employment type: chinh_thuc (steady) | thoi_vu (day-hire)
status: dang_lam (Đang làm) ⇄ tam_nghi (Tạm nghỉ) → nghi_viec (Nghỉ việc)
```

**Roles** are a user-managed list (small sub-module: add/rename roles),
**not a hardcoded enum**. Seeded with: Thợ chính, Thợ phụ, Nhân viên vệ
sinh, Giám sát, Lái xe. A member has a default role; the role on each
assignment can override it.

**Assignment**: crew member ↔ Công Trình, with role + from/to dates. The
stage-5 worker list _is_ this list, and the stage-4 "danh sách nhân sự"
paperwork is generated from it. **Double-booking is allowed** (happens
regularly) but the UI shows a **non-blocking warning** on overlapping
assignments.

**Timekeeping record**: one row per worker per project per day (hours or
day-unit), `source: manual | zalo_app`. Manual is source of truth
(stage-5 rule); actual work duration derives from these records.

## Cross-entity rules (confirmed 2026-07-23)

**2026-07-24 — these are auto-advance triggers, not hard gates.** Each event
below moves the project's stage **forward only** (`stage = max(stage,
triggered)`) when it happens; the project is never hard-blocked from a manual
stage move (soft warning instead). Read "gates X" below as "auto-advances the
project to X". The pipeline is the _common_ flow — direct create and pre-CRM
backfill let a job start at any stage.

- Quote `chot` gates stage 3 (contract signing / quote-only agreement).
- Cọc received (`tam_ung` milestone `da_thu`) closes stage 3.
- All `needed_for: execution` paperwork items `da_duyet` + cọc received gates
  Thi công.
- Stage-6 sub-status `passed` (after `signing`) gates stage 7.
- Quyết toán `da_ky` turns the draft Bill `chinh_thuc` and defines the
  payment milestones.
- Final milestone `da_thu` (Bill `da_thanh_toan`) closes the project — and
  marks the Bill `da_thanh_toan` if it wasn't yet, since a closed project is
  locked.

**Implemented in both backends (2026-10-05):** every rule above now fires
server-side — `crm-api-nest/src/common/stage.ts` (`paperworkReady`,
`fullyPaid`, `advanceIfPaperworkReady`, `closeIfFullyPaid`) and its twin
`crm-api/app/core/rules.py`.

## Nhập từ báo giá — Công trình mới từ Bảng Báo Giá (2026-10-07)

`/projects` → **Nhập từ báo giá** (`/projects/import`). The operator drops one or
more of the Excel workbooks they already fill in — the template in
`01. MẪU FILE HỒ SƠ/Mẫu Báo giá - Nghiem thu - Quyet toan - DNTT.xlsx`, read **as
is**, no CRM-specific copy — and each becomes a công trình. When everything
matches, it is pick files → **Tạo N công trình**.

**Read in the browser, by printed label — never by cell address** (operators add
and delete rows): `projects/import/utils/parse-quote-workbook`.

- `Bia` (the only input sheet), top-down in three blocks — the job (`Công trình`,
  `Mã số CT`, `Công việc`, `Ngày`, `Địa chỉ`), Bên B (the company, skipped), Bên A
  (name, `Đại diện bởi`, `Chức vụ`, `Địa chỉ`, `Mã số thuế`, `Điện thoại`). A
  value is the rest of the label's cell or the cell right next to it; the
  template's placeholders (`XYZ`, `ABC`, dotted runs) count as empty.
- `Bang bao gia` → quote v1: header row `STT`, Roman-numeral rows become the
  hạng mục (`category`), lines need both khối lượng and đơn giá (neither = a
  template leftover, skipped; one = an error), then `Giảm giá trước thuế` and
  `Thuế VAT x%` (rate from the label). **Each job words these its own way** —
  "Tên hàng hóa, dịch vụ" + "Số lượng" + "TỔNG CỘNG CHƯA BAO GỒM THUẾ" +
  "THUẾ GIÁ TRỊ GIA TĂNG 8%" on one real file, the template's own wording on
  the next — so every wording seen in a real workbook belongs in
  `QUOTE_COLUMNS` / `isBeforeTax` / `isVat` / `isAfterTax`. The file's own `Tổng cộng trước thuế` is
  only cross-checked — the template's SUBTOTAL covers a fixed range, so a
  mismatch is a warning, never silently "fixed".
  **VAT without a `Thuế VAT x%` row**: the rate the file's own after-tax total
  shows; else, by the file's wording, `đã bao gồm VAT` = 8% taken out of every
  đơn giá (the CRM adds VAT on top), `không xuất VAT` = 0%, no wording = 8%.
  The last three each show a warning. So does a VAT row whose after-tax total
  never added the tax.
- **Stage** = how far the paperwork goes: any `Khối lượng thực tế` on the quyết
  toán sheet → Quyết toán (its lines become a draft quyết toán + draft bill);
  else any `Khối lượng nghiệm thu` → Nghiệm thu; else Báo giá. The operator may
  change it (Báo giá … Quyết toán). At Báo giá the quote is `waiting`; past it,
  `deal`.

**A blank is asked for, not refused.** The Bia placeholders the operator left
(`Công trình`, `Địa chỉ`, Bên A's name) are typed on the card instead of
sending them back to Excel: `missing-fields.ts` decides what this row still
needs (a matched client or site answers its own field), the row sits at **Cần
điền** until it is filled, and a typed client name is looked up on blur like a
parsed one. Money and line items are NOT askable — the báo giá is the paper the
client holds, so a wrong đơn giá is corrected in the file (**Phải sửa file**).

**Matched, never guessed** (`actions/match-workbooks.ts`, read-only): the client
by **MST** first, else by exact name (a same-name client with a different MST is
another company); then, inside that client only, the site by address and the
contact by phone or name; loại công trình by name. Unmatched → created from the
file. A failed lookup blocks the file rather than defaulting to "new client".
A same-name công trình for the client is flagged (re-dropped file).

**Written in one transaction per file** — `POST /projects/import` (both backends):
client, contact, site, project (+ CT code + paperwork checklist), quote, and the
quyết toán + bill when settled. A refused file leaves nothing behind and never
blocks the others. The original workbook is then filed on the project as an
attachment (`other`, "File báo giá gốc"); if storage refuses it the project
stays and the card says so. `Mã số CT` and `Ngày` ride on the intake note.

**A backfilled job keeps its own date.** `Ngày` is also sent as `original_date`,
shown on the job page as **Ngày hồ sơ**, and its year numbers the code: a job from
2026 imported in January 2027 is `CT-2026-…`. A blank, impossible or future date
is left out, and the job is then numbered in the current year.

Out of scope (v1): contracts (.docx), PDFs/scans, the đề nghị thanh toán sheet.

## Changelog

- 2026-07-23 — doc created; captured current (wrong) state machines as the
  baseline to rewrite entity by entity.
- 2026-07-23 — confirmed: Client model (Client/Location/Contact), stages 1–2,
  transition 1→2, orthogonal project status with `huy`.
- 2026-07-23 — confirmed: stage 3 + Quote state machine (nhap/cho/chot/hoan/huy,
  versioned bargaining); project status gains `hoan`; Quyết toán will be its
  own entity (not a quote type).
- 2026-07-23 — confirmed: stage 4 (2 gates: sign-off + cọc), contract slimmed
  to nhap→da_ky and optional; stage 5 = per-project paperwork checklist
  (defaults: giấy phép thi công, PCCC, worker list, equipment list); new
  Paperwork item entity confirmed (chua_xong/da_nop/da_duyet).
- 2026-07-23 — stage 6 skeleton (sub-status khoi_cong/dung_rao/thi_cong,
  dual-source duration, manual timekeeping + future Zalo mini app); costs
  extracted into their own module.
- 2026-07-23 — pipeline reshaped to 9 stages: Quyết toán + Thanh toán merged;
  stage 7 gets rework sub-status (bo_sung); no warranty retention —
  giu_bao_hanh milestone dropped; Acceptance entity replaced by stage-7
  sub-status; Bill (draft→official) introduced in stage 8.
- 2026-07-23 — confirmed: Quyết toán entity (nhap/da_gui/da_ky, paperwork +
  status only), Bill states (nhap/chinh_thuc/da_gui/da_thanh_toan, manual
  flipping now + future bank feed), milestones derive from Quyết toán with
  3 stored statuses (qua_han derived, not stored).
- 2026-07-23 — confirmed: Crew module — roster (chinh_thuc/thoi_vu, day-hires
  common, Zalo phone as future identity), user-managed roles, assignments
  with overridable role + non-blocking double-booking warning, timekeeping
  records (manual | zalo_app); no wage computation.
- 2026-07-24 — pipeline is the common flow, not the only one: projects can be
  created directly / mid-pipeline (pre-CRM backfill); cross-entity rules are
  auto-advance triggers (forward-only `max` rule), not hard gates — no 400
  blocks, manual moves are soft; Quote and Contract become `project_id`-
  optional (standalone, attachable later, attaching auto-advances the stage).
- 2026-07-25 — **Quyết toán is 1-to-1 with the Công Trình**: a project settles
  once. The old "settling happens in phases → 0..n" model is dropped;
  corrections revise the single Quyết toán (signed → back to `nhap`, which
  reverts its Bill + milestones). One official Bill per project follows.
- 2026-07-25 — pipeline down to **8 stages**: Yêu cầu + Khảo sát collapsed into
  one "Yêu cầu & Khảo sát" stage (the appointment and the survey are the same
  same-day visit); the old 1→2 transition tap becomes an in-stage marker that
  records the real visit date — no sub-status enum. Stages renumbered: Báo giá
  2, Hợp đồng 3, Chuẩn bị hồ sơ 4, Thi công 5, Nghiệm thu 6, Quyết toán &
  Thanh toán 7, Đã đóng 8.
- 2026-10-05 — all cross-entity auto-advance rules implemented in both backends
  (chốt → 3, hồ sơ + cọc → 5, nghiệm thu đạt → 7, fully paid → 8; closing
  marks the bill paid). Paperwork items gain `needed_for` (execution |
  acceptance | settlement) so later-stage documents don't block Thi công.
- 2026-10-07 — **Nhập từ báo giá**: operator workbooks → công trình (parse in
  the browser by label, match client by MST/name, one-transaction
  `POST /projects/import`); Quote gains `discount_amount` (giảm giá trước thuế).
- 2026-12-23: the workbook import reads VAT from more wordings, and applies the
  rules above when a file has no VAT row.
- 2026-12-22: imported jobs keep `original_date`, which also decides the year in
  their CT code.

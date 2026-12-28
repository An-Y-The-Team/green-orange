# CRM Relational Schema — draft for review

Derived from [crm-business-flow.md](./crm-business-flow.md) (8-stage
pipeline: 9 confirmed 2026-07-23, `request` + `survey` merged 2026-07-25).
Target: Postgres via Prisma in
`apps/crm-api-nest` (its conventions kept: enums stored as snake_case
strings, money as `BigInt` VND, dates serialized `YYYY-MM-DD`).

**Language rule: the database is 100% English** — table names, columns,
enum values. Vietnamese exists in exactly one place: the display-label map
(`apps/crm-web/src/constants/labels.ts`). See the [glossary](#glossary-english--vietnamese)
for the full mapping. The business-flow doc keeps speaking Vietnamese; this
doc is its technical counterpart.

**Status: IMPLEMENTED 2026-07-23** (+ UI-design deltas migration
`ui_design_deltas`, same day — see `crm-ui-redesign.md` Backend deltas)
in `apps/crm-api-nest` (schema.prisma +
migrations `v2_greenorange_flow`, `date_column_naming_convention`).

**Stage merge ✅ APPLIED 2026-07-25** (migration
`20260725000000_merge_request_survey_stage`). `request` and `survey` collapsed
into one stage, kept as **`request`** (same rule as the `settlement` merge: the
merged stage keeps the first name). `stage` is a plain `String` column, not a
Postgres enum, so the whole migration was one data statement — no type
surgery:

```sql
UPDATE "Project" SET "stage" = 'request' WHERE "stage" = 'survey';
```

`survey` is also gone from `STAGE_ORDER` (`src/common/stage.ts`, which feeds
the `@IsIn` DTO validation), `ProjectStage` in
`apps/crm-web/src/app/(dashboard)/projects/enums.ts`, and `PROJECT_STAGE_ORDER` +
the label map in `src/constants/labels.ts`. No columns were added or removed —
`visit_date`, `survey_note`, `survey_items` keep their names and meaning, they
just live inside stage 1 now. `attachment.kind = 'survey'` is a file category,
unrelated to the stage enum, and stays.

**Date naming convention** (serialization contract): columns ending `*_date`
are date-only (`@db.Date`, serialized `YYYY-MM-DD`); columns ending `*_at`
are full timestamps (serialized ISO — `appointment_at` keeps its time).

## ER overview

```mermaid
erDiagram
  client ||--o{ contact : "has people"
  client ||--o{ location : "has sites"
  contact ||--o{ location : "manages"
  client ||--o{ project : ""
  location ||--o{ project : "happens at"
  contact ||--o{ project : "working / decision contact"

  project_type ||--o{ project_type_tag : ""
  project ||--o{ project_type_tag : "tagged"
  project ||--o{ quote : "versions"
  quote ||--o{ quote_send_log : "sent via"
  project ||--o{ contract : "0..n, optional"
  project ||--o{ paperwork_item : "stage-4 checklist"
  project ||--o| settlement : "0..1 — one settlement per project"
  project ||--o{ bill : "0..n (in practice 1 — from the settlement)"
  settlement ||--o| bill : "officializes"
  project ||--o{ payment_milestone : ""
  bill ||--o{ payment_milestone : "scheduled against"

  crew_role ||--o{ crew_member : "default role"
  crew_member ||--o{ assignment : ""
  project ||--o{ assignment : "worker list"
  crew_role ||--o{ assignment : "role on job"
  crew_member ||--o{ timekeeping_record : ""
  project ||--o{ timekeeping_record : ""

  project ||--o{ attachment : "photos / signed docs"
  crew_member ||--o{ attachment : "CCCD / chứng chỉ"
  project ||--o{ project_note : "step notes"
```

Cost module is deliberately absent — separate design session (see sketch at
the bottom).

## Tables

### client

| column                  | type         | notes                     |
| ----------------------- | ------------ | ------------------------- |
| id                      | bigserial PK |                           |
| name                    | text         | company or person name    |
| type                    | text         | `company` \| `individual` |
| tax_code                | text null    | companies                 |
| note                    | text null    |                           |
| created_at / updated_at | timestamptz  |                           |

`individual` clients get one auto-created contact (themselves) and one
location (their address) at creation time — app logic, not schema.

### contact

| column    | type         | notes               |
| --------- | ------------ | ------------------- |
| id        | bigserial PK |                     |
| client_id | FK → client  |                     |
| name      | text         |                     |
| phone     | text null    | also Zalo identity  |
| email     | text null    |                     |
| title     | text null    | e.g. middle manager |
| note      | text null    |                     |

### location

| column             | type               | notes                                 |
| ------------------ | ------------------ | ------------------------------------- |
| id                 | bigserial PK       |                                       |
| client_id          | FK → client        |                                       |
| name               | text               | site label                            |
| address            | text               |                                       |
| manager_contact_id | FK → contact, null | one contact can manage many locations |

### project (Công Trình)

The spine. Stage + orthogonal status + per-stage sub-statuses live here.

| column                    | type              | notes                                                                                                                                   |
| ------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| id                        | bigserial PK      |                                                                                                                                         |
| client_id                 | FK → client       | who signs/pays                                                                                                                          |
| location_id               | FK → location     | where                                                                                                                                   |
| working_contact_id        | FK → contact null | defaults to location manager; null until someone at the company is named (2026-09-09)                                                   |
| decision_maker_contact_id | FK → contact null | approves quote / signs; defaults to working contact, so also null until then (2026-09-09)                                               |
| name                      | text              |                                                                                                                                         |
| request_note              | text null         | stage 1: short "what they want" from the first call (2026-07-23 UI deltas)                                                              |
| referral_source           | text null         | stage 1: free text — giới thiệu, gọi lại, … (2026-07-23 UI deltas)                                                                      |
| stage                     | text              | `request` `quote` `contract` `paperwork` `execution` `acceptance` `settlement` `closed` (8 — `survey` merged into `request` 2026-07-25) |
| status                    | text              | `active` \| `on_hold` \| `cancelled` — default `active`                                                                                 |
| cancel_reason             | text null         | required when status = `cancelled`                                                                                                      |
| follow_up_date            | date null         | parked (`on_hold`) jobs resurface                                                                                                       |
| appointment_at            | timestamptz null  | stage 1; reschedule = update in place                                                                                                   |
| visit_date                | date null         | set by "Đã gặp khách" tap — **in-stage marker**, not a stage move: null = awaiting appointment, set = surveying                         |
| survey_note               | text null         | stage 1 notes (photos → attachment)                                                                                                     |
| survey_items              | jsonb null        | stage 1: `{name, quantity, unit, note}[]` — measurement rows that prefill quote items (2026-07-23 UI deltas)                            |
| client_signed_date        | date null         | stage-3 gate 1 (contract or deal-quote confirmation)                                                                                    |
| execution_sub_status      | text null         | `kickoff` \| `hoarding` \| `works`                                                                                                      |
| start_date                | date null         | stage 5                                                                                                                                 |
| est_duration_days         | int null          |                                                                                                                                         |
| actual_duration_days      | int null          | **manual = source of truth**; timekeeping-derived value computed at read time, conflict surfaced in UI                                  |
| approaches                | text null         | free text until a structure emerges                                                                                                     |
| works_done_at             | timestamptz null  | stage-5 exit button                                                                                                                     |
| acceptance_sub_status     | text null         | `request_sent` \| `inspecting` \| `rework` \| `signing` \| `passed` (null counts as `request_sent`)                                     |
| acceptance_scheduled_date | date null         | appointment date the client picked; required to leave `request_sent`, editable while `inspecting`/`rework`                              |
| acceptance_passed_date    | date null         | stamped when acceptance_sub_status → `passed` (2026-07-23 UI deltas)                                                                    |
| original_date             | date null         | imported jobs only: the date on their papers; its year numbers the CT code (2026-12-22)                                                 |
| created_at / updated_at   | timestamptz       |                                                                                                                                         |

Stage-3 gate 2 (deposit received) is not a column — it's the `deposit`
milestone reaching `paid`. Stage-4 exit is "no paperwork_item not yet
`approved`". Both derived, never stored twice.

### project_type + project_type_tag

Project types are a **user-managed tag system** (a job can be both Tháo dỡ
and Thi công), not a hardcoded enum — same pattern as crew_role.

| column | type         | notes                                                           |
| ------ | ------------ | --------------------------------------------------------------- |
| id     | bigserial PK |                                                                 |
| name   | text unique  | user-facing, Vietnamese: seeded with Vệ sinh, Thi công, Tháo dỡ |

`project_type_tag`: join table `(project_id FK, project_type_id FK)`,
unique pair — a project carries 1..n type tags.

### quote (Báo giá)

| column          | type         | notes                                                                                       |
| --------------- | ------------ | ------------------------------------------------------------------------------------------- |
| id              | bigserial PK |                                                                                             |
| project_id      | FK → project |                                                                                             |
| version         | int          | 1, 2, … — bargaining = new row                                                              |
| status          | text         | `draft` `waiting` `deal` `on_hold` `rejected`                                               |
| total_amount    | bigint       | VND, Σ item amounts (before giảm giá and VAT)                                               |
| discount_amount | bigint       | VND, giảm giá trước thuế, default 0; ≤ total_amount                                         |
| grand_total     | bigint       | generated: net + round(net × vat_rate), net = total_amount − discount_amount; list sort key |
| decided_date    | date null    | deal/on_hold/rejected date                                                                  |
| note            | text null    |                                                                                             |

- Unique `(project_id, version)`.
- Sent versions are never edited; **latest version carries the live
  status**, older rows are frozen history.
- How/when it was sent lives in `quote_send_log` (a quote can be sent more
  than once, over more than one channel).

### quote_send_log

One row per send — the boss wants to see _which channel her assistant
used_ and _where to follow up_.

| column        | type         | notes                                                                 |
| ------------- | ------------ | --------------------------------------------------------------------- |
| id            | bigserial PK |                                                                       |
| quote_id      | FK → quote   |                                                                       |
| channel       | text         | `zalo` \| `email` \| `print`                                          |
| sent_by       | text         | operator who sent it (user name; FK → users once auth lands here)     |
| sent_at       | timestamptz  |                                                                       |
| follow_up_ref | text null    | where to chase: Zalo chat name, email address, who received the print |

### quote_item

Line items for the printable A4 quote.

| column      | type         | notes                                |
| ----------- | ------------ | ------------------------------------ |
| id          | bigserial PK |                                      |
| quote_id    | FK → quote   |                                      |
| description | text         |                                      |
| unit        | text null    | m², buổi, … (free text, user-facing) |
| quantity    | numeric      |                                      |
| unit_price  | bigint       | VND                                  |
| amount      | bigint       | VND                                  |
| sort_order  | int          |                                      |

### contract (Hợp đồng) — optional, 0..n per project

Multiple contracts on one Công Trình happen in practice.

| column      | type         | notes                    |
| ----------- | ------------ | ------------------------ |
| id          | bigserial PK |                          |
| project_id  | FK → project |                          |
| status      | text         | `draft` \| `signed`      |
| signed_date | date null    |                          |
| note        | text null    | signed scan → attachment |

### paperwork_item (Hồ sơ — stage-4 checklist)

| column     | type         | notes                                                                                                                   |
| ---------- | ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| id         | bigserial PK |                                                                                                                         |
| project_id | FK → project |                                                                                                                         |
| name       | text         | user-facing, stays Vietnamese: seeded with the 8 `DEFAULT_PAPERWORK` names (crm-business-flow §4); freely added/removed |
| status     | text         | `preparing` \| `submitted` \| `approved`                                                                                |
| due_date   | date null    | permits have lead times; overdue DERIVED (`due_date < today && != approved`), never stored (2026-07-23 UI deltas)       |
| note       | text null    |                                                                                                                         |

The 8 default items are **auto-created with the project** (2026-07-23 UI
deltas); `POST /paperwork-items/defaults` stays as a re-seed.

### settlement (Quyết toán) — **0..1 per project** (1:1, 2026-07-25)

A project settles **once**. `project_id` is **unique** — the DB enforces it,
not app code. Corrections revise the same row (unsign back to `draft`), they
never insert a second settlement.

| column       | type                | notes                                                                                             |
| ------------ | ------------------- | ------------------------------------------------------------------------------------------------- |
| id           | bigserial PK        |                                                                                                   |
| project_id   | FK → project unique | **one settlement per project**                                                                    |
| status       | text                | `draft` \| `sent` \| `signed`                                                                     |
| total_amount | bigint              | VND, server-computed from settlement_item rows; copied to the bill on sign (2026-07-23 UI deltas) |
| signed_date  | date null           |                                                                                                   |
| note         | text null           | papers → attachment                                                                               |

### settlement_item (2026-07-23 UI deltas)

Line items for the printable Quyết toán — prefilled from the chốt quote's
items, quantities adjusted to khối lượng thực tế. Mirrors `quote_item`.

| column        | type                            | notes                |
| ------------- | ------------------------------- | -------------------- |
| id            | bigserial PK                    |                      |
| settlement_id | FK → settlement, cascade delete |                      |
| description   | text                            |                      |
| unit          | text null                       |                      |
| quantity      | numeric                         | actuals, not quoted  |
| unit_price    | bigint                          | VND                  |
| amount        | bigint                          | VND, server-computed |
| sort_order    | int                             |                      |

On settlement **sign** (one transaction): bill gets `total_amount` + flips
`official`; the project's unallocated `deposit` milestone (bill_id null)
attaches to this bill; one `progress` milestone is auto-created for the
remaining balance (splittable afterwards). **Unsign** (`signed → draft`, the
correction path since the 1:1 rule) is the inverse in one transaction: bill
back to `draft` (total 0, dates cleared), the `deposit` milestone **detached
first** (`bill_id` → null, so a re-sign re-attaches it), then non-`paid`
milestones on that bill dropped, `signed_date` cleared. It is **refused** when
the bill is `paid` or any non-deposit milestone is `paid` — un-signing
collected money would orphan it. Closed projects (stage
`closed`) are **locked**: mutations rejected except project notes and the
reopen transition (`closed → settlement`).

### bill (Hóa đơn) — 0..n per project (in practice 1)

Cardinality left at 0..n (no unique on `project_id`): the bill can exist as a
draft before the settlement, and `settlement_id` is nullable. But since a
project has one settlement and `settlement_id` is unique, there is exactly
**one official bill per project**.

| column                | type                  | notes                                                                                 |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| id                    | bigserial PK          |                                                                                       |
| project_id            | FK → project          |                                                                                       |
| settlement_id         | FK → settlement, null | signing the settlement flips its bill to `official`; unique — one bill per settlement |
| status                | text                  | `draft` `official` `sent` `paid` — manual flips; future bank feed auto-flips `paid`   |
| total_amount          | bigint                | VND                                                                                   |
| sent_date / paid_date | date null             |                                                                                       |

### payment_milestone (Đợt thanh toán)

| column     | type            | notes                                                    |
| ---------- | --------------- | -------------------------------------------------------- |
| id         | bigserial PK    |                                                          |
| project_id | FK → project    |                                                          |
| bill_id    | FK → bill, null | null for the deposit (exists before any bill)            |
| type       | text            | `deposit` (= Cọc, stage 3) \| `progress` \| `acceptance` |
| amount     | bigint          | VND                                                      |
| due_date   | date null       |                                                          |
| status     | text            | `not_due` `awaiting_payment` `paid`                      |
| paid_date  | date null       |                                                          |

**`overdue` is derived, never stored**: `due_date < today AND status != 'paid'`.

### crew_role — user-managed sub-module

| column | type         | notes                                                                                              |
| ------ | ------------ | -------------------------------------------------------------------------------------------------- |
| id     | bigserial PK |                                                                                                    |
| name   | text unique  | user-facing, stays Vietnamese: seeded with Thợ chính, Thợ phụ, Nhân viên vệ sinh, Giám sát, Lái xe |

### crew_member

| column          | type                 | notes                                                  |
| --------------- | -------------------- | ------------------------------------------------------ |
| id              | bigserial PK         |                                                        |
| name            | text                 |                                                        |
| phone           | text null **unique** | Zalo mini-app identity — normalized `0…` 10-digit form |
| employment_type | text                 | `permanent` \| `day_hire` (day-hires common)           |
| default_role_id | FK → crew_role, null |                                                        |
| status          | text                 | `working` ⇄ `on_leave` → `left`                        |
| note            | text null            |                                                        |

### assignment (worker ↔ project)

| column              | type                 | notes                           |
| ------------------- | -------------------- | ------------------------------- |
| id                  | bigserial PK         |                                 |
| project_id          | FK → project         |                                 |
| crew_member_id      | FK → crew_member     |                                 |
| role_id             | FK → crew_role, null | overrides member's default role |
| from_date / to_date | date                 | to_date null = open-ended       |
| dispatch_id         | FK → dispatch, null  | set when sent from the phone    |

Overlapping assignments for one member are **allowed** — the app shows a
non-blocking warning, no DB constraint. Stage-4 "Danh sách nhân sự" and the
stage-5 worker list are generated from these rows.

### dispatch (one "Giao việc" from the boss's phone, NestJS only)

| column     | type               | notes                                                        |
| ---------- | ------------------ | ------------------------------------------------------------ |
| id         | serial PK          |                                                              |
| project_id | FK → project, null | null = only a place, "Chờ bổ sung" until the office attaches |
| place      | text, null         | what she typed; one of project_id / place is always set      |
| note       | text, null         | "tầng 5, chiều"                                              |
| work_date  | date               |                                                              |
| until_done | bool               | false = that day only, true = open-ended                     |
| created_by | text, null         | username                                                     |
| created_at | timestamp          |                                                              |

Many-to-many with crew_member (who was sent). Its assignment rows are created
with it, or when a project is attached; deleting it deletes those rows.

### timekeeping_record

| column         | type             | notes                                                               |
| -------------- | ---------------- | ------------------------------------------------------------------- |
| id             | bigserial PK     |                                                                     |
| crew_member_id | FK → crew_member |                                                                     |
| project_id     | FK → project     |                                                                     |
| work_date      | date             |                                                                     |
| hours          | numeric          | raw hours worked that day                                           |
| source         | text             | `manual` \| `zalo_app` — manual is source of truth                  |
| status         | text             | `open` \| `pending` \| `approved` \| `rejected`, default `approved` |
| start_time     | text null        | `"HH:mm"` — zalo_app rows only                                      |
| end_time       | text null        | `"HH:mm"`, null while `open`; before start = overnight              |
| remedy_reason  | text null        | non-null ⟺ đơn bù công — times claimed, not stamped                 |
| flag           | text null        | `over_cap` — clock-out past 16h, hours clamped                      |
| created_at     | timestamptz      | default now()                                                       |
| note           | text null        | the worker's ghi chú                                                |

Unique `(crew_member_id, project_id, work_date, source)` — a manual row and
a zalo_app row may coexist for the same day; conflicts resolved in UI.

`status` defaults to `approved`, so manual rows and the operator's
`POST /timekeeping` upsert behave as they always did. The mini app writes the
other three:

- **`open`** — clocked in (`POST /worker/clock-in`), not yet out. `hours` is 0
  and `end_time` null. Counted nowhere and not decidable, so it is inert until
  closed. One per worker at a time, one per worker+công trình+day.
- **`pending`** — a finished shift (`POST /worker/clock-out`) or an đơn bù công
  (`POST /worker/remedy`), awaiting duyệt. A **stamped** one (clocked in _and_ out,
  `remedy_reason` null) is not remediable: the mini app is refused with a 409 and
  the office corrects it via the manual row in the weekly grid.
- **`rejected`** — the worker may resubmit, which returns it to `pending`. Their
  claimed times apply, but a start the server stamped still survives.

Only `pending` rows can be decided (`POST /timekeeping/:id/decide`); summaries
and the weekly grid count `approved` hours only.

`start_time`/`end_time` are plain text, not `time` — the API's serializer would
render a `time` column as a 1970 ISO timestamp.

Both times on a clocked shift are stamped by the **server** in
`Asia/Ho_Chi_Minh`; the client never sends a time, so a wrong or tampered phone
clock cannot change what is recorded. A clock-out computes hours from the two
stamps' full dates, not from the `"HH:mm"` pair, which is the only way to tell an
8-hour overnight from a shift abandoned for a day — over 16 hours it clamps to 16
and sets `flag = over_cap`. Nothing sweeps an abandoned shift: it stays `open`
until the worker closes it, and the operator sees it on Nhân sự → Chấm công and
(once dated before today) on the dashboard.

`remedy_reason` is the discriminator, not merely a note: a stamped shift and a
claimed one both arrive `pending`, so it is the only thing telling the operator
these times were typed after the fact — and it holds the lý do they decide on. It
is also what makes a row's times the worker's to edit: a `start_time` the server
stamped is preserved through every remedy, so the guarantee above holds even after
an operator rejects a shift and the worker resubmits.

Closing an already-open shift never consults the project's stage. A công trình
closed mid-shift would otherwise leave the worker unable to clock out, unable to
remedy, and — because the one-shift-at-a-time rule is global — unable to log time
on any other project either.

The correction path for a stamped shift is the operator's manual row in the
Chấm công grid, so that cell must stay writable; the input there is the **manual
override field** (empty means no override) and the chip beside it describes the
Zalo row.

### attachment

One generic table for every file in the flow. `s3_key` is the object key in
the attachments bucket; the bytes are uploaded by the browser straight to the
bucket via a presigned PUT, so no file ever passes through the API
(`crm-api-nest/src/common/storage.ts`, `crm-api/app/core/storage.py`).

Owner is a project **or** a crew member — exactly one (CHECK
`attachment_one_owner`). `kind` is the category and decides both the owner and
the ONE link column (if any) that says which record the file documents, so a
panel fetches "the payment proof for this milestone" with
`GET /attachments?payment_milestone_id=…`. Rules: `ATTACHMENT_KINDS` in
`crm-api-nest/src/attachments/attachments.module.ts` / `crm-api/app/models/attachment.py`.
Owners RESTRICT (delete is 409 while files exist); links SET NULL (the file
outlives the row and stays under its owner).

| column               | type                         | notes                                        |
| -------------------- | ---------------------------- | -------------------------------------------- |
| id                   | bigserial PK                 |                                              |
| project_id           | FK → project, null           | owner of every kind except crew ones         |
| crew_member_id       | FK → crew_member, null       | owner of `id_card` / `certificate`           |
| kind                 | text                         | see below                                    |
| quote_id             | FK → quote, null             | `signed_quote`                               |
| contract_id          | FK → contract, null          | `signed_contract`                            |
| payment_milestone_id | FK → payment_milestone, null | `payment_proof` (cọc and every đợt)          |
| bill_id              | FK → bill, null              | `vat_invoice`                                |
| paperwork_item_id    | FK → paperwork_item, null    | `paperwork`                                  |
| s3_key               | text                         | `{projects\|crew}/{id}/{kind}/{uuid}/{name}` |
| note                 | text null                    |                                              |
| created_at           | timestamptz                  |                                              |

| kind                | VN                  | owner   | link                   | stage / screen     |
| ------------------- | ------------------- | ------- | ---------------------- | ------------------ |
| `survey`            | Ảnh khảo sát        | project | —                      | Yêu cầu / khảo sát |
| `signed_quote`      | Báo giá đã xác nhận | project | `quote_id`             | Báo giá            |
| `signed_contract`   | Hợp đồng đã ký      | project | `contract_id`          | Hợp đồng           |
| `payment_proof`     | Chứng từ thanh toán | project | `payment_milestone_id` | Cọc, Quyết toán    |
| `paperwork`         | Hồ sơ giấy tờ       | project | `paperwork_item_id`    | Hồ sơ              |
| `site_log`          | Ảnh thi công        | project | —                      | Thi công           |
| `finish_image`      | Ảnh hoàn công       | project | —                      | Thi công           |
| `defect_image`      | Ảnh lỗi cần sửa     | project | —                      | Nghiệm thu         |
| `acceptance_report` | Biên bản nghiệm thu | project | —                      | Nghiệm thu         |
| `settlement`        | Biên bản quyết toán | project | —                      | Quyết toán         |
| `vat_invoice`       | Hóa đơn VAT         | project | `bill_id`              | Quyết toán         |
| `other`             | Khác                | project | —                      | Giấy tờ tab        |
| `id_card`           | CCCD                | crew    | —                      | Nhân sự            |
| `certificate`       | Chứng chỉ           | crew    | —                      | Nhân sự            |

### project_note

Step-level notes (stage-5 sub-steps, acceptance rework rounds, anything).

| column     | type         | notes                                |
| ---------- | ------------ | ------------------------------------ |
| id         | bigserial PK |                                      |
| project_id | FK → project |                                      |
| tag        | text null    | e.g. `kickoff`, `hoarding`, `rework` |
| body       | text         |                                      |
| created_at | timestamptz  |                                      |

## Glossary (English ↔ Vietnamese)

The single source for `labels.ts`. User-entered content (paperwork names,
crew role names, quote units) is data, stays Vietnamese as typed.

| entity.field                  | English value                                         | Vietnamese label                                                     |
| ----------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------- |
| client.type                   | company / individual                                  | Công ty / Cá nhân                                                    |
| project types                 | (user-managed `project_type` rows, not an enum)       | seeded: Vệ sinh, Thi công, Tháo dỡ                                   |
| project.stage                 | request                                               | Yêu cầu & Khảo sát (Gặp khách)                                       |
|                               | quote                                                 | Báo giá                                                              |
|                               | contract                                              | Hợp đồng                                                             |
|                               | paperwork                                             | Chuẩn bị hồ sơ                                                       |
|                               | execution                                             | Thi công                                                             |
|                               | acceptance                                            | Nghiệm thu                                                           |
|                               | settlement                                            | Quyết toán & Thanh toán                                              |
|                               | closed                                                | Đã đóng                                                              |
| project.status                | active / on_hold / cancelled                          | Đang hoạt động / Hoãn / Hủy                                          |
| project.execution_sub_status  | kickoff / hoarding / works                            | Khởi công / Dựng rào / Thi công                                      |
| project.acceptance_sub_status | request_sent / inspecting / rework / signing / passed | Gửi yêu cầu / Thực hiện Nghiệm thu / Bổ sung / Chờ ký biên bản / Đạt |
| quote.status                  | draft / waiting / deal / on_hold / rejected           | Nháp / Chờ / Chốt / Hoãn / Hủy                                       |
| contract.status               | draft / signed                                        | Nháp / Đã ký                                                         |
| paperwork_item.status         | preparing / submitted / approved                      | Chưa xong / Đã nộp / Đã duyệt                                        |
| settlement.status             | draft / sent / signed                                 | Nháp / Đã gửi / Đã ký                                                |
| bill.status                   | draft / official / sent / paid                        | Nháp / Chính thức / Đã gửi / Đã thanh toán                           |
| payment_milestone.type        | deposit / progress / acceptance                       | Tạm ứng (Cọc) / Theo tiến độ / Khi nghiệm thu                        |
| payment_milestone.status      | not_due / awaiting_payment / paid                     | Chưa đến hạn / Chờ thanh toán / Đã thu                               |
| (derived)                     | overdue                                               | Quá hạn                                                              |
| crew_member.employment_type   | permanent / day_hire                                  | Chính thức / Thời vụ                                                 |
| crew_member.status            | working / on_leave / left                             | Đang làm / Tạm nghỉ / Nghỉ việc                                      |
| timekeeping_record.source     | manual / zalo_app                                     | Thủ công / Zalo app                                                  |
| timekeeping_record.status     | open / pending / approved / rejected                  | Đang làm / Chờ duyệt / Đã duyệt / Từ chối                            |
| timekeeping_record.flag       | over_cap                                              | Quá 16 giờ                                                           |

## Cost module — sketch only (own design session pending)

Not in this schema. When designed, expect roughly:
`cost` (amount, category, date, standalone-capable) +
`cost_allocation` (cost_id, project_id, amount) so one cost can split
across projects or attach to none.

## Cross-entity rules recap (enforced in app/service layer)

1. Quote `deal` (latest version) → stage 3 may begin.
2. `deposit` milestone `paid` + `client_signed_date` set → stage 3 done.
3. All paperwork_items `approved` → execution may start.
4. `acceptance_sub_status = passed` → stage 7 may begin.
5. Settlement `signed` ⇒ its bill `official` + milestones created from it;
   `signed → draft` (correction) reverses it.
6. **All** milestones `paid` and the bill `paid` ⇒ stage `closed`.
7. One settlement per project (`settlement.project_id` unique) — a second
   `POST /settlements` for the same project is a 409, not a new phase.

## Resolved review questions (2026-07-23)

1. Project types → user-managed **tag system** (`project_type` +
   `project_type_tag`), seeded Vệ sinh / Thi công / Tháo dỡ.
2. Quote sends → **per-send log rows** (`quote_send_log`: channel, sent_by,
   follow_up_ref).
3. Contract / bill are **0..n per project** (multiple instances happen in
   practice); one bill per settlement. **Superseded 2026-07-25 for
   settlement: 1:1 with the project** — see the settlement table.
4. Timekeeping records **raw hours**.

## Settlement 1:1 ✅ APPLIED 2026-07-25

Migration `20260725010000_settlement_one_per_project`. Settlements are
financial records, so the migration **never deletes**: it raises an exception
listing any project that already has two (the operator merges them by hand),
then creates the unique index.

- `Settlement.project_id @unique`; `Project.settlement Settlement?`.
- `POST /settlements` → **409** when the project already has one.
- `PATCH /settlements/:id {status:"draft"}` on a signed row = the **unsign**
  correction path (see the settlement table). Refused when money has already
  come in (bill `paid`, or any non-deposit milestone `paid`).
- `crm-web`: stage-7 panel renders a single settlement card with a
  **Sửa lại (bỏ ký)** action; `+ Quyết toán` hides once one exists, and
  `/settlements/new` redirects to the existing one.

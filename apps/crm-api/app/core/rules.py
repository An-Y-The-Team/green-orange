"""Cross-resource business rules: the stage machine, the closed-project lock,
server-assigned document codes and the business calendar date.

The NestJS twin of this file is `crm-api-nest/src/common/{stage,project-lock,
code,business-date}.ts`. Keep the two in step — these rules decide what a công
trình's stage means and when it may still be edited.
"""

from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import get_args
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlmodel import Session, select

from app.models.paperwork import PaperworkItem
from app.models.project import Project, ProjectStage
from app.models.receivable import PaymentMilestone, Settlement

# All business dates are Vietnam calendar dates. A `date` column takes a `date`
# straight through, so unlike the Nest backend there is no UTC-midnight dance
# here — just don't reach for the container's local `date.today()`.
BUSINESS_TZ = ZoneInfo("Asia/Ho_Chi_Minh")

# The 8 lifecycle stages, in order — read straight off the type crm-web's
# payloads are validated against (app/models/project.py). "survey" was merged
# into "request": the appointment IS the survey visit, and `visit_date` marks
# where inside the stage we are.
STAGE_ORDER: tuple[str, ...] = get_args(ProjectStage)

CLOSED_PROJECT_MESSAGE = (
    "project is closed — reopen it (stage: settlement) before editing"
)


def business_today() -> date:
    """Today's date on the Vietnam business calendar."""
    return datetime.now(BUSINESS_TZ).date()


def business_day_range(day: date) -> tuple[datetime, datetime]:
    """Half-open [start, next) in UTC covering one Vietnam calendar day.

    For filtering a TIMESTAMP column (`appointment_at`) by a local date. Vietnam
    has no DST, so the day is exactly [+07:00 midnight, +1 day). Comparing UTC
    date prefixes instead is the bug this exists to prevent: an appointment at
    06:30 ICT is stored 23:30Z on the PREVIOUS UTC day. Twin of
    `businessDayRange` in crm-api-nest/src/common/business-date.ts.
    """
    start = datetime.combine(day, datetime.min.time(), tzinfo=BUSINESS_TZ)
    return start.astimezone(UTC), (start + timedelta(days=1)).astimezone(UTC)


def should_advance(current: str, target: str) -> bool:
    """Forward-only, and never out of a closed project."""
    if current == "closed":
        return False
    return STAGE_ORDER.index(target) > STAGE_ORDER.index(current)


def advance_stage(session: Session, project_id: int | None, target: str) -> None:
    """Auto-advance: doing the work bumps the stage (`stage = max(stage, target)`).

    Safe to call opportunistically after writing an artifact — a no-op when
    `project_id` is None (standalone quote/contract) or the project is already
    at or past `target`. Does NOT commit: the calling route commits once, so
    the artifact and the stage move land together or not at all.
    """
    if project_id is None:
        return
    project = session.get(Project, project_id)
    if project is None or not should_advance(project.stage, target):
        return
    project.stage = target
    session.add(project)


def paperwork_ready(items: Iterable[PaperworkItem], deposit_paid: bool) -> bool:
    """Stage-4 exit: every hồ sơ item needed for Thi công is approved AND the
    cọc is in. Items tagged for a later stage (`needed_for` acceptance /
    settlement) don't count, and an empty checklist proves nothing.
    Twin of `paperworkReady` in crm-api-nest/src/common/stage.ts.
    """
    needed = [i for i in items if i.needed_for == "execution"]
    return deposit_paid and bool(needed) and all(i.status == "approved" for i in needed)


def fully_paid(
    settlement_status: str | None,
    bill_status: str | None,
    milestones: Iterable[PaymentMilestone],
) -> bool:
    """Stage-7 exit: the signed settlement's bill is paid, or every đợt on it is."""
    if settlement_status != "signed":
        return False
    if bill_status == "paid":
        return True
    statuses = [m.status for m in milestones]
    return bool(statuses) and all(s == "paid" for s in statuses)


def advance_if_paperwork_ready(session: Session, project_id: int) -> None:
    """After a hồ sơ item is approved/retagged/deleted or the cọc is recorded."""
    items = session.exec(
        select(PaperworkItem).where(PaperworkItem.project_id == project_id)
    ).all()
    deposit = session.exec(
        select(PaymentMilestone).where(
            PaymentMilestone.project_id == project_id,
            PaymentMilestone.type == "deposit",
            PaymentMilestone.status == "paid",
        )
    ).first()
    if paperwork_ready(items, deposit is not None):
        advance_stage(session, project_id, "execution")


def close_if_fully_paid(session: Session, project_id: int) -> None:
    """After a đợt is paid, a bill is marked paid, or the settlement is signed.

    Closing locks the project, so the money is made consistent in the same unit
    of work: the bill flips to paid (all đợt in), or the bill's open đợt flip
    to paid (bill marked paid) — otherwise they would sit open, uneditable and
    counted as overdue. Does NOT commit; the calling route does, once.
    """
    settlement = session.exec(
        select(Settlement).where(Settlement.project_id == project_id)
    ).first()
    bill = settlement.bill if settlement else None
    # Queried, not `bill.milestones`: the caller's writes are still pending
    # (one commit per request), and autoflush makes a query see them where a
    # relationship collection loaded earlier would not.
    milestones = (
        session.exec(
            select(PaymentMilestone).where(PaymentMilestone.bill_id == bill.id)
        ).all()
        if bill
        else []
    )
    if not fully_paid(
        settlement.status if settlement else None,
        bill.status if bill else None,
        milestones,
    ):
        return
    if bill is not None:
        today = business_today()
        if bill.status != "paid":
            bill.status = "paid"
            bill.paid_date = today
            session.add(bill)
        for milestone in milestones:
            if milestone.status != "paid":
                milestone.status = "paid"
                milestone.paid_date = today
                session.add(milestone)
    advance_stage(session, project_id, "closed")


def assert_project_open(session: Session, project_id: int | None) -> None:
    """Reject mutations on a closed project (its entities included).

    Exempt: ProjectNote, and the reopen transition (closed → settlement), which
    the projects route handles itself.
    """
    if project_id is None:
        return  # standalone quote/contract — nothing to lock
    project = session.get(Project, project_id)
    if project is not None and project.stage == "closed":
        raise HTTPException(status.HTTP_409_CONFLICT, CLOSED_PROJECT_MESSAGE)


# ── Document codes ──────────────────────────────────────────────────────────
# `tests/test_codes.py` is the spec.


def format_code(prefix: str, year: int, sequence: int) -> str:
    """`("CT", 2026, 1)` → `"CT-2026-001"`. The only place the wire format
    lives — a code that is read back by `parse_sequence` must be written here.
    """
    return f"{prefix}-{year}-{sequence:03d}"


def parse_sequence(code: str, prefix: str, year: int) -> int | None:
    """The sequence number out of `code`, but only when it belongs to this
    prefix AND this year — otherwise `None`.

    `None` is also the answer for anything unparsable. Rows are edited by hand
    and codes predate this function, so junk must not raise: a bad row somewhere
    in the table cannot be allowed to block creating a new công trình.
    """
    expected_prefix = f"{prefix}-{year}-"
    if not code.startswith(expected_prefix):
        return None

    suffix = code.removeprefix(expected_prefix)
    if not suffix.isdecimal():
        return None
    return int(suffix)


def next_sequence(existing_codes: Iterable[str], prefix: str, year: int) -> int:
    """The next number for this prefix in this year, given every code already
    issued. `1` when the year has none yet — that is how January restarts.

    The sequence is based on the highest code currently stored. If the highest
    code is deleted, that tail number can be reused because there is no issuance
    ledger to distinguish it from a number that was never issued. Lower gaps are
    not filled: the next value remains one greater than the current maximum.
    """
    sequences = [
        seq
        for code in existing_codes
        if (seq := parse_sequence(code, prefix, year)) is not None
    ]
    return max(sequences, default=0) + 1


def next_code(
    session: Session, model: type, prefix: str, year: int | None = None
) -> str:
    """Server-assigned document code for the real code families: CT-2026-001,
    HD-2026-004.

    ponytail: sequence allocation is based on existing codes and is not
    race-safe. Concurrent creates can calculate the same code; the unique
    code constraint makes the loser fail with an integrity conflict, which
    the API maps to 409. A transactional/retry-based allocator is deferred.
    Keep this behavior aligned with crm-api-nest/src/common/code.ts.

    `year` is only for backfill: an imported job is numbered in its own year.
    """
    year = year or business_today().year
    existing = session.exec(
        select(model.code).where(model.code.startswith(f"{prefix}-{year}-"))
    ).all()
    return format_code(prefix, year, next_sequence(existing, prefix, year))


def assert_step(order: tuple[str, ...], current: str, target: str) -> None:
    """One step forward along a status chain, nothing else."""
    if order.index(target) != order.index(current) + 1:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Invalid status transition: {current} → {target}",
        )

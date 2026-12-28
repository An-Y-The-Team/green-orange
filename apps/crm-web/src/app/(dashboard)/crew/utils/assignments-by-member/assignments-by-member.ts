import type { Assignment } from "../../types";

/**
 * One row per person on a công trình, from their first day to their last. The
 * boss's phone sends people day by day, so three days on one site are three
 * phân công: that is one name on a list, not a double booking.
 */
export function assignmentsByMember(assignments: Assignment[]): {
  rows: Assignment[];
  /** Somebody is on the same day twice. */
  doubleBooked: boolean;
} {
  const byMember = new Map<number, Assignment>();
  let doubleBooked = false;
  const byStart = [...assignments].sort((a, b) =>
    a.from_date.localeCompare(b.from_date)
  );
  for (const next of byStart) {
    const row = byMember.get(next.crew_member_id);
    if (!row) {
      byMember.set(next.crew_member_id, { ...next });
      continue;
    }
    if (!row.to_date || next.from_date <= row.to_date) doubleBooked = true;
    if (!next.to_date || (row.to_date && next.to_date > row.to_date))
      row.to_date = row.to_date && next.to_date;
    row.role = next.role ?? row.role;
  }
  return { rows: [...byMember.values()], doubleBooked };
}

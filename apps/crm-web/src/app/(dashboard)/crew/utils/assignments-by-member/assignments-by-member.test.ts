import { expect, test } from "vitest";

import { assignmentsByMember } from "./assignments-by-member";

const row = (crew_member_id: number, from_date: string, to_date?: string) => ({
  id: Math.random(),
  project_id: 1,
  crew_member_id,
  from_date,
  to_date: to_date ?? null,
});

test("sent day by day: one name, no double booking", () => {
  const { rows, doubleBooked } = assignmentsByMember([
    row(1, "2026-12-30", "2026-12-30"),
    row(1, "2026-12-28", "2026-12-28"),
    row(2, "2026-12-28", "2026-12-28"),
    row(1, "2026-12-29", "2026-12-29"),
  ]);
  expect(doubleBooked).toBe(false);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    crew_member_id: 1,
    from_date: "2026-12-28",
    to_date: "2026-12-30",
  });
});

test("the same day twice is a double booking, open-ended included", () => {
  const open = assignmentsByMember([
    row(1, "2026-12-01"),
    row(1, "2026-12-28", "2026-12-28"),
  ]);
  expect(open.doubleBooked).toBe(true);
  expect(open.rows[0].to_date).toBeNull();

  const long = assignmentsByMember([
    row(1, "2026-12-01", "2026-12-31"),
    row(1, "2026-12-05", "2026-12-05"),
    row(1, "2026-12-20", "2026-12-20"),
  ]);
  expect(long.doubleBooked).toBe(true);
  expect(long.rows[0].to_date).toBe("2026-12-31");
});

// The board's grouping rules and the "already on that site" skip, without a DB.
// The routes themselves run against Postgres in crm-web's e2e/boss-dispatch.spec.ts.
import { describe, expect, test } from "bun:test";

import { Presence, buildBoard } from "./board";
import {
  DispatchesController,
  createDispatchAssignments,
} from "./dispatches.module";

const site = (id: number) => ({ id, code: `CT-${id}`, name: `Site ${id}` });
const HIEU = { id: 1, name: "Hiếu" };
const NAM = { id: 2, name: "Nam" };
const shift = (status: string, start: string, end: string | null = null) => ({
  status,
  start_time: start,
  end_time: end,
});

describe("buildBoard", () => {
  test("assigned but not clocked in is not_yet", () => {
    const [row] = buildBoard(
      [{ project: site(1), crew_member: HIEU, dispatch_id: null }],
      []
    );
    expect(row.crew).toEqual([
      { ...HIEU, presence: Presence.NOT_YET, start_time: null, end_time: null },
    ]);
  });

  test("a clock-in replaces not_yet, and shows a worker nobody assigned", () => {
    const [row] = buildBoard(
      [{ project: site(1), crew_member: HIEU, dispatch_id: null }],
      [
        { project: site(1), crew_member: HIEU, ...shift("open", "07:30") },
        {
          project: site(1),
          crew_member: NAM,
          ...shift("pending", "07:00", "11:00"),
        },
      ]
    );
    expect(row.crew.map((c) => [c.name, c.presence])).toEqual([
      ["Hiếu", Presence.ON_SITE],
      ["Nam", Presence.DONE],
    ]);
  });

  test("an open shift wins over a finished row the same day", () => {
    const [row] = buildBoard(
      [],
      [
        { project: site(1), crew_member: HIEU, ...shift("open", "13:00") },
        {
          project: site(1),
          crew_member: HIEU,
          ...shift("approved", "07:00", "11:00"),
        },
      ]
    );
    expect(row.crew).toHaveLength(1);
    expect(row.crew[0].presence).toBe(Presence.ON_SITE);
  });

  test("two assignments on one site list the person once", () => {
    const rows = buildBoard(
      [
        { project: site(1), crew_member: HIEU, dispatch_id: null },
        { project: site(1), crew_member: HIEU, dispatch_id: 9 },
      ],
      []
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].crew).toHaveLength(1);
  });

  test("sites from the phone or with a clock-in come before the rest", () => {
    const rows = buildBoard(
      [
        { project: site(1), crew_member: HIEU, dispatch_id: null },
        { project: site(2), crew_member: HIEU, dispatch_id: 9 },
      ],
      [{ project: site(3), crew_member: NAM, ...shift("open", "07:30") }]
    );
    expect(rows.map((r) => r.project.id)).toEqual([2, 3, 1]);
  });
});

describe("createDispatchAssignments", () => {
  const run = async (until_done: boolean, covered: number[]) => {
    const calls: { where?: unknown; data?: unknown } = {};
    const work_date = new Date("2026-12-28T00:00:00.000Z");
    await createDispatchAssignments(
      {
        assignment: {
          findMany: async ({ where }: { where: unknown }) => {
            calls.where = where;
            return covered.map((crew_member_id) => ({ crew_member_id }));
          },
          createMany: async ({ data }: { data: unknown }) => {
            calls.data = data;
          },
        },
      } as unknown as Parameters<typeof createDispatchAssignments>[0],
      { id: 9, project_id: 5, work_date, until_done, crew: [HIEU, NAM] }
    );
    return { ...calls, work_date };
  };

  test("one day: to_date is the same day, and covered people are skipped", async () => {
    const { data, work_date } = await run(false, [HIEU.id]);
    expect(data).toEqual([
      {
        project_id: 5,
        crew_member_id: NAM.id,
        from_date: work_date,
        to_date: work_date,
        dispatch_id: 9,
      },
    ]);
  });

  test("until done: open-ended, and only an open-ended row covers it", async () => {
    const { data, where } = await run(true, []);
    expect(data).toMatchObject([{ to_date: null }, { to_date: null }]);
    expect(where).toMatchObject({ OR: [{ to_date: null }] });
  });
});

describe("POST /dispatches", () => {
  const controller = new DispatchesController({} as never);
  const base = { crew_member_ids: [1], work_date: "2026-12-28" };
  test("needs exactly one of project_id and place", async () => {
    await expect(controller.create(base)).rejects.toThrow(/either/);
    await expect(
      controller.create({ ...base, project_id: 1, place: "Vincom" })
    ).rejects.toThrow(/either/);
  });
});

import { describe, expect, it } from "vitest";

import type { Dispatch } from "../../types";
import { dispatchMessage } from "./dispatch-message";

const TODAY = "2026-12-31";
const dispatch: Dispatch = {
  id: 1,
  project_id: 5,
  place: null,
  note: "tầng 5, chiều",
  work_date: TODAY,
  until_done: false,
  created_by: null,
  created_at: "2026-12-31T01:00:00.000Z",
  project: {
    id: 5,
    code: "CT-2026-005",
    name: "Vệ sinh kính",
    location: { name: "Vincom Đồng Khởi", address: "72 Lê Thánh Tôn" },
  },
  crew: [
    { id: 1, name: "Hiếu" },
    { id: 2, name: "Nam" },
  ],
};
const message = (over: Partial<Dispatch> = {}) =>
  dispatchMessage({ dispatch: { ...dispatch, ...over }, today: TODAY });

describe("dispatchMessage", () => {
  it("names people, building, note and day", () => {
    expect(message()).toBe(
      "Hiếu, Nam: Vincom Đồng Khởi, tầng 5, chiều. Làm hôm nay 31/12."
    );
  });
  it("tomorrow crosses the year, and no note leaves no stray comma", () => {
    expect(message({ work_date: "2027-01-01", note: null })).toBe(
      "Hiếu, Nam: Vincom Đồng Khởi. Làm ngày mai 01/01."
    );
  });
  it("another day is named by its weekday; until done says 'từ'", () => {
    expect(message({ work_date: "2027-01-04", until_done: true })).toContain(
      "Làm từ thứ 2 04/01."
    );
  });
  it("uses the typed place when no công trình is attached", () => {
    expect(message({ project: null, place: "Quán cà phê Q3" })).toContain(
      "Nam: Quán cà phê Q3,"
    );
  });
  it("a placeholder địa điểm falls back to the công trình name", () => {
    expect(
      message({
        project: {
          ...dispatch.project!,
          location: { name: "Mặc định", address: "25 Lê Lợi" },
        },
      })
    ).toContain("Nam: Vệ sinh kính,");
  });
});

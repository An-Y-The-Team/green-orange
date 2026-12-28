import { expect, test } from "vitest";

import type { SentenceReading } from "../../types";
import { readingChecks } from "./reading-checks";

const crew = [
  { id: 1, name: "Trần Văn Nam" },
  { id: 2, name: "Lê Hoàng Nam" },
];
const reading: SentenceReading = {
  people: [{ text: "Nam", options: [1], certain: true }],
  place: { text: "Vincom", options: [10] },
  many_places: false,
  day: { text: "mai", date: "2026-12-29" },
  until_done: false,
  note: "",
  unknown: [],
};
const checks = (over: Partial<SentenceReading>) =>
  readingChecks({ reading: { ...reading, ...over }, crew });

test("everything read: only the site is left to tap", () => {
  expect(checks({})).toEqual(["Nơi làm: bấm chọn đúng nơi ở mục 1."]);
});

test("whatever was not filled in is said", () => {
  const lines = checks({
    people: [
      { text: "Nam", options: [1, 2], certain: false },
      { text: "nam", options: [1], certain: false },
    ],
    day: { text: "mai, mốt", date: null },
    unknown: ["2 đứa"],
  }).join("\n");
  expect(lines).toContain("có 2 người tên này (Trần Văn Nam, Lê Hoàng Nam)");
  expect(lines).toContain("có phải Trần Văn Nam đi không?");
  expect(lines).toContain("“mai, mốt”: chưa rõ ngày nào");
  expect(lines).toContain("Chưa hiểu: “2 đứa”.");
});

test("an empty reading asks for all three", () => {
  expect(checks({ people: [], place: null, day: null })).toHaveLength(3);
});

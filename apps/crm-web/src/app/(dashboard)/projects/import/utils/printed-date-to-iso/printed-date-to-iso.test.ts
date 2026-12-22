import { expect, test } from "vitest";

import { printedDateToISO } from "./printed-date-to-iso";

test("day first, in every spelling a real workbook has used", () => {
  expect(printedDateToISO("15/07/2026")).toBe("2026-07-15");
  expect(printedDateToISO("5/7/2026")).toBe("2026-07-05");
  expect(printedDateToISO("/ Date: 15/07/2026")).toBe("2026-07-15");
  expect(printedDateToISO("15/.07/2026")).toBe("2026-07-15");
  expect(printedDateToISO("29/02/2024")).toBe("2024-02-29");
});

test("blank, impossible and future dates are dropped, never guessed", () => {
  for (const printed of [
    undefined,
    "",
    "/        /",
    "15/072026",
    "07/15/2026", // month 15: not silently read as American
    "31/02/2026",
    "15/07/2062",
  ])
    expect(printedDateToISO(printed)).toBeUndefined();
});

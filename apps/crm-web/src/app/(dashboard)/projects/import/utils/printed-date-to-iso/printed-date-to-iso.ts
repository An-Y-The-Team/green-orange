import { todayISO } from "@/utils/today-iso/today-iso";

/**
 * The workbook's "Ngày" as printed → `YYYY-MM-DD`. Real files also hold
 * "/ Date: 15/07/2026" and "15/.07/2026", so the date is looked for inside the
 * text. Blank, impossible or future (a typo) → undefined: the import then
 * behaves as if the file had no date, and the printed text stays on the note.
 */
export function printedDateToISO(
  printed: string | undefined
): string | undefined {
  const m = /(\d{1,2})\D{1,3}(\d{1,2})\D{1,3}(\d{4})(?!\d)/.exec(printed ?? "");
  if (!m) return undefined;
  const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // 31/02 rolls over to March: the round trip catches it.
  const real =
    !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return real && iso <= todayISO() ? iso : undefined;
}

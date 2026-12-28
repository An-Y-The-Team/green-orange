import { apiFetchDetail } from "@/utils/http/http";
import { todayISO } from "@/utils/today-iso/today-iso";

import type { FieldBoard } from "./types";

// apiFetchDetail, because its `undefined` means exactly "404": a backend without
// these routes (the Python one, or an API deployed after the web) then shows an
// empty panel instead of taking all of /field down.

/** GET /dispatches/board: today's sites and people, plus what still waits. */
export async function getFieldBoard(): Promise<FieldBoard> {
  const board = await apiFetchDetail<FieldBoard>("/dispatches/board");
  return board ?? { today_date: todayISO(), sites: [], waiting: [] };
}

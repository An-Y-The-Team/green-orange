import { addDays } from "@/utils/add-days/add-days";

import type { Dispatch } from "../../types";
import { dispatchSiteName } from "../site-name/site-name";

const WEEKDAYS = [
  "chủ nhật",
  "thứ 2",
  "thứ 3",
  "thứ 4",
  "thứ 5",
  "thứ 6",
  "thứ 7",
];

/** "hôm nay 28/12", "ngày mai 29/12", "thứ 4 30/12". */
export function dayPhrase({ date, today }: { date: string; today: string }) {
  const [, month, day] = date.split("-");
  const name =
    date === today
      ? "hôm nay"
      : date === addDays(today, 1)
        ? "ngày mai"
        : WEEKDAYS[new Date(`${date}T00:00:00`).getDay()];
  return `${name} ${day}/${month}`;
}

/**
 * The line she used to type into the Zalo group herself:
 * "Hiếu, Nam: Vincom Đồng Khởi, tầng 5. Làm hôm nay 28/12."
 * The date is always written out, for whoever reads the group a day late.
 */
export function dispatchMessage({
  dispatch,
  today,
}: {
  dispatch: Dispatch;
  today: string;
}) {
  const names = dispatch.crew.map((c) => c.name).join(", ");
  const where = [dispatchSiteName(dispatch), dispatch.note]
    .filter(Boolean)
    .join(", ");
  const day = dayPhrase({ date: dispatch.work_date, today });
  return `${names}: ${where}. Làm ${dispatch.until_done ? "từ " : ""}${day}.`;
}

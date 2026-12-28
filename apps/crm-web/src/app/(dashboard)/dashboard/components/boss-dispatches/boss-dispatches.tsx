import Link from "next/link";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@yan/ui/components/card";

import type { Dispatch } from "@/app/(field)/dispatch/types";
import { dispatchSiteName } from "@/app/(field)/dispatch/utils/site-name/site-name";
import { formatDate } from "@/utils/format-date/format-date";

import { WaitingDispatch } from "./components/waiting-dispatch/waiting-dispatch";

/**
 * "Sếp vừa giao": what the boss sent from her phone. The ones with only a typed
 * place come first, because workers cannot see those until somebody here
 * attaches a công trình. Renders nothing when there is nothing to say.
 */
export function BossDispatches({ dispatches }: { dispatches: Dispatch[] }) {
  if (dispatches.length === 0) return null;
  const waiting = dispatches.filter((d) => d?.project_id === null);
  const done = dispatches.filter((d) => d?.project_id !== null);

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Sếp vừa giao</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {waiting.map((d) => (
          <WaitingDispatch key={d.id} dispatch={d} />
        ))}
        {done.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {done.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between gap-4"
              >
                <Link
                  href={`/projects/${d.project_id}`}
                  className="hover:underline"
                >
                  <span className="font-medium">
                    {d.crew.map((c) => c.name).join(", ")}
                  </span>{" "}
                  · {dispatchSiteName(d)}
                  {d.note ? ` (${d.note})` : null}
                </Link>
                <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {d.until_done ? "từ " : null}
                  {formatDate(d.work_date)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

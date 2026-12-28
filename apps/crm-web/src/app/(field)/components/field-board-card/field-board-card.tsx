import { UserPlus } from "lucide-react";
import Link from "next/link";

import { Badge } from "@yan/ui/components/badge";
import { Button } from "@yan/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@yan/ui/components/card";

import { EmptyState } from "@/components/empty-state/empty-state";
import { PRESENCES, WAITING_DISPATCH_LABEL } from "@/constants/labels";
import { labelOf } from "@/utils/label-of/label-of";

import { Presence } from "../../dispatch/enums";
import type { BoardPerson, FieldBoard } from "../../dispatch/types";
import { dayPhrase } from "../../dispatch/utils/dispatch-message/dispatch-message";
import { siteName } from "../../dispatch/utils/site-name/site-name";
import { FieldRow } from "../field-row/field-row";

/** "Đang làm từ 07:30", "Đã về 17:00". A hand-entered day has no clock times. */
function presenceText(person: BoardPerson) {
  const { label } = labelOf(PRESENCES, person.presence);
  if (person.presence === Presence.ON_SITE && person.start_time)
    return `${label} từ ${person.start_time}`;
  if (person.presence === Presence.DONE && person.end_time)
    return `${label} ${person.end_time}`;
  return label;
}

/** The boss's first screen: every site today, who is there, who has clocked in. */
export function FieldBoardCard({ board }: { board: FieldBoard }) {
  const { sites, waiting, today_date: today } = board;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Hôm nay ai ở đâu</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          className="h-12 w-full text-base"
          size="lg"
          render={
            <Link href="/field/assign">
              <UserPlus />
              Giao việc
            </Link>
          }
        />
        {sites.length === 0 && waiting.length === 0 ? (
          <EmptyState message="Hôm nay chưa giao ai đi đâu." />
        ) : null}

        {waiting.map((dispatch) => (
          <FieldRow key={`waiting-${dispatch.id}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium">{dispatch.place}</span>
              <Badge variant={WAITING_DISPATCH_LABEL.variant}>
                {WAITING_DISPATCH_LABEL.label}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {dispatch.crew.map((c) => c.name).join(", ")} ·{" "}
              {dayPhrase({ date: dispatch.work_date, today })}
            </p>
          </FieldRow>
        ))}

        {sites.map(({ project, crew }) => (
          <FieldRow key={project.id}>
            <Link href={`/projects/${project.id}`} className="block">
              <span className="font-medium">{siteName(project)}</span>
              {siteName(project) === project.name ? null : (
                <span className="block text-sm text-muted-foreground">
                  {project.name}
                </span>
              )}
            </Link>
            <ul className="space-y-2 text-sm">
              {crew.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span>{person.name}</span>
                  <Badge variant={labelOf(PRESENCES, person.presence).variant}>
                    {presenceText(person)}
                  </Badge>
                </li>
              ))}
            </ul>
          </FieldRow>
        ))}
      </CardContent>
    </Card>
  );
}

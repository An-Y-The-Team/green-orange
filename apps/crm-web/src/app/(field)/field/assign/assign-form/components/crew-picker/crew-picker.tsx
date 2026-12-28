import { Check } from "lucide-react";

import { Button } from "@yan/ui/components/button";

import type { CrewMemberRef } from "@/app/(dashboard)/crew/types";
import { EmptyState } from "@/components/empty-state/empty-state";

/**
 * One tap per person. Somebody already on another site today stays tappable
 * (two sites in a day is normal), the site is just written under the name.
 */
export function CrewPicker({
  crew,
  selected,
  whereabouts,
  onToggle,
}: {
  crew: CrewMemberRef[];
  selected: number[];
  whereabouts: Record<number, string>;
  onToggle: (id: number) => void;
}) {
  if (crew.length === 0)
    return <EmptyState message="Chưa có nhân sự nào đang làm." />;

  return (
    <div role="group" aria-label="Người đi" className="grid grid-cols-2 gap-2">
      {crew.map((person) => {
        const on = selected.includes(person.id);
        return (
          <Button
            key={person.id}
            variant={on ? "default" : "outline"}
            aria-pressed={on}
            className="h-auto min-h-12 justify-between gap-2 py-2 text-left text-base whitespace-normal"
            onClick={() => onToggle(person.id)}
          >
            <span className="min-w-0">
              {person.name}
              {whereabouts[person.id] ? (
                <span className="block text-xs font-normal opacity-80">
                  Hôm nay: {whereabouts[person.id]}
                </span>
              ) : null}
            </span>
            {on ? <Check /> : null}
          </Button>
        );
      })}
    </div>
  );
}

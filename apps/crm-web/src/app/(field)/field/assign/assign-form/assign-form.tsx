"use client";

import { type ReactNode, useActionState, useState, useTransition } from "react";

import { useServerAction } from "@yan/shared/hooks/use-server-actions";
import { Button } from "@yan/ui/components/button";
import { Card, CardContent } from "@yan/ui/components/card";
import { Input } from "@yan/ui/components/input";

import type { CrewMemberRef } from "@/app/(dashboard)/crew/types";
import { FieldLabel } from "@/components/form-bits/form-bits";
import {
  ACTION_TOAST_TITLES,
  INITIAL_ACTION_STATE,
} from "@/constants/server-action";
import { addDays } from "@/utils/add-days/add-days";
import { todayISO } from "@/utils/today-iso/today-iso";

import { createDispatch } from "../../../dispatch/actions/dispatches";
import { DayChoice } from "../../../dispatch/enums";
import type { Dispatch, SiteOption } from "../../../dispatch/types";
import { CrewPicker } from "./components/crew-picker/crew-picker";
import { DayPicker } from "./components/day-picker/day-picker";
import { SentCard } from "./components/sent-card/sent-card";
import {
  SitePicker,
  type SiteValue,
} from "./components/site-picker/site-picker";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="font-semibold">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

/** Three taps and a button: where, who, which day. */
export function AssignForm({
  sites,
  crew,
  whereabouts,
}: {
  sites: SiteOption[];
  crew: CrewMemberRef[];
  /** crew member id → the site they are on today. */
  whereabouts: Record<number, string>;
}) {
  const [site, setSite] = useState<SiteValue | null>(null);
  const [crewIds, setCrewIds] = useState<number[]>([]);
  const [day, setDay] = useState(DayChoice.TODAY);
  const [otherDate, setOtherDate] = useState("");
  const [untilDone, setUntilDone] = useState(false);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<Dispatch | null>(null);

  const [state, formAction] = useActionState(
    createDispatch,
    INITIAL_ACTION_STATE
  );
  const [isPending, startTransition] = useTransition();
  useServerAction<Dispatch>(state, isPending, {
    ...ACTION_TOAST_TITLES,
    silent: true, // the sent card says it, with the next thing to do
    onSuccess: (data) => setSent(data ?? null),
  });

  const handleToggleCrew = (id: number) =>
    setCrewIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );

  // "Hôm nay" is read here, on her phone at the moment she taps, not when the
  // page was rendered: the server may be in UTC and the page may be hours old.
  const handleSubmit = () => {
    if (!site) return;
    const today = todayISO();
    const work_date = {
      [DayChoice.TODAY]: today,
      [DayChoice.TOMORROW]: addDays(today, 1),
      [DayChoice.OTHER]: otherDate,
    }[day];
    startTransition(() =>
      formAction({
        project_id: site.id,
        place: site.id ? undefined : site.name,
        crew_member_ids: crewIds,
        work_date,
        until_done: untilDone,
        note: note || undefined,
      })
    );
  };

  // Keep the day: the next site she assigns is nearly always for the same one.
  const handleAgain = () => {
    setSent(null);
    setSite(null);
    setCrewIds([]);
    setNote("");
    window.scrollTo({ top: 0 });
  };

  if (sent) return <SentCard dispatch={sent} onAgain={handleAgain} />;

  const missing = !site
    ? "Chọn nơi làm"
    : crewIds.length === 0
      ? "Chọn người đi"
      : day === DayChoice.OTHER && !otherDate
        ? "Chọn ngày"
        : null;

  return (
    <div className="space-y-4">
      <Section title="1. Làm ở đâu?">
        <SitePicker sites={sites} value={site} onChange={setSite} />
      </Section>
      <Section title="2. Ai đi?">
        <CrewPicker
          crew={crew}
          selected={crewIds}
          whereabouts={whereabouts}
          onToggle={handleToggleCrew}
        />
      </Section>
      <Section title="3. Ngày nào?">
        <DayPicker
          day={day}
          onDayChange={setDay}
          otherDate={otherDate}
          onOtherDateChange={setOtherDate}
          untilDone={untilDone}
          onUntilDoneChange={setUntilDone}
        />
        <div className="space-y-1">
          <FieldLabel htmlFor="dispatch-note">
            Ghi thêm (không bắt buộc)
          </FieldLabel>
          <Input
            id="dispatch-note"
            className="h-11"
            maxLength={200}
            placeholder="Tầng 5, buổi chiều"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </Section>
      <Button
        className="h-12 w-full text-base"
        size="lg"
        disabled={isPending || missing !== null}
        onClick={handleSubmit}
      >
        {isPending ? "Đang giao…" : (missing ?? `Giao ${crewIds.length} người`)}
      </Button>
    </div>
  );
}

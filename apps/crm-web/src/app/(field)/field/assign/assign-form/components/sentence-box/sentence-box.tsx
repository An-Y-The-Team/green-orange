"use client";

import { useActionState, useState, useTransition } from "react";

import { useServerAction } from "@yan/shared/hooks/use-server-actions";
import { Badge } from "@yan/ui/components/badge";
import { Button } from "@yan/ui/components/button";
import { Textarea } from "@yan/ui/components/textarea";

import {
  ACTION_TOAST_TITLES,
  INITIAL_ACTION_STATE,
} from "@/constants/server-action";
import { todayISO } from "@/utils/today-iso/today-iso";

import { readSentence } from "../../../../../dispatch/actions/dispatches";
import type { SentenceReading } from "../../../../../dispatch/types";

/** Typed, or spoken with the iPhone keyboard's own microphone. */
export function SentenceBox({
  checks,
  onRead,
}: {
  /** What the last sentence left for her to settle. */
  checks: string[];
  onRead: (reading: SentenceReading) => void;
}) {
  const [text, setText] = useState("");
  const [state, formAction] = useActionState(
    readSentence,
    INITIAL_ACTION_STATE
  );
  const [isPending, startTransition] = useTransition();
  useServerAction<SentenceReading>(state, isPending, {
    ...ACTION_TOAST_TITLES,
    silent: true, // the filled form and the list below say it
    onSuccess: (data) => data && onRead(data),
  });

  const handleRead = () =>
    startTransition(() => formAction({ text, today: todayISO() }));

  return (
    <div className="space-y-3">
      <Textarea
        aria-label="Nói hoặc gõ một câu"
        className="text-base md:text-base"
        maxLength={200}
        placeholder="Hiếu với Nam qua Vincom Đồng Khởi chiều nay"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button
        variant="outline"
        className="h-11 w-full text-base"
        disabled={isPending || !text.trim()}
        onClick={handleRead}
      >
        {isPending ? "Đang đọc…" : "Điền vào bên dưới"}
      </Button>
      <div role="status">
        {checks.length > 0 ? (
          <div className="space-y-2">
            <Badge variant="warning">Kiểm tra lại</Badge>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {checks.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

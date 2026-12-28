"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";

import { useServerAction } from "@yan/shared/hooks/use-server-actions";
import { Badge } from "@yan/ui/components/badge";
import { Button } from "@yan/ui/components/button";

import {
  deleteDispatch,
  resolveDispatch,
} from "@/app/(field)/dispatch/actions/dispatches";
import type { Dispatch } from "@/app/(field)/dispatch/types";
import { ConfirmAction } from "@/components/confirm-action/confirm-action";
import { EntityCombobox } from "@/components/entity-combobox/entity-combobox";
import { FieldLabel } from "@/components/form-bits/form-bits";
import { WAITING_DISPATCH_LABEL } from "@/constants/labels";
import {
  ACTION_TOAST_TITLES,
  INITIAL_ACTION_STATE,
} from "@/constants/server-action";
import { formatDate } from "@/utils/format-date/format-date";

/** A place the boss typed: pick the công trình it means, or open a new one. */
export function WaitingDispatch({ dispatch }: { dispatch: Dispatch }) {
  const [projectId, setProjectId] = useState<number | null>(null);
  const [resolveState, resolveAction] = useActionState(
    resolveDispatch.bind(null, dispatch.id),
    INITIAL_ACTION_STATE
  );
  const [removeState, removeAction] = useActionState(
    deleteDispatch.bind(null, dispatch.id, null),
    INITIAL_ACTION_STATE
  );
  const [isResolving, startResolve] = useTransition();
  const [isRemoving, startRemove] = useTransition();
  useServerAction(resolveState, isResolving, ACTION_TOAST_TITLES);
  useServerAction(removeState, isRemoving, ACTION_TOAST_TITLES);
  const isPending = isResolving || isRemoving;
  const fieldId = `dispatch-project-${dispatch.id}`;

  const handleResolve = () => {
    if (projectId) startResolve(() => resolveAction(projectId));
  };

  return (
    <div className="space-y-3 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span className="font-medium">{dispatch.place}</span>
          {dispatch.note ? ` (${dispatch.note})` : null} ·{" "}
          {dispatch.crew.map((c) => c.name).join(", ")} ·{" "}
          {dispatch.until_done ? "từ " : null}
          {formatDate(dispatch.work_date)}
        </p>
        <Badge variant={WAITING_DISPATCH_LABEL.variant}>
          {WAITING_DISPATCH_LABEL.label}
        </Badge>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1 space-y-1">
          <FieldLabel htmlFor={fieldId}>Đây là công trình nào?</FieldLabel>
          <EntityCombobox
            id={fieldId}
            resource="projects"
            value={projectId}
            onChange={setProjectId}
            disabled={isPending}
          />
        </div>
        <Button disabled={isPending || !projectId} onClick={handleResolve}>
          Gắn vào công trình
        </Button>
        <Button variant="outline" render={<Link href="/projects/new" />}>
          Mở công trình mới
        </Button>
        <ConfirmAction
          trigger={
            <Button variant="ghost" disabled={isPending}>
              Bỏ
            </Button>
          }
          title="Bỏ lượt giao việc này?"
          consequence={`"${dispatch.place}" sẽ biến mất khỏi danh sách của văn phòng và của sếp.`}
          confirmLabel="Bỏ"
          confirmVariant="destructive"
          pending={isPending}
          onConfirm={() => startRemove(() => removeAction())}
        />
      </div>
    </div>
  );
}

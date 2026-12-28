"use client";

import { Send } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import { useServerAction } from "@yan/shared/hooks/use-server-actions";
import { Button } from "@yan/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@yan/ui/components/card";
import { Textarea } from "@yan/ui/components/textarea";

import { ConfirmAction } from "@/components/confirm-action/confirm-action";
import { FieldLabel } from "@/components/form-bits/form-bits";
import {
  ACTION_TOAST_TITLES,
  INITIAL_ACTION_STATE,
} from "@/constants/server-action";
import { todayISO } from "@/utils/today-iso/today-iso";

import { deleteDispatch } from "../../../../../dispatch/actions/dispatches";
import type { Dispatch } from "../../../../../dispatch/types";
import { dispatchMessage } from "../../../../../dispatch/utils/dispatch-message/dispatch-message";

const COPY_TOAST_ID = "dispatch-copy";

/** Saved. What is left is telling the group, which she does herself. */
export function SentCard({
  dispatch,
  onAgain,
}: {
  dispatch: Dispatch;
  onAgain: () => void;
}) {
  const [message, setMessage] = useState(() =>
    dispatchMessage({ dispatch, today: todayISO() })
  );
  const [state, formAction] = useActionState(
    deleteDispatch.bind(null, dispatch.id, dispatch.project_id),
    INITIAL_ACTION_STATE
  );
  const [isPending, startTransition] = useTransition();
  useServerAction(state, isPending, {
    ...ACTION_TOAST_TITLES,
    onSuccess: onAgain,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Đã sao chép. Mở nhóm Zalo rồi dán vào.", {
        id: COPY_TOAST_ID,
      });
    } catch {
      toast.error("Không sao chép được. Nhấn giữ vào tin nhắn để chép.", {
        id: COPY_TOAST_ID,
      });
    }
  };

  // The share sheet only opens straight from a tap, so it is its own button and
  // never fired by the save. Closing the sheet is not an error.
  const handleShare = async () => {
    if (!navigator.share) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({ text: message });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      await handleCopy();
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Đã giao việc</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {dispatch.project_id
            ? "Thợ thấy công trình này trên app chấm công. Văn phòng cũng đã thấy."
            : "Văn phòng đã thấy và sẽ bổ sung công trình. Thợ chỉ thấy trên app sau khi bổ sung xong."}
        </p>
        <div className="space-y-1">
          <FieldLabel htmlFor="dispatch-message">
            Tin nhắn cho nhóm Zalo
          </FieldLabel>
          <Textarea
            id="dispatch-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <Button
          className="h-12 w-full text-base"
          size="lg"
          onClick={handleShare}
        >
          <Send />
          Gửi vào nhóm Zalo
        </Button>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-11 flex-1"
            onClick={handleCopy}
          >
            Sao chép
          </Button>
          <Button variant="outline" className="h-11 flex-1" onClick={onAgain}>
            Giao thêm việc
          </Button>
        </div>
        <ConfirmAction
          trigger={
            <Button
              variant="ghost"
              className="h-11 w-full text-muted-foreground"
              disabled={isPending}
            >
              Giao nhầm? Hủy lượt này
            </Button>
          }
          title="Hủy lượt giao việc này?"
          consequence="Những người vừa giao sẽ không còn thấy công trình này trên app. Tin đã gửi vào Zalo thì không tự xóa."
          confirmLabel="Hủy lượt này"
          confirmVariant="destructive"
          pending={isPending}
          onConfirm={() => startTransition(() => formAction())}
        />
      </CardContent>
    </Card>
  );
}

"use client";

import { useActionState, useState, useTransition } from "react";

import {
  type ServerActionState,
  useServerAction,
} from "@yan/shared/hooks/use-server-actions";
import { Badge } from "@yan/ui/components/badge";
import { Button } from "@yan/ui/components/button";
import { DateInput } from "@yan/ui/components/date-input/date-input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@yan/ui/components/dialog";
import { Input } from "@yan/ui/components/input";
import { Label } from "@yan/ui/components/label";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemTone,
  MenuSeparator,
  MenuTrigger,
} from "@yan/ui/components/menu";
import { Select } from "@yan/ui/components/select";
import { Textarea } from "@yan/ui/components/textarea";

import { CancelButton } from "@/components/cancel-button/cancel-button";
import {
  ACTIONS,
  FIELDS,
  PROJECT_STAGES,
  PROJECT_STATUSES,
} from "@/constants/labels";
import { ACTION_TOAST_TITLES } from "@/constants/server-action";
import { formatDate } from "@/utils/format-date/format-date";
import { labelOf } from "@/utils/label-of/label-of";

import {
  type UpdateProjectFormValues,
  updateProject,
} from "../../../actions/update-project";
import { TypeChips } from "../../../components/type-chips/type-chips";
import { ProjectStage, ProjectStatus } from "../../../enums";
import type { Project, ProjectContact, ProjectType } from "../../../types";
import type { StageGate } from "../../utils/stage-gates/stage-gates";
import { MoveStageDialog } from "./components/move-stage-dialog/move-stage-dialog";

// Two-line menu row: the action, then a muted hint of when to use it.
function MenuItemText({ label, hint }: { label: string; hint: string }) {
  return (
    <span className="flex flex-col py-1.5">
      <span>{label}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </span>
  );
}

export function WorkspaceHeader({
  project,
  contacts,
  projectTypes,
  gates,
}: {
  project: Project;
  contacts: ProjectContact[];
  projectTypes: ProjectType[];
  /** The current stage's gates: the manual move warns with the open ones. */
  gates: StageGate[];
}) {
  const [state, formAction] = useActionState(
    updateProject.bind(null, project.id),
    { success: false } as ServerActionState
  );
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  useServerAction(state, isPending, {
    ...ACTION_TOAST_TITLES,
    onSuccess: () => setEditing(false),
  });

  const [holdOpen, setHoldOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [followUp, setFollowUp] = useState("");
  const [reason, setReason] = useState("");

  const [draft, setDraft] = useState({
    name: project.name,
    working_contact_id: project.working_contact_id,
    decision_maker_contact_id: project.decision_maker_contact_id,
    type_ids: project.types.map((t) => t.id),
    request_note: project.request_note ?? "",
    referral_source: project.referral_source ?? "",
  });
  const openEdit = () => {
    setDraft({
      name: project.name,
      working_contact_id: project.working_contact_id,
      decision_maker_contact_id: project.decision_maker_contact_id,
      type_ids: project.types.map((t) => t.id),
      request_note: project.request_note ?? "",
      referral_source: project.referral_source ?? "",
    });
    setEditing(true);
  };
  const saveEdit = () =>
    run({
      name: draft.name.trim(),
      // Omitted while nobody is named: PATCH takes ids, and there is no
      // "clear it" on the API: attaching a contact is the only move.
      working_contact_id: draft.working_contact_id ?? undefined,
      decision_maker_contact_id: draft.decision_maker_contact_id ?? undefined,
      type_ids: draft.type_ids,
      request_note: draft.request_note.trim(),
      referral_source: draft.referral_source.trim(),
    });

  const run = (input: UpdateProjectFormValues) =>
    startTransition(() => formAction(input));

  // Chip toggle: adds/removes one type id in the edit draft.
  const handleTypeToggle = (typeId: number) =>
    setDraft((prev) => ({
      ...prev,
      type_ids: prev.type_ids.includes(typeId)
        ? prev.type_ids.filter((id) => id !== typeId)
        : [...prev.type_ids, typeId],
    }));

  // Hoãn: freeze the project at its current stage, then close the dialog; the
  // toast reports the outcome. Re-used as "Dời ngày hẹn" while already parked:
  // status is idempotent, only the follow-up date moves (the quote stays frozen).
  const confirmHold = () => {
    run({ status: ProjectStatus.ON_HOLD, follow_up_date: followUp });
    setHoldOpen(false);
  };
  const openHold = () => {
    setFollowUp(project.follow_up_date ?? "");
    setHoldOpen(true);
  };

  // Hủy: same shape as Hoãn, with the required reason instead of a date.
  const confirmCancel = () => {
    run({ status: ProjectStatus.CANCELLED, cancel_reason: reason.trim() });
    setCancelOpen(false);
  };

  // "Khác" menu items: each only opens its dialog or form.
  const handleMoveOpen = () => setMoveOpen(true);
  const handleCancelOpen = () => setCancelOpen(true);

  const parked = project.status === ProjectStatus.ON_HOLD;
  const frozen = parked || project.status === ProjectStatus.CANCELLED;

  // Same key both places it's shown: the header badge and the frozen banner.
  // A closed job is locked server-side: only the reopen move (Chuyển giai
  // đoạn… → Quyết toán) is accepted, so the badge says Đã đóng and the edits
  // the server would refuse with a 409 are not offered.
  const closed = project.stage === ProjectStage.CLOSED;
  const statusBadge = closed
    ? labelOf(PROJECT_STAGES, ProjectStage.CLOSED)
    : labelOf(PROJECT_STATUSES, project.status);

  const canEdit = !closed;
  const canMove = !frozen;
  const canCancel = !frozen && !closed;

  const shownContacts = [
    project.working_contact,
    project.decision_maker &&
    project.decision_maker.id !== project.working_contact?.id
      ? project.decision_maker
      : null,
  ].filter((c): c is NonNullable<typeof c> => Boolean(c));

  const editForm = (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="space-y-1.5">
        <Label htmlFor="project-name">{FIELDS.projectName}</Label>
        <Input
          id="project-name"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label>{FIELDS.projectType}</Label>
        <TypeChips
          types={projectTypes}
          selected={draft.type_ids}
          onToggle={handleTypeToggle}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="working-contact">{FIELDS.contactPerson}</Label>
          <Select
            id="working-contact"
            value={draft.working_contact_id ?? ""}
            onChange={(e) =>
              setDraft({
                ...draft,
                working_contact_id: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
          >
            {/* Only while none is set: a công trình can be opened before anyone
                at the company is named, and the API has no way to unset one. */}
            {draft.working_contact_id == null ? (
              <option value="">Chưa có</option>
            ) : null}
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="decision-maker">Quản lý</Label>
          <Select
            id="decision-maker"
            value={draft.decision_maker_contact_id ?? ""}
            onChange={(e) =>
              setDraft({
                ...draft,
                decision_maker_contact_id: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
          >
            {draft.decision_maker_contact_id == null ? (
              <option value="">Chưa có</option>
            ) : null}
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="request-note">Yêu cầu</Label>
        <Textarea
          id="request-note"
          rows={2}
          value={draft.request_note}
          onChange={(e) => setDraft({ ...draft, request_note: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="referral-source">{FIELDS.source}</Label>
        <Input
          id="referral-source"
          value={draft.referral_source}
          onChange={(e) =>
            setDraft({ ...draft, referral_source: e.target.value })
          }
        />
      </div>
      <div className="flex justify-end gap-2">
        <CancelButton
          dirty={
            draft.name !== project.name ||
            draft.request_note !== (project.request_note ?? "") ||
            draft.referral_source !== (project.referral_source ?? "")
          }
          onCancel={() => setEditing(false)}
        />
        <Button disabled={isPending || !draft.name.trim()} onClick={saveEdit}>
          {isPending ? ACTIONS.saving : ACTIONS.save}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="mb-6 space-y-3">
      {editing ? (
        editForm
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {project.code}
              </span>
              <h1 className="text-xl font-semibold">{project.name}</h1>
              <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
              <span>{project.client?.name ?? `#${project.client_id}`}</span>
              {project.location ? (
                <>
                  <span>·</span>
                  <span>{project.location.name}</span>
                </>
              ) : null}
              {shownContacts.map((c) => (
                <span key={c.id}>
                  {"· "}
                  {c.name}
                  {c.phone ? ` (${c.phone})` : ""}
                </span>
              ))}
              {project.original_date ? (
                <span>
                  {`· ${FIELDS.originalDate}: ${formatDate(project.original_date)}`}
                </span>
              ) : null}
              {project.types.map((t) => (
                <Badge key={t.id} variant="outline">
                  {t.name}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {frozen ? (
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() => run({ status: ProjectStatus.ACTIVE })}
              >
                Kích hoạt lại
              </Button>
            ) : null}

            {/* Hoãn: pick a follow-up date; while parked, move that date */}
            {project.status !== ProjectStatus.CANCELLED && !closed ? (
              <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
                <Button variant="outline" onClick={openHold}>
                  {parked ? "Dời ngày hẹn" : "Hoãn"}
                </Button>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>
                      {parked ? "Dời ngày hẹn liên hệ lại" : "Hoãn công trình"}
                    </DialogTitle>
                    <DialogDescription>
                      {parked
                        ? "Chọn ngày liên hệ lại mới. Báo giá vẫn giữ nguyên."
                        : "Chọn ngày liên hệ lại. Công trình sẽ được đóng băng ở giai đoạn hiện tại."}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-1.5">
                    <Label htmlFor="follow-up-date">Hẹn liên hệ lại</Label>
                    <DateInput
                      id="follow-up-date"
                      value={followUp}
                      onChange={setFollowUp}
                    />
                  </div>
                  <DialogFooter>
                    <DialogClose
                      render={
                        <Button variant="outline">{ACTIONS.close}</Button>
                      }
                    />
                    <Button
                      disabled={isPending || !followUp}
                      onClick={confirmHold}
                    >
                      {parked ? ACTIONS.save : "Xác nhận hoãn"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            ) : null}

            {canEdit || canMove || canCancel ? (
              <Menu>
                <MenuTrigger
                  render={<Button variant="outline" />}
                  aria-label="Thao tác khác"
                >
                  Khác ▾
                </MenuTrigger>
                <MenuContent>
                  {canEdit ? (
                    <MenuItem onClick={openEdit}>
                      <MenuItemText
                        label="Sửa thông tin công trình"
                        hint="Tên, địa chỉ, liên hệ, loại công trình"
                      />
                    </MenuItem>
                  ) : null}
                  {canMove ? (
                    <MenuItem onClick={handleMoveOpen}>
                      <MenuItemText
                        label="Chuyển giai đoạn…"
                        hint="Chỉ dùng khi cần sửa sai, có cảnh báo việc còn dở"
                      />
                    </MenuItem>
                  ) : null}
                  {canCancel ? (
                    <>
                      {canEdit || canMove ? <MenuSeparator /> : null}
                      <MenuItem
                        tone={MenuItemTone.DESTRUCTIVE}
                        onClick={handleCancelOpen}
                      >
                        <MenuItemText
                          label="Hủy công trình…"
                          hint="Hỏi lý do (bắt buộc) trước khi hủy"
                        />
                      </MenuItem>
                    </>
                  ) : null}
                </MenuContent>
              </Menu>
            ) : null}
          </div>
        </div>
      )}

      {canCancel ? (
        <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Hủy công trình</DialogTitle>
              <DialogDescription>
                Nhập lý do hủy. Thao tác này đóng băng công trình.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Lý do hủy</Label>
              <Textarea
                id="cancel-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline">{ACTIONS.close}</Button>}
              />
              <Button
                variant="destructive"
                disabled={isPending || !reason.trim()}
                onClick={confirmCancel}
              >
                Xác nhận hủy
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {/* Mounted only while open, so every open starts from the current
          stage's default target, not a pick left over from before a stage
          change (Base UI never calls onOpenChange for a parent-driven open). */}
      {canMove && moveOpen ? (
        <MoveStageDialog
          project={project}
          gates={gates}
          open={moveOpen}
          onOpenChange={setMoveOpen}
        />
      ) : null}

      {frozen ? (
        <div className="rounded-lg border border-waiting/40 bg-waiting-soft px-4 py-2 text-sm">
          <span className="font-medium">{statusBadge.label}</span>
          {". Đóng băng ở giai đoạn "}
          <span className="font-medium">
            {labelOf(PROJECT_STAGES, project.stage).label}
          </span>
          {project.status === ProjectStatus.CANCELLED && project.cancel_reason
            ? `. Lý do: ${project.cancel_reason}`
            : null}
          {project.status === ProjectStatus.ON_HOLD && project.follow_up_date
            ? `. Hẹn liên hệ lại: ${formatDate(project.follow_up_date)}`
            : null}
        </div>
      ) : null}
    </div>
  );
}

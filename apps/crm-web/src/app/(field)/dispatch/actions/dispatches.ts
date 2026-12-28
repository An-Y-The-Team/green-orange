"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { ServerActionState } from "@yan/shared/hooks/use-server-actions";

import {
  ACTION_MESSAGES,
  INVALID_INPUT_MESSAGE,
  NOUNS,
} from "@/constants/server-action";
import { apiSend, toActionError } from "@/utils/http/http";

import type { Dispatch, SentenceReading } from "../types";

// The API refuses both-or-neither of project_id / place; the form cannot send it.
const createSchema = z.object({
  project_id: z.number().int().positive().optional(),
  place: z.string().trim().min(1).max(200).optional(),
  crew_member_ids: z.array(z.number().int().positive()).min(1),
  work_date: z.string().min(1),
  until_done: z.boolean(),
  note: z.string().trim().max(200).optional(),
});

const sentenceSchema = z.object({
  text: z.string().trim().min(1).max(200),
  today: z.string().min(1),
});

function revalidateDispatch(projectId?: number | null) {
  revalidatePath("/field");
  revalidatePath("/dashboard");
  revalidatePath("/crew");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

export async function createDispatch(
  _prev: ServerActionState<Dispatch>,
  input: z.infer<typeof createSchema>
): Promise<ServerActionState<Dispatch>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: INVALID_INPUT_MESSAGE,
      errors: parsed.error.flatten().fieldErrors,
    };
  }
  try {
    const data = await apiSend<Dispatch>("/dispatches", "POST", parsed.data);
    revalidateDispatch(data.project_id);
    return {
      success: true,
      message: ACTION_MESSAGES.saved(NOUNS.dispatch),
      data,
    };
  } catch (error) {
    return {
      success: false,
      message: toActionError(error, ACTION_MESSAGES.saveFailed(NOUNS.dispatch)),
    };
  }
}

/** Reads one sentence into the form's fields. Saves nothing. */
export async function readSentence(
  _prev: ServerActionState<SentenceReading>,
  input: z.infer<typeof sentenceSchema>
): Promise<ServerActionState<SentenceReading>> {
  const parsed = sentenceSchema.safeParse(input);
  if (!parsed.success)
    return { success: false, message: INVALID_INPUT_MESSAGE };
  try {
    const data = await apiSend<SentenceReading>(
      "/dispatches/read",
      "POST",
      parsed.data
    );
    return { success: true, message: "Đã đọc câu.", data };
  } catch (error) {
    return {
      success: false,
      message: toActionError(
        error,
        "Chưa đọc được câu này. Chị chọn ở dưới giúp."
      ),
    };
  }
}

/** The office names the công trình behind a typed place. */
export async function resolveDispatch(
  id: number,
  _prev: ServerActionState,
  projectId: number
): Promise<ServerActionState> {
  try {
    await apiSend<Dispatch>(`/dispatches/${id}/resolve`, "POST", {
      project_id: projectId,
    });
    revalidateDispatch(projectId);
    return {
      success: true,
      message: "Đã gắn công trình. Thợ thấy công trình này trên app.",
    };
  } catch (error) {
    return {
      success: false,
      message: toActionError(error, ACTION_MESSAGES.saveFailed(NOUNS.dispatch)),
    };
  }
}

/** Undo: the phân công rows this dispatch created are removed with it. */
export async function deleteDispatch(
  id: number,
  projectId: number | null,
  _prev: ServerActionState
): Promise<ServerActionState> {
  try {
    await apiSend<unknown>(`/dispatches/${id}`, "DELETE");
    revalidateDispatch(projectId);
    return { success: true, message: ACTION_MESSAGES.deleted(NOUNS.dispatch) };
  } catch (error) {
    return {
      success: false,
      message: toActionError(
        error,
        ACTION_MESSAGES.deleteFailed(NOUNS.dispatch)
      ),
    };
  }
}

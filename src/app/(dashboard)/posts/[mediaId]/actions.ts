"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/guard";
import {
  findMissedComments,
  type MissedProblem,
  sendMissedComments,
} from "@/lib/pipeline/missed-comments";
import { retryEvent } from "@/lib/pipeline/on-comment";

// See planning/01-prd.md#f-019

export type RetryState = { ok: boolean; message: string };

const OUTCOME_MESSAGE: Record<string, string> = {
  sent: "sent this time",
  gate_pending: "sent, waiting on their follow",
  failed: "still failing. check the reason",
  skipped_rate_limit: "hit the hourly limit again, try later",
};

export async function retryEventAction(eventId: number): Promise<RetryState> {
  await requireOwner();
  if (!Number.isInteger(eventId) || eventId <= 0) {
    return { ok: false, message: "couldn't find that event" };
  }
  const result = await retryEvent(eventId);
  revalidatePath("/", "layout");
  if (!result.ok) {
    if (result.reason === "already_delivered") {
      return { ok: false, message: "they already got a DM for this rule" };
    }
    if (result.reason === "no_account") {
      return { ok: false, message: "connect instagram first" };
    }
    return { ok: false, message: "can't retry this one anymore" };
  }
  return {
    ok: result.outcome === "sent" || result.outcome === "gate_pending",
    message: OUTCOME_MESSAGE[result.outcome] ?? "done",
  };
}

// See planning/decisions.md#D-052

const PROBLEM_MESSAGE: Record<MissedProblem["reason"], string> = {
  no_account: "connect instagram first",
  no_rule: "switch this post's rule on first",
  token: "couldn't read the stored instagram token. reconnect in settings",
  meta: "couldn't load the comments from instagram",
};

function problemMessage(problem: MissedProblem): string {
  const base = PROBLEM_MESSAGE[problem.reason];
  return problem.detail ? `${base}. meta said: ${problem.detail}` : base;
}

export type MissedCheckState =
  | { ok: false; message: string }
  | {
      ok: true;
      missed: { commentId: string; username: string | null; text: string }[];
      byHand: string[];
      complete: boolean;
    };

export async function checkMissedAction(
  mediaId: string,
): Promise<MissedCheckState> {
  await requireOwner();
  const result = await findMissedComments(String(mediaId));
  if (!result.ok) return { ok: false, message: problemMessage(result) };
  return {
    ok: true,
    missed: result.missed.map(({ commentId, username, text }) => ({
      commentId,
      username,
      text,
    })),
    byHand: result.byHand,
    complete: result.complete,
  };
}

export type MissedSendState =
  | { ok: false; message: string }
  | { ok: true; sent: number; failed: number; skipped: number };

export async function sendMissedAction(
  mediaId: string,
  commentIds: string[],
): Promise<MissedSendState> {
  await requireOwner();
  if (!Array.isArray(commentIds) || commentIds.length === 0) {
    return { ok: false, message: "pick at least 1 person" };
  }
  const result = await sendMissedComments(
    String(mediaId),
    commentIds.map(String),
  );
  revalidatePath("/", "layout");
  if (!result.ok) return { ok: false, message: problemMessage(result) };
  return result;
}

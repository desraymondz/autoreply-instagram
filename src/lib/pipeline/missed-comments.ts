import { decryptToken } from "@/lib/crypto/token-cipher";
import { getAccount } from "@/lib/db/queries/account";
import { getEventOutcome, listHandledComments } from "@/lib/db/queries/events";
import { getLiveRuleByMedia } from "@/lib/db/queries/rules";
import { getEnv } from "@/lib/env";
import {
  type CommentItem,
  type CommentReply,
  listComments,
} from "@/lib/meta/client";
import { matchComment } from "@/lib/rules/matcher";
import { isExpired } from "./limits";
import { claimComment } from "./on-comment";

// See planning/decisions.md#D-052

const MAX_PAGES = 10;
export const MAX_SENDS = 20;
const SEND_CONCURRENCY = 4;

export type MissedComment = {
  commentId: string;
  igsid: string;
  username: string | null;
  text: string;
  commentedAt: Date;
};

export type MissedProblem = {
  ok: false;
  reason: "no_account" | "no_rule" | "token" | "meta";
  detail?: string;
};

type Handled = Awaited<ReturnType<typeof listHandledComments>>;

function usernameOf(comment: CommentReply): string | null {
  return comment.from?.username ?? comment.username ?? null;
}

function mentionsIn(text: string): string[] {
  return [...text.matchAll(/@([\p{L}\p{N}._]+)/gu)].map((m) =>
    (m[1] ?? "").replace(/\.+$/, "").toLowerCase(),
  );
}

export function pickMissed(
  comments: readonly CommentItem[],
  owner: { igUserId: string; username: string },
  matches: (text: string) => boolean,
  handled: Handled,
): { missed: MissedComment[]; byHand: string[] } {
  const ownerName = owner.username.toLowerCase();
  const isOwner = (c: CommentReply) =>
    c.from?.id === owner.igUserId || usernameOf(c)?.toLowerCase() === ownerName;

  const answeredNames = new Set(handled.usernames);
  const answeredIds = new Set(handled.igsids);
  for (const comment of comments) {
    const replies = comment.replies?.data ?? [];
    for (const own of [comment, ...replies].filter(isOwner)) {
      for (const name of mentionsIn(own.text ?? "")) answeredNames.add(name);
    }
    if (replies.some(isOwner)) {
      const name = usernameOf(comment)?.toLowerCase();
      if (name) answeredNames.add(name);
      if (comment.from?.id) answeredIds.add(comment.from.id);
    }
  }

  const missed: MissedComment[] = [];
  const byHand = new Set<string>();
  for (const comment of comments) {
    const { id, text, timestamp } = comment;
    if (!id || !text || !timestamp || comment.hidden) continue;
    if (isOwner(comment) || handled.commentIds.has(id)) continue;
    const commentedAt = new Date(timestamp);
    if (Number.isNaN(commentedAt.getTime()) || isExpired(commentedAt)) continue;
    if (!matches(text)) continue;

    const username = usernameOf(comment);
    const name = username?.toLowerCase();
    const igsid = comment.from?.id;
    if (name && answeredNames.has(name)) continue;
    if (igsid && answeredIds.has(igsid)) continue;

    if (!igsid || comment.replies?.paging?.next) {
      byHand.add(username ? `@${username}` : "someone with no name shown");
      continue;
    }
    missed.push({ commentId: id, igsid, username, text, commentedAt });
    answeredIds.add(igsid);
    if (name) answeredNames.add(name);
  }
  return { missed, byHand: [...byHand] };
}

async function scan(mediaId: string) {
  const account = await getAccount();
  if (!account) return { ok: false, reason: "no_account" } as const;
  const rule = await getLiveRuleByMedia(mediaId);
  if (!rule?.values.active) return { ok: false, reason: "no_rule" } as const;

  let token: string;
  try {
    token = decryptToken(account.accessTokenEnc, getEnv().TOKEN_ENCRYPTION_KEY);
  } catch {
    return { ok: false, reason: "token" } as const;
  }

  const comments: CommentItem[] = [];
  let after: string | undefined;
  let complete = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await listComments(token, mediaId, after);
    if (!result.ok) {
      return {
        ok: false,
        reason: "meta",
        detail: result.error.message,
      } as const;
    }
    const batch = result.data.data ?? [];
    comments.push(...batch);
    after = result.data.paging?.cursors?.after;
    const allOld =
      batch.length > 0 &&
      batch.every((c) => c.timestamp && isExpired(new Date(c.timestamp)));
    if (!result.data.paging?.next || !after || allOld) {
      complete = true;
      break;
    }
  }

  const { matchMode, keywords } = rule.values;
  const picked = pickMissed(
    comments,
    account,
    (text) => matchComment({ matchMode, keywords }, text).matched,
    await listHandledComments(mediaId, rule.id),
  );
  return { ok: true, account, rule, complete, ...picked } as const;
}

export async function findMissedComments(mediaId: string): Promise<
  | MissedProblem
  | {
      ok: true;
      missed: MissedComment[];
      byHand: string[];
      complete: boolean;
    }
> {
  const result = await scan(mediaId);
  if (!result.ok) return result;
  const { missed, byHand, complete } = result;
  return { ok: true, missed, byHand, complete };
}

export async function sendMissedComments(
  mediaId: string,
  commentIds: readonly string[],
): Promise<
  MissedProblem | { ok: true; sent: number; failed: number; skipped: number }
> {
  const result = await scan(mediaId);
  if (!result.ok) return result;
  const wanted = new Set(commentIds.slice(0, MAX_SENDS));
  const queue = result.missed.filter((c) => wanted.has(c.commentId));
  const tally = { sent: 0, failed: 0, skipped: wanted.size - queue.length };

  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      try {
        const claimed = await claimComment(
          {
            ruleId: result.rule.id,
            mediaId,
            commentId: c.commentId,
            commenterIgsid: c.igsid,
            commenterUsername: c.username,
            commentText: c.text,
            commentedAt: c.commentedAt,
          },
          result.account,
        );
        if (claimed.status !== "claimed") {
          tally.skipped++;
          continue;
        }
        await claimed.send();
        const outcome = await getEventOutcome(claimed.eventId);
        if (outcome === "sent" || outcome === "gate_pending") tally.sent++;
        else tally.failed++;
      } catch {
        tally.failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: SEND_CONCURRENCY }, worker));
  return { ok: true, ...tally };
}

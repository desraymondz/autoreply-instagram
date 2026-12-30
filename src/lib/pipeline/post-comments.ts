import { decryptToken } from "@/lib/crypto/token-cipher";
import { getAccount } from "@/lib/db/queries/account";
import { listEventOutcomes } from "@/lib/db/queries/events";
import { getLiveRuleByMedia } from "@/lib/db/queries/rules";
import {
  firstWebhookLogAt,
  listLoggedComments,
} from "@/lib/db/queries/webhook-log";
import { getEnv } from "@/lib/env";
import {
  type CommentItem,
  type CommentReply,
  listComments,
} from "@/lib/meta/client";
import { matchComment } from "@/lib/rules/matcher";
import { isExpired } from "./limits";

// See planning/decisions.md#D-052 and D-053

const MAX_PAGES = 10;
const LOG_KEPT_MS = 29 * 86_400_000;
const JUST_POSTED_MS = 5 * 60_000;

export type LoadProblem = {
  ok: false;
  reason: "no_account" | "token" | "meta";
  detail?: string;
};

export function usernameOf(comment: CommentReply): string | null {
  return comment.from?.username ?? comment.username ?? null;
}

export function mentionsIn(text: string): string[] {
  return [...text.matchAll(/@([\p{L}\p{N}._]+)/gu)].map((m) =>
    (m[1] ?? "").replace(/\.+$/, "").toLowerCase(),
  );
}

export async function loadComments(
  mediaId: string,
  { recentOnly }: { recentOnly: boolean },
) {
  const account = await getAccount();
  if (!account) return { ok: false, reason: "no_account" } as const;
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
      recentOnly &&
      batch.length > 0 &&
      batch.every((c) => c.timestamp && isExpired(new Date(c.timestamp)));
    if (!result.data.paging?.next || !after || allOld) {
      complete = true;
      break;
    }
  }
  return { ok: true, account, comments, complete } as const;
}

type EventRow = Awaited<ReturnType<typeof listEventOutcomes>>[number];
type LogRow = Awaited<ReturnType<typeof listLoggedComments>>[number];

export type Verdict =
  | { kind: "event"; event: EventRow }
  | { kind: "never_arrived"; matches: boolean }
  | { kind: "hey_skipped"; noSender: boolean }
  | { kind: "edited"; before: string }
  | { kind: "no_keyword" }
  | { kind: "just_posted" }
  | { kind: "unknown" };

export type CommentRow = {
  id: string;
  username: string | null;
  text: string;
  commentedAt: Date;
  isReply: boolean;
  hidden: boolean;
  youReplied: boolean;
  verdict: Verdict;
};

export function judge(
  comment: { text: string; commentedAt: Date },
  event: EventRow | undefined,
  logs: readonly LogRow[],
  firstLogAt: Date | null,
  matches: (text: string) => boolean,
  now = Date.now(),
): Verdict {
  if (event) return { kind: "event", event };
  const matchesNow = matches(comment.text);
  if (logs.length > 0) {
    const hit = logs.find((log) => matches(log.text ?? ""));
    if (hit) return { kind: "hey_skipped", noSender: !hit.senderId };
    if (matchesNow) return { kind: "edited", before: logs.at(-1)?.text ?? "" };
    return { kind: "no_keyword" };
  }
  const at = comment.commentedAt.getTime();
  if (now - at < JUST_POSTED_MS) return { kind: "just_posted" };
  if (!firstLogAt || at < firstLogAt.getTime() || now - at > LOG_KEPT_MS)
    return { kind: "unknown" };
  return { kind: "never_arrived", matches: matchesNow };
}

export async function listPostComments(
  mediaId: string,
): Promise<LoadProblem | { ok: true; rows: CommentRow[]; complete: boolean }> {
  const loaded = await loadComments(mediaId, { recentOnly: false });
  if (!loaded.ok) return loaded;
  const { account, comments, complete } = loaded;
  const [rule, eventRows, logRows, firstLogAt] = await Promise.all([
    getLiveRuleByMedia(mediaId),
    listEventOutcomes(mediaId),
    listLoggedComments(mediaId),
    firstWebhookLogAt(),
  ]);

  const matches = (text: string) =>
    rule
      ? matchComment(
          { matchMode: rule.values.matchMode, keywords: rule.values.keywords },
          text,
        ).matched
      : false;
  const ownerName = account.username.toLowerCase();
  const isOwner = (c: CommentReply) =>
    c.from?.id === account.igUserId ||
    usernameOf(c)?.toLowerCase() === ownerName;

  const eventById = new Map(eventRows.map((row) => [row.commentId, row]));
  const logsById = new Map<string, LogRow[]>();
  for (const log of logRows) {
    if (!log.commentId) continue;
    const list = logsById.get(log.commentId);
    if (list) list.push(log);
    else logsById.set(log.commentId, [log]);
  }

  const mentioned = new Set(
    comments
      .flatMap((c) => [c, ...(c.replies?.data ?? [])])
      .filter(isOwner)
      .flatMap((c) => mentionsIn(c.text ?? "")),
  );

  const toRow = (
    c: CommentReply,
    isReply: boolean,
    youReplied: boolean,
  ): CommentRow[] => {
    if (!c.id || !c.timestamp || isOwner(c)) return [];
    const commentedAt = new Date(c.timestamp);
    if (Number.isNaN(commentedAt.getTime())) return [];
    const text = c.text ?? "";
    return [
      {
        id: c.id,
        username: usernameOf(c),
        text,
        commentedAt,
        isReply,
        hidden: c.hidden === true,
        youReplied:
          youReplied || mentioned.has(usernameOf(c)?.toLowerCase() ?? ""),
        verdict: judge(
          { text, commentedAt },
          eventById.get(c.id),
          logsById.get(c.id) ?? [],
          firstLogAt,
          matches,
        ),
      },
    ];
  };

  const rows = comments
    .flatMap((c) => {
      const replies = c.replies?.data ?? [];
      return [
        ...toRow(c, false, replies.some(isOwner)),
        ...replies.flatMap((r) => toRow(r, true, false)),
      ];
    })
    .sort((a, b) => b.commentedAt.getTime() - a.commentedAt.getTime());
  return { ok: true, rows, complete };
}

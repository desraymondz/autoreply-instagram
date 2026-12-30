import {
  ArrowBendUpLeft,
  CloudSlash,
  HourglassMedium,
  Minus,
  PencilSimple,
  Question,
  WarningCircle,
} from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { formatAbsolute, formatRelative } from "@/components/settings/format";
import { Badge, OutcomeBadge } from "@/components/ui/badge";
import type { CommentRow, Verdict } from "@/lib/pipeline/post-comments";
import { friendlyReason } from "./event-list";

// See planning/decisions.md#D-053

function describe(verdict: Verdict): { badge: ReactNode; note: string } {
  switch (verdict.kind) {
    case "event": {
      const { outcome, failureReason, metaError } = verdict.event;
      if (outcome === "processing") {
        return {
          badge: (
            <Badge tone="info" icon={HourglassMedium}>
              sending
            </Badge>
          ),
          note: "hey got it and is working on it",
        };
      }
      return {
        badge: <OutcomeBadge outcome={outcome} />,
        note: [
          friendlyReason(failureReason),
          metaError ? `meta said: ${metaError}` : "",
        ]
          .filter(Boolean)
          .join(". "),
      };
    }
    case "never_arrived":
      return {
        badge: (
          <Badge tone="warning" icon={CloudSlash}>
            never reached hey
          </Badge>
        ),
        note: verdict.matches
          ? "most likely instagram didn't send it"
          : "most likely instagram didn't send it. no keyword, so no DM was due",
      };
    case "hey_skipped":
      return {
        badge: (
          <Badge tone="danger" icon={WarningCircle}>
            hey skipped it
          </Badge>
        ),
        note: verdict.noSender
          ? "instagram sent it without saying who wrote it"
          : "hey got it but did nothing. the rule may have been off or different then",
      };
    case "edited":
      return {
        badge: (
          <Badge tone="info" icon={PencilSimple}>
            edited later
          </Badge>
        ),
        note: verdict.before
          ? `it said "${verdict.before}" when hey got it`
          : "it had no text when hey got it",
      };
    case "no_keyword":
      return {
        badge: (
          <Badge tone="neutral" icon={Minus}>
            no keyword
          </Badge>
        ),
        note: "hey got it, no DM was due",
      };
    case "just_posted":
      return {
        badge: (
          <Badge tone="neutral" icon={HourglassMedium}>
            just posted
          </Badge>
        ),
        note: "not here yet, check again in 5 minutes",
      };
    case "unknown":
      return {
        badge: (
          <Badge tone="outline" icon={Question}>
            too old to tell
          </Badge>
        ),
        note: "hey only keeps its delivery log for 30 days",
      };
  }
}

export function CommentAudit({
  rows,
  complete,
}: {
  rows: CommentRow[];
  complete: boolean;
}) {
  const lost = rows.filter((r) => r.verdict.kind === "never_arrived").length;
  const skipped = rows.filter((r) => r.verdict.kind === "hey_skipped").length;
  const tiles = [
    { label: "comments", value: rows.length },
    { label: "never reached hey", value: lost },
    { label: "hey skipped", value: skipped },
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="grid content-between gap-1">
            <dt className="text-caption text-text-muted">{tile.label}</dt>
            <dd className="text-section-title text-text">{tile.value}</dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface">
        {rows.map((row) => {
          const { badge, note } = describe(row.verdict);
          return (
            <li key={row.id} className="grid gap-1 px-4 py-3">
              <span className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-label text-text">
                  {row.username ? `@${row.username}` : "unknown"}
                </span>
                <time
                  dateTime={row.commentedAt.toISOString()}
                  title={formatAbsolute(row.commentedAt)}
                  className="shrink-0 text-caption text-text-muted"
                >
                  {formatRelative(row.commentedAt)}
                </time>
              </span>
              <span dir="auto" className="line-clamp-3 break-words text-text">
                {row.text || "no text"}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {badge}
                {row.youReplied && row.verdict.kind !== "event" ? (
                  <Badge tone="success" icon={ArrowBendUpLeft}>
                    you replied
                  </Badge>
                ) : null}
                {row.isReply ? <Badge tone="outline">reply</Badge> : null}
                {row.hidden ? <Badge tone="outline">hidden</Badge> : null}
              </span>
              {note ? (
                <span
                  dir="auto"
                  className="break-words text-caption text-text-muted"
                >
                  {note}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-caption text-text-muted">
        read from instagram just now, newest first. your own comments aren't
        shown.{complete ? "" : " only the newest 500 were loaded."}
      </p>
    </>
  );
}

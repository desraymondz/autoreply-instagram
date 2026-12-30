"use client";

import { ChatCircleDots } from "@phosphor-icons/react/ssr";
import { useState, useTransition } from "react";
import {
  checkMissedAction,
  type MissedCheckState,
  sendMissedAction,
} from "@/app/(dashboard)/posts/[mediaId]/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";

// See planning/decisions.md#D-052

const MAX_PER_TAP = 20;
const GENERIC_ERROR = "something broke on our side. try again in a bit.";

type Found = Extract<MissedCheckState, { ok: true }>;

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function MissedCommentsButton({ mediaId }: { mediaId: string }) {
  const [found, setFound] = useState<Found | null>(null);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [checking, startCheck] = useTransition();
  const [sending, startSend] = useTransition();

  const check = () =>
    startCheck(async () => {
      try {
        const result = await checkMissedAction(mediaId);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        const shown = result.missed.slice(0, MAX_PER_TAP);
        setFound(result);
        setPicked(new Set(shown.map((c) => c.commentId)));
        setOpen(true);
      } catch {
        toast.error(GENERIC_ERROR);
      }
    });

  const send = () =>
    startSend(async () => {
      try {
        const result = await sendMissedAction(mediaId, [...picked]);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setOpen(false);
        if (result.failed > 0) {
          toast.error(
            `sent to ${people(result.sent)}, ${result.failed} didn't go through. check the list below`,
          );
        } else if (result.sent > 0) {
          toast.success(`sent to ${people(result.sent)}`);
        } else {
          toast.info("nothing sent, they were already answered");
        }
      } catch {
        toast.error(`${GENERIC_ERROR} check the list below first`);
      }
    });

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const shown = found?.missed.slice(0, MAX_PER_TAP) ?? [];
  const extra = (found?.missed.length ?? 0) - shown.length;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        loading={checking}
        loadingLabel="checking"
        onClick={check}
      >
        <ChatCircleDots size={16} aria-hidden />
        check for missed comments
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!sending) setOpen(next);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogTitle className="pr-8">
            {shown.length > 0
              ? `${people(found?.missed.length ?? 0)} missed`
              : "no one to send to"}
          </DialogTitle>
          <DialogDescription>
            {shown.length > 0
              ? "they commented your keyword but got nothing. untick anyone you already messaged yourself."
              : "no unanswered keyword comments from the last 7 days that can be sent from here."}
          </DialogDescription>
          {shown.length > 0 ? (
            <ul className="grid gap-1">
              {shown.map((c) => (
                <li key={c.commentId}>
                  <label className="flex min-h-(--control-h) cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-primary"
                      checked={picked.has(c.commentId)}
                      disabled={sending}
                      onChange={() => toggle(c.commentId)}
                    />
                    <span className="grid min-w-0">
                      <span className="truncate text-body text-text">
                        {c.username ? `@${c.username}` : "unknown"}
                      </span>
                      <span
                        dir="auto"
                        className="truncate text-caption text-text-muted"
                      >
                        {c.text}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
          {extra > 0 ? (
            <p className="text-caption text-text-muted">
              {extra} more after these. send, then check again.
            </p>
          ) : null}
          {found && found.byHand.length > 0 ? (
            <p className="text-caption text-text-muted">
              can't send to these from here, so check them on instagram:{" "}
              {found.byHand.join(", ")}
            </p>
          ) : null}
          {found && !found.complete ? (
            <p className="text-caption text-text-muted">
              only the newest 500 comments were checked.
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={sending}>
                {shown.length > 0 ? "cancel" : "close"}
              </Button>
            </DialogClose>
            {shown.length > 0 ? (
              <Button
                loading={sending}
                loadingLabel="sending"
                disabled={picked.size === 0}
                onClick={send}
              >
                send to {picked.size}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

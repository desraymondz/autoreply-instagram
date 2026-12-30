import { ChatCircleDots } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { CommentAudit } from "@/components/events/comment-audit";
import { MissedCommentsButton } from "@/components/events/missed-comments-button";
import { captionStart } from "@/components/posts/format";
import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { Banner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/guard";
import { getLatestRuleSnapshot } from "@/lib/db/queries/post-events";
import { listPostComments } from "@/lib/pipeline/post-comments";

// See planning/decisions.md#D-053

export const maxDuration = 60;

const PROBLEM = {
  no_account: "connect instagram first",
  token: "couldn't read the stored instagram token. reconnect in settings",
  meta: "couldn't load the comments from instagram",
} as const;

export default async function PostCommentsPage({
  params,
}: {
  params: Promise<{ mediaId: string }>;
}) {
  await requireOwner();
  const { mediaId } = await params;
  const [rule, result] = await Promise.all([
    getLatestRuleSnapshot(mediaId),
    listPostComments(mediaId),
  ]);

  return (
    <>
      <PageHeader
        title="all comments"
        actions={
          <Button asChild variant="ghost">
            <Link href={`/posts/${encodeURIComponent(mediaId)}`}>
              back to post
            </Link>
          </Button>
        }
      />
      {rule ? (
        <div className="grid justify-items-start gap-2">
          <p className="line-clamp-2 text-body text-text">
            {captionStart(rule.mediaCaption)}
          </p>
          {rule.active && !rule.deleted ? (
            <MissedCommentsButton mediaId={mediaId} />
          ) : null}
        </div>
      ) : null}
      {!result.ok ? (
        <Banner tone="danger">
          {PROBLEM[result.reason]}
          {result.reason === "meta" && result.detail
            ? `. meta said: ${result.detail}`
            : null}
        </Banner>
      ) : result.rows.length === 0 ? (
        <EmptyState icon={ChatCircleDots} title="no comments yet">
          no one has commented on this post yet.
        </EmptyState>
      ) : (
        <CommentAudit rows={result.rows} complete={result.complete} />
      )}
    </>
  );
}

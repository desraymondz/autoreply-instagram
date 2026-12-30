import { and, desc, eq, min, sql } from "drizzle-orm";
import { db, webhookLog } from "@/lib/db";

export type WebhookLogInsert = {
  field: string | null;
  payload: Record<string, unknown>;
};

export async function insertWebhookLogs(rows: WebhookLogInsert[]) {
  if (rows.length === 0) return;
  await db.insert(webhookLog).values(rows);
}

export async function latestWebhookLogs(limit = 20) {
  return db
    .select()
    .from(webhookLog)
    .orderBy(desc(webhookLog.receivedAt))
    .limit(limit);
}

export async function listLoggedComments(mediaId: string) {
  const value = sql`${webhookLog.payload}->'value'`;
  return db
    .select({
      commentId: sql<string | null>`${value}->>'id'`,
      text: sql<string | null>`${value}->>'text'`,
      senderId: sql<string | null>`${value}->'from'->>'id'`,
    })
    .from(webhookLog)
    .where(
      and(
        eq(webhookLog.field, "comments"),
        sql`${value}->'media'->>'id' = ${mediaId}`,
      ),
    )
    .orderBy(webhookLog.receivedAt);
}

export async function firstWebhookLogAt(): Promise<Date | null> {
  const [row] = await db
    .select({ at: min(webhookLog.receivedAt) })
    .from(webhookLog);
  return row?.at ?? null;
}

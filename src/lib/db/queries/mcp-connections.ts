import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { currentOwnerVersion } from "@/lib/auth/session";
import { db, mcpConnections as t } from "@/lib/db";
import { challengeFor, hashSecret, newSecret } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

const CODE_MS = 2 * 60 * 1000;
const ACCESS_MS = 60 * 60 * 1000;
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
const REUSE_GRACE_MS = 60 * 1000;
const TOUCH_MS = 5 * 60 * 1000;

export type IssuedTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

const after = (ms: number) => new Date(Date.now() + ms);

const isLive = () =>
  and(isNull(t.revokedAt), eq(t.ownerVersion, currentOwnerVersion()));

function mintTokens(family: string) {
  const accessToken = newSecret();
  const refreshToken = `${family}.${newSecret()}`;
  return {
    issued: { accessToken, refreshToken, expiresIn: ACCESS_MS / 1000 },
    columns: {
      accessHash: hashSecret(accessToken),
      accessExpiresAt: after(ACCESS_MS),
      refreshHash: hashSecret(refreshToken),
      refreshExpiresAt: after(REFRESH_MS),
      refreshedAt: new Date(),
    },
  };
}

async function revokeWhere(where: SQL | undefined) {
  const rows = await db
    .update(t)
    .set({ revokedAt: new Date() })
    .where(and(where, isNull(t.revokedAt)))
    .returning({ id: t.id });
  return rows.length > 0;
}

export async function createCode(input: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
}): Promise<string> {
  const code = newSecret();
  await db.insert(t).values({
    ...input,
    ownerVersion: currentOwnerVersion(),
    codeHash: hashSecret(code),
    codeExpiresAt: after(CODE_MS),
  });
  return code;
}

export async function exchangeCode(input: {
  code: string;
  verifier: string;
  clientId: string;
  redirectUri: string;
}): Promise<IssuedTokens | null> {
  const codeHash = hashSecret(input.code);
  const family = newSecret();
  const { issued, columns } = mintTokens(family);
  const [row] = await db
    .update(t)
    .set({
      ...columns,
      familyHash: hashSecret(family),
      codeUsedAt: new Date(),
    })
    .where(
      and(
        eq(t.codeHash, codeHash),
        isNull(t.codeUsedAt),
        gt(t.codeExpiresAt, new Date()),
        eq(t.codeChallenge, challengeFor(input.verifier)),
        eq(t.clientId, input.clientId),
        eq(t.redirectUri, input.redirectUri),
        isLive(),
      ),
    )
    .returning({ id: t.id });
  if (row) {
    await revokeWhere(ne(t.id, row.id));
    return issued;
  }
  await revokeWhere(and(eq(t.codeHash, codeHash), isNotNull(t.codeUsedAt)));
  return null;
}

export async function rotateRefreshToken(
  refreshToken: string,
  clientId: string,
): Promise<IssuedTokens | null> {
  const oldHash = hashSecret(refreshToken);
  const [family, secret, ...rest] = refreshToken.split(".");
  if (!family || !secret || rest.length > 0) return null;
  const { issued, columns } = mintTokens(family);
  const [row] = await db
    .update(t)
    .set({ ...columns, previousRefreshHash: oldHash })
    .where(
      and(
        eq(t.refreshHash, oldHash),
        gt(t.refreshExpiresAt, new Date()),
        eq(t.clientId, clientId),
        isLive(),
      ),
    )
    .returning({ id: t.id });
  if (row) return issued;
  await revokeWhere(
    and(
      eq(t.familyHash, hashSecret(family)),
      or(
        isNull(t.previousRefreshHash),
        ne(t.previousRefreshHash, oldHash),
        lt(t.refreshedAt, after(-REUSE_GRACE_MS)),
      ),
    ),
  );
  return null;
}

export async function findByAccessToken(accessToken: string) {
  const [row] = await db
    .select({
      id: t.id,
      clientId: t.clientId,
      expiresAt: t.accessExpiresAt,
      lastUsedAt: t.lastUsedAt,
    })
    .from(t)
    .where(
      and(
        eq(t.accessHash, hashSecret(accessToken)),
        gt(t.accessExpiresAt, new Date()),
        isLive(),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (!row.lastUsedAt || row.lastUsedAt < after(-TOUCH_MS)) {
    await db.update(t).set({ lastUsedAt: new Date() }).where(eq(t.id, row.id));
  }
  return row;
}

export async function listConnections() {
  return db
    .select({ id: t.id, createdAt: t.createdAt, lastUsedAt: t.lastUsedAt })
    .from(t)
    .where(
      and(
        isNotNull(t.codeUsedAt),
        gt(t.refreshExpiresAt, new Date()),
        isLive(),
      ),
    )
    .orderBy(desc(t.createdAt));
}

export async function revokeAllConnections() {
  await revokeWhere(sql`true`);
}

export async function purgeConnections(olderThan: Date): Promise<number> {
  const rows = await db
    .delete(t)
    .where(
      or(
        lt(t.revokedAt, olderThan),
        lt(t.refreshExpiresAt, new Date()),
        and(isNull(t.codeUsedAt), lt(t.codeExpiresAt, new Date())),
      ),
    )
    .returning({ id: t.id });
  return rows.length;
}

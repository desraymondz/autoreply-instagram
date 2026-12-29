import { safeEqual } from "@/lib/crypto/safe-equal";
import { logDbFailure } from "@/lib/db/failure";
import { findByAccessToken } from "@/lib/db/queries/mcp-connections";
import { getEnv } from "@/lib/env";
import { MCP_SCOPE } from "./oauth";

// See planning/decisions.md#D-037, #D-050 and planning/03-tech-stack.md#5

export async function verifyMcpToken(_req: Request, bearer?: string) {
  if (!bearer) return undefined;
  const fixed = getEnv().MCP_TOKEN;
  if (fixed && safeEqual(bearer, fixed)) {
    return { token: "mcp", clientId: "owner", scopes: [MCP_SCOPE] };
  }
  const connection = await findByAccessToken(bearer).catch((error) => {
    logDbFailure("mcp access check", error);
    return null;
  });
  if (!connection) return undefined;
  return {
    token: "mcp",
    clientId: connection.clientId,
    scopes: [MCP_SCOPE],
  };
}

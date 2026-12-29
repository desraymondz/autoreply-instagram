import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getEnv } from "@/lib/env";

// See planning/decisions.md#D-050

export const MCP_SCOPE = "mcp";
export const CLIENT_HOST = "claude.ai";
export const REDIRECT_URI = "https://claude.ai/api/mcp/auth_callback";
export const RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource/api/mcp";

export function resourceUrl() {
  return `${getEnv().APP_URL}/api/mcp`;
}

export function newSecret() {
  return randomBytes(32).toString("base64url");
}

export function hashSecret(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function challengeFor(verifier: string) {
  return createHash("sha256").update(verifier, "utf8").digest("base64url");
}

function isClaudeClientId(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.host === CLIENT_HOST &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

const clientSchema = z.object({
  client_id: z.string().max(300).refine(isClaudeClientId),
  redirect_uri: z.literal(REDIRECT_URI),
});

const requestSchema = clientSchema.extend({
  response_type: z.literal("code"),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code_challenge_method: z.literal("S256"),
  state: z.string().max(4000).optional(),
  resource: z.string().max(500).optional(),
});

export type AuthorizeRequest = z.infer<typeof requestSchema>;

export function parseAuthorizeRequest(input: unknown): AuthorizeRequest | null {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return null;
  const { resource } = parsed.data;
  if (resource !== undefined && resource !== resourceUrl()) return null;
  return parsed.data;
}

export function callbackUrl(
  request: AuthorizeRequest,
  result: { code: string } | { error: "access_denied" },
) {
  const url = new URL(request.redirect_uri);
  for (const [key, value] of Object.entries(result)) {
    url.searchParams.set(key, value);
  }
  if (request.state !== undefined) url.searchParams.set("state", request.state);
  url.searchParams.set("iss", getEnv().APP_URL);
  return url.toString();
}

import { z } from "zod";
import { logDbFailure } from "@/lib/db/failure";
import {
  exchangeCode,
  type IssuedTokens,
  rotateRefreshToken,
} from "@/lib/db/queries/mcp-connections";
import { MCP_SCOPE, resourceUrl } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export const dynamic = "force-dynamic";

const MAX_BODY = 8192;
const value = z.string().min(1).max(2000);
const bodySchema = z.discriminatedUnion("grant_type", [
  z.object({
    grant_type: z.literal("authorization_code"),
    code: value,
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
    client_id: value,
    redirect_uri: value,
    resource: value.optional(),
  }),
  z.object({
    grant_type: z.literal("refresh_token"),
    refresh_token: value,
    client_id: value,
    resource: value.optional(),
  }),
]);

const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };

function reject(error: string) {
  return Response.json({ error }, { status: 400, headers });
}

async function readForm(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("application/x-www-form-urlencoded")) return null;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return null;
  const text = await req.text();
  if (text.length > MAX_BODY) return null;
  const params = new URLSearchParams(text);
  const keys = [...params.keys()];
  if (new Set(keys).size !== keys.length) return null;
  return Object.fromEntries(params);
}

export async function POST(req: Request) {
  const form = await readForm(req);
  if (!form) return reject("invalid_request");
  const parsed = bodySchema.safeParse(form);
  if (!parsed.success) return reject("invalid_request");
  const body = parsed.data;
  if (body.resource !== undefined && body.resource !== resourceUrl()) {
    return reject("invalid_target");
  }
  let tokens: IssuedTokens | null;
  try {
    tokens =
      body.grant_type === "authorization_code"
        ? await exchangeCode({
            code: body.code,
            verifier: body.code_verifier,
            clientId: body.client_id,
            redirectUri: body.redirect_uri,
          })
        : await rotateRefreshToken(body.refresh_token, body.client_id);
  } catch (error) {
    logDbFailure("mcp token", error);
    return Response.json({ error: "server_error" }, { status: 503, headers });
  }
  if (!tokens) return reject("invalid_grant");
  return Response.json(
    {
      access_token: tokens.accessToken,
      token_type: "Bearer",
      expires_in: tokens.expiresIn,
      refresh_token: tokens.refreshToken,
      scope: MCP_SCOPE,
    },
    { headers },
  );
}

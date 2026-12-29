"use server";

import { redirect } from "next/navigation";
import { createAlert } from "@/lib/alerts/rows";
import { checkOwnerCredentials } from "@/lib/auth/credentials";
import { createCode } from "@/lib/db/queries/mcp-connections";
import { getSetupErrors } from "@/lib/env";
import { callbackUrl, parseAuthorizeRequest } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export type ConnectState = {
  error?: "invalid" | "locked" | "request";
  username?: string;
};

export async function approveConnection(
  raw: Record<string, string>,
  _prev: ConnectState,
  formData: FormData,
): Promise<ConnectState> {
  if (getSetupErrors().length > 0) return { error: "request" };
  const request = parseAuthorizeRequest(raw);
  if (!request) return { error: "request" };

  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const checked = await checkOwnerCredentials(username, password);
  if (checked !== "ok") return { error: checked, username };

  const code = await createCode({
    clientId: request.client_id,
    redirectUri: request.redirect_uri,
    codeChallenge: request.code_challenge,
  });
  await createAlert(
    "mcp_connected",
    "Claude was given access to this app. If this wasn't you, cut access in Settings and change your password.",
    0,
  ).catch(() => false);
  redirect(callbackUrl(request, { code }));
}

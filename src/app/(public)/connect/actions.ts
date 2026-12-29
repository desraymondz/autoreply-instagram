"use server";

import { redirect } from "next/navigation";
import { createAlert } from "@/lib/alerts/rows";
import { checkOwnerCredentials } from "@/lib/auth/credentials";
import { logDbFailure } from "@/lib/db/failure";
import { createCode } from "@/lib/db/queries/mcp-connections";
import { getSetupErrors } from "@/lib/env";
import { callbackUrl, parseAuthorizeRequest } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export type ConnectState = {
  error?: "invalid" | "locked" | "request" | "database";
  username?: string;
};

export async function approveConnection(
  _prev: ConnectState,
  formData: FormData,
): Promise<ConnectState> {
  if (getSetupErrors().length > 0) return { error: "request" };
  const request = parseAuthorizeRequest(Object.fromEntries(formData));
  if (!request) return { error: "request" };

  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  let code: string;
  try {
    const checked = await checkOwnerCredentials(username, password);
    if (checked !== "ok") return { error: checked, username };
    code = await createCode({
      clientId: request.client_id,
      redirectUri: request.redirect_uri,
      codeChallenge: request.code_challenge,
    });
  } catch (error) {
    logDbFailure("connect claude", error);
    return { error: "database", username };
  }
  await createAlert(
    "mcp_connected",
    "Claude was given access to this app. If this wasn't you, cut access in Settings and change your password.",
    0,
  ).catch(() => false);
  redirect(callbackUrl(request, { code }));
}

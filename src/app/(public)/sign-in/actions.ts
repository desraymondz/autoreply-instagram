"use server";

import { redirect } from "next/navigation";
import { checkOwnerCredentials } from "@/lib/auth/credentials";
import { hasOwnerSession, startSession } from "@/lib/auth/session";
import { getSetupErrors } from "@/lib/env";

// See planning/01-prd.md#f-001-owner-sign-in-mvp

export type SignInState = {
  error?: "invalid" | "locked" | "setup";
  username?: string;
};

export async function signIn(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");

  if (getSetupErrors().length > 0) return { error: "setup" };

  const checked = await checkOwnerCredentials(username, password);
  if (checked !== "ok") return { error: checked, username };

  await startSession();
  redirect("/");
}

export async function redirectIfSignedIn() {
  if (getSetupErrors().length === 0 && (await hasOwnerSession())) redirect("/");
}

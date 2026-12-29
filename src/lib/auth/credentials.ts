import { verifyPassword } from "@/lib/crypto/password-hash";
import { safeEqual } from "@/lib/crypto/safe-equal";
import { getAuthEnv } from "@/lib/env";
import {
  applySlowDown,
  currentIpHash,
  recordSuccess,
  reserveAttempt,
} from "./lockout";

// See planning/01-prd.md#f-001-owner-sign-in-mvp and planning/decisions.md#D-013

export async function checkOwnerCredentials(
  username: string,
  password: string,
): Promise<"ok" | "invalid" | "locked"> {
  const state = await reserveAttempt(await currentIpHash());
  if (state.locked || state.attemptId === undefined) return "locked";
  if (state.slowDown) await applySlowDown();

  const env = getAuthEnv();
  const userOk = safeEqual(username, env.OWNER_USERNAME);
  const passOk = await verifyPassword(password, env.OWNER_PASSWORD_HASH);
  if (!(userOk && passOk)) return "invalid";

  await recordSuccess(state.attemptId);
  return "ok";
}

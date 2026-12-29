"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/guard";
import { describeFailure } from "@/lib/db/failure";
import { revokeAllConnections } from "@/lib/db/queries/mcp-connections";

// See planning/decisions.md#D-050

export type CutAccessResult = { ok: true } | { ok: false; message: string };

export async function cutAccessAction(): Promise<CutAccessResult> {
  await requireOwner();
  try {
    await revokeAllConnections();
  } catch (error) {
    return { ok: false, message: describeFailure("cut access", error) };
  }
  revalidatePath("/settings");
  return { ok: true };
}

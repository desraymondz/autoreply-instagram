"use client";

import { Plugs } from "@phosphor-icons/react/ssr";
import { useTransition } from "react";
import { cutAccessAction } from "@/app/(dashboard)/settings/mcp-actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";

// See planning/decisions.md#D-050

export function CutAccessButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost-destructive"
      loading={pending}
      loadingLabel="cutting access"
      onClick={() =>
        startTransition(async () => {
          const result = await cutAccessAction();
          if (result.ok) toast.success("claude is disconnected");
          else toast.error(result.message);
        })
      }
    >
      <Plugs size={18} aria-hidden />
      cut access
    </Button>
  );
}

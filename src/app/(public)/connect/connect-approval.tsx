"use client";

import { useActionState } from "react";
import { Banner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { approveConnection, type ConnectState } from "./actions";

// See planning/decisions.md#D-050

const messages = {
  invalid: "wrong username or password",
  locked: "too many tries. wait 15 minutes, then try again.",
  database:
    "couldn't save this. if you just updated the app, run npm run db:migrate first.",
  request: "this connect link isn't valid. start again from claude.",
} as const;

export function ConnectApproval({
  request,
  cancelUrl,
}: {
  request: Record<string, string>;
  cancelUrl: string;
}) {
  const [state, action, pending] = useActionState<ConnectState, FormData>(
    approveConnection,
    {},
  );
  return (
    <form action={action} className="flex flex-col gap-4">
      {Object.entries(request).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex flex-col gap-1">
        <Label htmlFor="username">username</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={pending}
          defaultValue={state.username}
          key={state.username ?? ""}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="password">password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={pending}
        />
      </div>
      {state.error ? (
        <Banner tone="danger">{messages[state.error]}</Banner>
      ) : null}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={pending}
        loadingLabel="connecting"
      >
        connect claude
      </Button>
      <Button asChild variant="ghost" size="lg" className="w-full">
        <a href={cancelUrl}>cancel</a>
      </Button>
    </form>
  );
}

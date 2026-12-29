import { Check, Plugs, X } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { Banner } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { getSetupErrors } from "@/lib/env";
import {
  CLIENT_HOST,
  callbackUrl,
  parseAuthorizeRequest,
} from "@/lib/mcp/oauth";
import { ConnectApproval } from "./connect-approval";

// See planning/decisions.md#D-050 and #D-051

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "connect claude",
  referrer: "same-origin",
};

const CAN = [
  "see your posts, rules and stats",
  "read recent comments and usernames",
  "set up or edit rules, saved as paused",
  "pause a rule",
];
const CANNOT = [
  "switch a rule on",
  "delete anything",
  "send a DM",
  "see your instagram token or passwords",
];

function definedOnly(request: Record<string, string | undefined>) {
  return Object.fromEntries(
    Object.entries(request).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const request =
    getSetupErrors().length === 0
      ? parseAuthorizeRequest(await searchParams)
      : null;

  if (!request) {
    return (
      <Banner tone="danger">
        this connect link isn't valid. start again from claude: settings,
        connectors.
      </Banner>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col items-center gap-4 text-center">
        <div
          aria-hidden
          className="flex size-16 items-center justify-center rounded-md bg-nav text-primary"
        >
          <Plugs size={36} weight="fill" />
        </div>
        <h1 className="text-page-title text-text">connect claude?</h1>
        <p className="text-body text-text-muted">
          an account on <strong className="text-text">{CLIENT_HOST}</strong>{" "}
          wants to use this app.
        </p>
      </header>

      <Card className="grid gap-4">
        <div className="grid gap-2">
          <h2 className="text-label text-text">it can</h2>
          <ul className="grid gap-1 text-body text-text">
            {CAN.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check
                  size={20}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-success"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-2">
          <h2 className="text-label text-text">it can't</h2>
          <ul className="grid gap-1 text-body text-text">
            {CANNOT.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <X
                  size={20}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-danger"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Banner tone="warning">
        only continue if you just started this yourself in claude. if someone
        sent you this link, close the page.
      </Banner>

      <Card>
        <ConnectApproval
          request={definedOnly(request)}
          cancelUrl={callbackUrl(request, { error: "access_denied" })}
        />
      </Card>
    </div>
  );
}

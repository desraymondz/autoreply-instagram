import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { listConnections } from "@/lib/db/queries/mcp-connections";
import { getEnv } from "@/lib/env";
import { resourceUrl } from "@/lib/mcp/oauth";
import { CopyButton } from "./copy-button";
import { CutAccessButton } from "./cut-access-button";
import { formatRelative } from "./format";

// See planning/01-prd.md#f-013-mcp-analytics-server-v1, planning/decisions.md#D-050 and #D-051

export async function McpPanel() {
  const url = resourceUrl();
  const connections = await listConnections().catch(() => null);
  return (
    <Card id="claude" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>claude</CardTitle>
        {connections ? (
          <Badge tone={connections.length > 0 ? "success" : "neutral"}>
            {connections.length > 0 ? "connected" : "not connected"}
          </Badge>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-1">
          <span className="text-label text-text">connector link</span>
          <div className="flex gap-2">
            <Input mono readOnly value={url} aria-label="connector link" />
            <CopyButton value={url} label="copy connector link" />
          </div>
          <p className="text-caption text-text-muted">
            in claude, open settings, connectors, add custom connector and paste
            this. it has no secret in it: you approve with your password.
          </p>
        </div>
        {connections === null ? (
          <p className="text-body text-text">
            couldn't load connections. run{" "}
            <code className="font-mono">npm run db:migrate</code>, then reload.
          </p>
        ) : connections.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ul className="grid gap-1 text-body text-text">
              {connections.map((c) => (
                <li key={c.id}>
                  approved {formatRelative(c.createdAt)}, last used{" "}
                  {c.lastUsedAt ? formatRelative(c.lastUsedAt) : "never"}
                </li>
              ))}
            </ul>
            <CutAccessButton />
          </div>
        ) : null}
        <p className="text-caption text-text-muted">
          claude can set up rules, but only you can switch them on.
          {getEnv().MCP_TOKEN
            ? " MCP_TOKEN is also set: it works like a password for claude code, and cut access does not stop it. remove it from your env vars if you don't use it."
            : null}
        </p>
      </CardContent>
    </Card>
  );
}

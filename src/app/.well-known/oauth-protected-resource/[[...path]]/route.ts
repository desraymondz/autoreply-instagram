import { getEnv } from "@/lib/env";
import { MCP_SCOPE, resourceUrl } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    resource: resourceUrl(),
    authorization_servers: [getEnv().APP_URL],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ["header"],
  });
}

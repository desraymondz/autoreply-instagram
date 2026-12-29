import { withMcpAuth } from "mcp-handler";
import { getEnv } from "@/lib/env";
import { verifyMcpToken } from "@/lib/mcp/auth";
import { mcpHandler } from "@/lib/mcp/handler";
import { MCP_SCOPE, RESOURCE_METADATA_PATH } from "@/lib/mcp/oauth";

// See planning/01-prd.md#f-013-mcp-analytics-server-v1 and planning/decisions.md#D-050

export const dynamic = "force-dynamic";

function handle(req: Request) {
  return withMcpAuth(mcpHandler, verifyMcpToken, {
    required: true,
    requiredScopes: [MCP_SCOPE],
    resourceMetadataPath: RESOURCE_METADATA_PATH,
    resourceUrl: getEnv().APP_URL,
  })(req);
}

export { handle as GET, handle as POST, handle as DELETE };

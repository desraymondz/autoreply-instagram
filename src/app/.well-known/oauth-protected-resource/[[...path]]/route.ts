import { getEnv } from "@/lib/env";
import { MCP_SCOPE, resourceUrl } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await ctx.params;
  if (path && path.join("/") !== "api/mcp") {
    return new Response("Not found", { status: 404 });
  }
  return Response.json({
    resource: resourceUrl(),
    authorization_servers: [getEnv().APP_URL],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ["header"],
  });
}

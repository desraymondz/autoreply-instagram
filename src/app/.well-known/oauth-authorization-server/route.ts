import { getEnv } from "@/lib/env";
import { MCP_SCOPE } from "@/lib/mcp/oauth";

// See planning/decisions.md#D-050

export const dynamic = "force-dynamic";

export function GET() {
  const { APP_URL } = getEnv();
  return Response.json({
    issuer: APP_URL,
    authorization_endpoint: `${APP_URL}/connect`,
    token_endpoint: `${APP_URL}/api/oauth/token`,
    scopes_supported: [MCP_SCOPE],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  });
}

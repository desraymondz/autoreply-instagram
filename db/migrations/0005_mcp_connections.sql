CREATE TABLE "autoreply"."mcp_connections" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "autoreply"."mcp_connections_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" text NOT NULL,
	"owner_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"code_hash" text NOT NULL,
	"code_challenge" text NOT NULL,
	"code_expires_at" timestamp with time zone NOT NULL,
	"code_used_at" timestamp with time zone,
	"redirect_uri" text NOT NULL,
	"family_hash" text,
	"access_hash" text,
	"access_expires_at" timestamp with time zone,
	"refresh_hash" text,
	"refresh_expires_at" timestamp with time zone,
	"previous_refresh_hash" text,
	"refreshed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_connections_code_hash_uq" ON "autoreply"."mcp_connections" USING btree ("code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_connections_access_hash_uq" ON "autoreply"."mcp_connections" USING btree ("access_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_connections_refresh_hash_uq" ON "autoreply"."mcp_connections" USING btree ("refresh_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_connections_family_hash_uq" ON "autoreply"."mcp_connections" USING btree ("family_hash");--> statement-breakpoint
ALTER TABLE "autoreply"."mcp_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "autoreply"."mcp_connections" TO autoreply_app;--> statement-breakpoint
GRANT USAGE, SELECT ON SEQUENCE "autoreply"."mcp_connections_id_seq" TO autoreply_app;--> statement-breakpoint
CREATE POLICY autoreply_app_all ON "autoreply"."mcp_connections" FOR ALL TO autoreply_app USING (true) WITH CHECK (true);

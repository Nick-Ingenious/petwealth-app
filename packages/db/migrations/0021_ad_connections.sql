CREATE TABLE IF NOT EXISTS "ad_connections" (
	"platform" "ad_platform" PRIMARY KEY NOT NULL,
	"refresh_token_enc" text NOT NULL,
	"account_email" text,
	"available_accounts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"selected_accounts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"connected_by_staff_id" uuid,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ad_connections" ADD CONSTRAINT "ad_connections_connected_by_staff_id_staff_users_id_fk" FOREIGN KEY ("connected_by_staff_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
INSERT INTO "role_permissions" ("role","permission") SELECT "key",'acquisition.manage' FROM "roles" WHERE "key"='manager' ON CONFLICT DO NOTHING;

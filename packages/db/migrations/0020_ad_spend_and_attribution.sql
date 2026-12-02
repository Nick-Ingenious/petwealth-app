-- Guarded with IF NOT EXISTS: this was migration 0019 on the PR branch before main took that number,
-- so preview databases may already have it applied.
DO $$ BEGIN
	CREATE TYPE "public"."ad_platform" AS ENUM('google', 'meta');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_spend_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform" "ad_platform" NOT NULL,
	"account_id" text NOT NULL,
	"campaign_id" text NOT NULL,
	"campaign_name" text NOT NULL,
	"date" date NOT NULL,
	"spend_cents" integer NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"platform_conversions" real DEFAULT 0 NOT NULL,
	"platform_conversion_value_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ad_sync_state" (
	"platform" "ad_platform" PRIMARY KEY NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"rows" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "acquisition_channel" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "landing_site" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "referring_site" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "utm_source" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "utm_medium" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "utm_campaign" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "gclid" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "fbclid" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ad_spend_daily_campaign_day_idx" ON "ad_spend_daily" USING btree ("platform","account_id","campaign_id","date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ad_spend_daily_date_idx" ON "ad_spend_daily" USING btree ("date");--> statement-breakpoint
-- Managers hold every permission except permissions.manage, so give them the new page too.
INSERT INTO "role_permissions" ("role", "permission") SELECT "key", 'acquisition.view' FROM "roles" WHERE "key" = 'manager' ON CONFLICT DO NOTHING;

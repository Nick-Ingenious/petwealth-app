-- Idempotent: preview databases ran this change earlier as 0028_notification_settings.
DO $$ BEGIN
	CREATE TYPE "public"."log_reminder_frequency" AS ENUM('off', 'daily', 'weekly');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notification_settings" (
	"customer_id" uuid PRIMARY KEY NOT NULL,
	"log_reminders" "log_reminder_frequency" DEFAULT 'daily' NOT NULL,
	"kit_reminders" boolean DEFAULT true NOT NULL,
	"kit_updates" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
-- Those preview databases skip 0028_month6_panel_choice (dated before the old 0028), so add it here too. No-op elsewhere.
ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "month6_panel_choice" "panel";

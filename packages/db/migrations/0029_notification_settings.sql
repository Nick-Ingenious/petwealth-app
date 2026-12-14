CREATE TYPE "public"."log_reminder_frequency" AS ENUM('off', 'daily', 'weekly');--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"customer_id" uuid PRIMARY KEY NOT NULL,
	"log_reminders" "log_reminder_frequency" DEFAULT 'daily' NOT NULL,
	"kit_reminders" boolean DEFAULT true NOT NULL,
	"kit_updates" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
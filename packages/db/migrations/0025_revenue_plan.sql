CREATE TYPE "public"."sales_channel" AS ENUM('dtc', 'pawp', 'kennel_connection', 'retail', 'vet', 'independents');--> statement-breakpoint
CREATE TABLE "revenue_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"month" date NOT NULL,
	"channel" "sales_channel" NOT NULL,
	"cents" integer NOT NULL,
	"updated_by_staff_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revenue_plan_first_of_month" CHECK (extract(day from "revenue_plan"."month") = 1)
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shopify_tags" text[];--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shopify_source_name" text;--> statement-breakpoint
ALTER TABLE "wholesale_accounts" ADD COLUMN "channel" "sales_channel" DEFAULT 'independents' NOT NULL;--> statement-breakpoint
ALTER TABLE "revenue_plan" ADD CONSTRAINT "revenue_plan_updated_by_staff_id_staff_users_id_fk" FOREIGN KEY ("updated_by_staff_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "revenue_plan_month_channel_idx" ON "revenue_plan" USING btree ("month","channel");--> statement-breakpoint
UPDATE "wholesale_accounts" SET "channel" = 'retail' WHERE lower("name") LIKE '%chewy%';
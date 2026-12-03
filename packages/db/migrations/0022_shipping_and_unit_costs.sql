CREATE TYPE "public"."unit_cost_component" AS ENUM('unit', 'air_freight', 'ship_to_customer', 'return_ship', 'lab_processing');--> statement-breakpoint
CREATE TABLE "unit_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item" text NOT NULL,
	"component" "unit_cost_component" NOT NULL,
	"effective_from" date NOT NULL,
	"cents" integer NOT NULL,
	"created_by_staff_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "cost_cents" integer;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "cost_source" text;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "cost_detail" jsonb;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "cost_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shipments" ADD COLUMN "cost_error" text;--> statement-breakpoint
ALTER TABLE "unit_costs" ADD CONSTRAINT "unit_costs_created_by_staff_id_staff_users_id_fk" FOREIGN KEY ("created_by_staff_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_costs_item_component_from_idx" ON "unit_costs" USING btree ("item","component","effective_from");
CREATE TYPE "public"."membership_plan" AS ENUM('complete', 'essentials');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('active', 'cancelled');--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"pet_id" uuid,
	"plan" "membership_plan" NOT NULL,
	"species" "species" NOT NULL,
	"first_panel" "panel",
	"status" "membership_status" DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"current_period_start" timestamp with time zone NOT NULL,
	"renews_at" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"shopify_order_id" text NOT NULL,
	"last_shopify_order_id" text NOT NULL,
	"shopify_subscription_contract_id" text,
	"month6_kit_period_start" timestamp with time zone,
	"month6_kit_draft_order_id" text,
	"month6_kit_shopify_order_id" text,
	"month6_kit_created_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_shopifyOrderId_unique" UNIQUE("shopify_order_id"),
	CONSTRAINT "memberships_shopifySubscriptionContractId_unique" UNIQUE("shopify_subscription_contract_id")
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memberships_customer_idx" ON "memberships" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "memberships_pet_idx" ON "memberships" USING btree ("pet_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_active_pet_idx" ON "memberships" USING btree ("pet_id") WHERE "memberships"."status" = 'active';
CREATE TYPE "public"."kit_close_reason" AS ENUM('damaged_in_transit', 'lost_in_transit', 'unable_to_process');--> statement-breakpoint
ALTER TYPE "public"."kit_status" ADD VALUE 'closed';--> statement-breakpoint
ALTER TABLE "kits" ADD COLUMN "close_reason" "kit_close_reason";--> statement-breakpoint
ALTER TABLE "kits" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kits" ADD COLUMN "replaced_by_kit_id" uuid;--> statement-breakpoint
ALTER TABLE "kits" ADD CONSTRAINT "kits_replaced_by_kit_id_kits_id_fk" FOREIGN KEY ("replaced_by_kit_id") REFERENCES "public"."kits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kits_replaced_by_idx" ON "kits" USING btree ("replaced_by_kit_id");
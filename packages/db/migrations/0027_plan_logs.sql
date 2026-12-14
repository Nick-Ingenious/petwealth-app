CREATE TYPE "public"."pet_log_kind" AS ENUM('brush', 'symptom', 'note');--> statement-breakpoint
CREATE TABLE "pet_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"kind" "pet_log_kind" NOT NULL,
	"day" date NOT NULL,
	"symptom" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_plan_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"item_key" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pet_logs" ADD CONSTRAINT "pet_logs_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_logs" ADD CONSTRAINT "pet_logs_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_plan_checks" ADD CONSTRAINT "pet_plan_checks_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_plan_checks" ADD CONSTRAINT "pet_plan_checks_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pet_logs_pet_day_idx" ON "pet_logs" USING btree ("pet_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "pet_logs_brush_day_idx" ON "pet_logs" USING btree ("pet_id","day") WHERE "pet_logs"."kind" = 'brush';--> statement-breakpoint
CREATE UNIQUE INDEX "pet_plan_checks_pet_item_idx" ON "pet_plan_checks" USING btree ("pet_id","item_key");
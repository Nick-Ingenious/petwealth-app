ALTER TYPE "public"."pet_log_kind" ADD VALUE 'medicine';--> statement-breakpoint
CREATE TABLE "pet_medicine_doses" (
	"log_id" uuid PRIMARY KEY NOT NULL,
	"medicine_id" uuid,
	"name" text NOT NULL,
	"dose" text,
	"due_day" date,
	"due_time" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_medicine_reminders" (
	"medicine_id" uuid NOT NULL,
	"due_day" date NOT NULL,
	"due_time" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pet_medicine_reminders_medicine_id_due_day_due_time_pk" PRIMARY KEY("medicine_id","due_day","due_time")
);
--> statement-breakpoint
CREATE TABLE "pet_medicines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"name" text NOT NULL,
	"dose" text,
	"every" integer NOT NULL,
	"unit" text NOT NULL,
	"times" text[] NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"time_zone" text NOT NULL,
	"active_from" timestamp with time zone NOT NULL,
	"stopped_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "medicine_reminders" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "pet_medicine_id" uuid;--> statement-breakpoint
ALTER TABLE "pet_medicine_doses" ADD CONSTRAINT "pet_medicine_doses_log_id_pet_logs_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."pet_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_medicine_doses" ADD CONSTRAINT "pet_medicine_doses_medicine_id_pet_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."pet_medicines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_medicine_reminders" ADD CONSTRAINT "pet_medicine_reminders_medicine_id_pet_medicines_id_fk" FOREIGN KEY ("medicine_id") REFERENCES "public"."pet_medicines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_medicines" ADD CONSTRAINT "pet_medicines_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_medicines" ADD CONSTRAINT "pet_medicines_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pet_medicine_doses_slot_idx" ON "pet_medicine_doses" USING btree ("medicine_id","due_day","due_time");--> statement-breakpoint
CREATE INDEX "pet_medicines_pet_idx" ON "pet_medicines" USING btree ("pet_id");--> statement-breakpoint
CREATE INDEX "pet_medicines_active_idx" ON "pet_medicines" USING btree ("customer_id") WHERE "pet_medicines"."stopped_at" is null;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_pet_medicine_id_pet_medicines_id_fk" FOREIGN KEY ("pet_medicine_id") REFERENCES "public"."pet_medicines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_pet_medicine_idx" ON "notifications" USING btree ("pet_medicine_id");
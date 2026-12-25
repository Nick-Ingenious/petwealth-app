ALTER TYPE "public"."pet_log_kind" ADD VALUE 'shot';--> statement-breakpoint
CREATE TABLE "pet_record_files" (
	"record_id" uuid PRIMARY KEY NOT NULL,
	"content_base64" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"pet_id" uuid NOT NULL,
	"log_id" uuid,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pet_shot_reminders" (
	"pet_id" uuid NOT NULL,
	"shot_key" text NOT NULL,
	"due_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pet_shot_reminders_pet_id_shot_key_due_on_pk" PRIMARY KEY("pet_id","shot_key","due_on")
);
--> statement-breakpoint
CREATE TABLE "pet_shots" (
	"log_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"custom_name" text,
	"next_due_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "shot_reminders" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "pet_log_id" uuid;--> statement-breakpoint
ALTER TABLE "pet_record_files" ADD CONSTRAINT "pet_record_files_record_id_pet_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."pet_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_records" ADD CONSTRAINT "pet_records_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_records" ADD CONSTRAINT "pet_records_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_records" ADD CONSTRAINT "pet_records_log_id_pet_logs_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."pet_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_shot_reminders" ADD CONSTRAINT "pet_shot_reminders_pet_id_pets_id_fk" FOREIGN KEY ("pet_id") REFERENCES "public"."pets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pet_shots" ADD CONSTRAINT "pet_shots_log_id_pet_logs_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."pet_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pet_records_pet_idx" ON "pet_records" USING btree ("pet_id","created_at");--> statement-breakpoint
CREATE INDEX "pet_records_log_idx" ON "pet_records" USING btree ("log_id");--> statement-breakpoint
CREATE INDEX "pet_shots_next_due_idx" ON "pet_shots" USING btree ("next_due_on");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_pet_log_id_pet_logs_id_fk" FOREIGN KEY ("pet_log_id") REFERENCES "public"."pet_logs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_pet_log_idx" ON "notifications" USING btree ("pet_log_id");
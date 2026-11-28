CREATE TABLE "kit_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "kit_batches_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"species" "species" NOT NULL,
	"panel" "panel" NOT NULL,
	"quantity" integer NOT NULL,
	"first_code" text NOT NULL,
	"last_code" text NOT NULL,
	"lot_number" text,
	"mfg_date" date,
	"notes" text,
	"created_by_id" uuid,
	"created_by_label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kit_batches_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "kit_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"batch_id" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kit_batches" ADD CONSTRAINT "kit_batches_created_by_id_staff_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit_codes" ADD CONSTRAINT "kit_codes_batch_id_kit_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."kit_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kit_batches_created_idx" ON "kit_batches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "kit_codes_batch_idx" ON "kit_codes" USING btree ("batch_id","code");
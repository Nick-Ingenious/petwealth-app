CREATE TABLE "pet_log_photos" (
	"log_id" uuid PRIMARY KEY NOT NULL,
	"mime_type" text NOT NULL,
	"content_base64" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pet_log_photos" ADD CONSTRAINT "pet_log_photos_log_id_pet_logs_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."pet_logs"("id") ON DELETE cascade ON UPDATE no action;
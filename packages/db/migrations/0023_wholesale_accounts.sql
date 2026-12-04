CREATE TABLE "wholesale_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_by_staff_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "customer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "wholesale_account_id" uuid;--> statement-breakpoint
ALTER TABLE "wholesale_accounts" ADD CONSTRAINT "wholesale_accounts_created_by_staff_id_staff_users_id_fk" FOREIGN KEY ("created_by_staff_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wholesale_accounts_name_idx" ON "wholesale_accounts" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_wholesale_account_id_wholesale_accounts_id_fk" FOREIGN KEY ("wholesale_account_id") REFERENCES "public"."wholesale_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_wholesale_account_idx" ON "orders" USING btree ("wholesale_account_id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_or_wholesale_account" CHECK ("orders"."customer_id" is not null or "orders"."wholesale_account_id" is not null);
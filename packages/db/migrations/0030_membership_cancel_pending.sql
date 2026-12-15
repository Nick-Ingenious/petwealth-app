ALTER TABLE "memberships" ADD COLUMN IF NOT EXISTS "shopify_cancel_pending_at" timestamp with time zone;

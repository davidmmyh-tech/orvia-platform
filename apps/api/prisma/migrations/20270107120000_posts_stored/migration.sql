-- When a campaign's posts were stored: once, so a post a person removes does not come back,
-- and campaigns created before posts existed are found and stored by the worker's sweep.
ALTER TABLE "campaign_plans" ADD COLUMN "posts_stored_at" TIMESTAMP(3);

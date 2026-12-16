-- Social publishing (docs/features/social-publishing.md): a workspace's connected accounts, and
-- where each post stands on its way out.
CREATE TYPE "social_account_state" AS ENUM ('connected', 'reconnect_needed');
CREATE TYPE "post_publish_state" AS ENUM ('scheduled', 'publishing', 'published', 'failed', 'missed');

CREATE TABLE "social_accounts" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "channel" "PostChannel" NOT NULL,
    "provider" TEXT NOT NULL,
    "account_ref" TEXT NOT NULL,
    "handle" TEXT,
    "name" TEXT,
    "state" "social_account_state" NOT NULL DEFAULT 'connected',
    "tiktok_audience" TEXT,
    "tiktok_allow_comments" BOOLEAN,
    "connected_by_id" UUID,
    "connected_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "social_accounts_workspace_id_channel_key" ON "social_accounts"("workspace_id", "channel");
CREATE INDEX "social_accounts_provider_account_ref_idx" ON "social_accounts"("provider", "account_ref");

ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_connected_by_id_fkey" FOREIGN KEY ("connected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "posts"
    ADD COLUMN "publish_state" "post_publish_state" NOT NULL DEFAULT 'scheduled',
    ADD COLUMN "publish_reason" TEXT,
    ADD COLUMN "published_at" TIMESTAMP(3),
    ADD COLUMN "publish_url" TEXT,
    ADD COLUMN "provider_post_ref" TEXT,
    ADD COLUMN "publish_round" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "publish_attempts" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "publish_started_at" TIMESTAMP(3),
    ADD COLUMN "publish_retry_at" TIMESTAMP(3);

CREATE INDEX "posts_publish_state_scheduled_at_idx" ON "posts"("publish_state", "scheduled_at");
CREATE INDEX "posts_provider_post_ref_idx" ON "posts"("provider_post_ref");

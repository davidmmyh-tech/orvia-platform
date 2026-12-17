-- Social analytics (docs/features/social-analytics.md): where each connected account's history and
-- reads stand, the posts as they are on their channels, their numbers by day, each channel's days,
-- the day's readings and the weekly audience. Additive only.
-- CreateEnum
CREATE TYPE "social_history_state" AS ENUM ('waiting', 'importing', 'ready', 'failed');

-- CreateEnum
CREATE TYPE "social_audience_state" AS ENUM ('given', 'empty', 'not_given');

-- CreateEnum
CREATE TYPE "channel_post_kind" AS ENUM ('picture', 'video', 'carousel', 'text');

-- CreateEnum
CREATE TYPE "audience_kind" AS ENUM ('age', 'gender', 'country', 'city');

-- AlterEnum
ALTER TYPE "workspace_file_kind" ADD VALUE 'channel_picture';

-- AlterTable
ALTER TABLE "social_accounts" ADD COLUMN     "audience_due_at" TIMESTAMP(3),
ADD COLUMN     "audience_read_at" TIMESTAMP(3),
ADD COLUMN     "audience_state" "social_audience_state",
ADD COLUMN     "history_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "history_ended_at" TIMESTAMP(3),
ADD COLUMN     "history_import_ref" TEXT,
ADD COLUMN     "history_retry_at" TIMESTAMP(3),
ADD COLUMN     "history_started_at" TIMESTAMP(3),
ADD COLUMN     "history_state" "social_history_state" NOT NULL DEFAULT 'waiting',
ADD COLUMN     "numbers_due_at" TIMESTAMP(3),
ADD COLUMN     "numbers_failures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "numbers_read_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "channel_posts" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "channel" "PostChannel" NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "channel_post_id" TEXT,
    "post_id" UUID,
    "url" TEXT,
    "published_at" TIMESTAMP(3) NOT NULL,
    "text" TEXT,
    "kind" "channel_post_kind" NOT NULL,
    "file_id" UUID,
    "picture_tries" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "saves" INTEGER,
    "clicks" INTEGER,
    "average_watch_seconds" DOUBLE PRECISION,
    "completion_rate" DOUBLE PRECISION,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "channel_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_post_days" (
    "channel_post_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "impressions" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "saves" INTEGER,
    "clicks" INTEGER,

    CONSTRAINT "channel_post_days_pkey" PRIMARY KEY ("channel_post_id","day")
);

-- CreateTable
CREATE TABLE "channel_days" (
    "account_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "workspace_id" UUID NOT NULL,
    "channel" "PostChannel" NOT NULL,
    "followers" INTEGER,
    "impressions" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "saves" INTEGER,
    "clicks" INTEGER,
    "posts" INTEGER,

    CONSTRAINT "channel_days_pkey" PRIMARY KEY ("account_id","day")
);

-- CreateTable
CREATE TABLE "channel_readings" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "followers" INTEGER,
    "impressions" INTEGER,
    "reach" INTEGER,
    "views" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "saves" INTEGER,
    "clicks" INTEGER,

    CONSTRAINT "channel_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_audience" (
    "account_id" UUID NOT NULL,
    "read_on" DATE NOT NULL,
    "kind" "audience_kind" NOT NULL,
    "segment" TEXT NOT NULL,
    "share" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "channel_audience_pkey" PRIMARY KEY ("account_id","read_on","kind","segment")
);

-- CreateIndex
CREATE UNIQUE INDEX "channel_posts_post_id_key" ON "channel_posts"("post_id");

-- CreateIndex
CREATE INDEX "channel_posts_account_id_channel_post_id_idx" ON "channel_posts"("account_id", "channel_post_id");

-- CreateIndex
CREATE INDEX "channel_posts_workspace_id_published_at_idx" ON "channel_posts"("workspace_id", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "channel_posts_account_id_provider_ref_key" ON "channel_posts"("account_id", "provider_ref");

-- CreateIndex
CREATE INDEX "channel_post_days_day_idx" ON "channel_post_days"("day");

-- CreateIndex
CREATE INDEX "channel_days_workspace_id_day_idx" ON "channel_days"("workspace_id", "day");

-- CreateIndex
CREATE INDEX "channel_days_day_idx" ON "channel_days"("day");

-- CreateIndex
CREATE INDEX "channel_readings_account_id_at_idx" ON "channel_readings"("account_id", "at");

-- CreateIndex
CREATE INDEX "channel_readings_at_idx" ON "channel_readings"("at");

-- CreateIndex
CREATE INDEX "channel_audience_read_on_idx" ON "channel_audience"("read_on");

-- CreateIndex
CREATE INDEX "social_accounts_numbers_due_at_idx" ON "social_accounts"("numbers_due_at");

-- AddForeignKey
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_posts" ADD CONSTRAINT "channel_posts_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "workspace_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_post_days" ADD CONSTRAINT "channel_post_days_channel_post_id_fkey" FOREIGN KEY ("channel_post_id") REFERENCES "channel_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_days" ADD CONSTRAINT "channel_days_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_days" ADD CONSTRAINT "channel_days_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_readings" ADD CONSTRAINT "channel_readings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_audience" ADD CONSTRAINT "channel_audience_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "social_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


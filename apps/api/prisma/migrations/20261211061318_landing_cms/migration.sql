-- CreateEnum
CREATE TYPE "landing_deploy_status" AS ENUM ('queued', 'running', 'succeeded', 'failed', 'skipped');

-- CreateTable
CREATE TABLE "content_entries" (
    "key" TEXT NOT NULL,
    "draft" JSONB NOT NULL,
    "draft_version" INTEGER NOT NULL DEFAULT 1,
    "draft_updated_at" TIMESTAMP(3) NOT NULL,
    "draft_updated_by_id" UUID,
    "published_version" INTEGER,
    "published_draft_version" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_entries_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "content_versions" (
    "id" UUID NOT NULL,
    "entry_key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL,
    "published_by_id" UUID,
    "rolled_back_from" INTEGER,

    CONSTRAINT "content_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "landing_deploys" (
    "id" UUID NOT NULL,
    "status" "landing_deploy_status" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error_code" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "requested_by_id" UUID,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "landing_deploys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_versions_entry_key_version_key" ON "content_versions"("entry_key", "version");

-- CreateIndex
CREATE INDEX "landing_deploys_status_idx" ON "landing_deploys"("status");

-- CreateIndex
CREATE INDEX "landing_deploys_requested_at_idx" ON "landing_deploys"("requested_at");

-- AddForeignKey
ALTER TABLE "content_entries" ADD CONSTRAINT "content_entries_draft_updated_by_id_fkey" FOREIGN KEY ("draft_updated_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_entry_key_fkey" FOREIGN KEY ("entry_key") REFERENCES "content_entries"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landing_deploys" ADD CONSTRAINT "landing_deploys_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

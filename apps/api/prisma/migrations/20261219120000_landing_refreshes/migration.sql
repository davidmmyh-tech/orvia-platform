-- The table records a refresh of the landing (a revalidate call), not a deploy: the landing is a
-- server since 2026-12-11. A rename only: no data changes.
ALTER TABLE "landing_deploys" RENAME TO "landing_refreshes";
ALTER TYPE "landing_deploy_status" RENAME TO "landing_refresh_status";
ALTER TABLE "landing_refreshes" RENAME CONSTRAINT "landing_deploys_pkey" TO "landing_refreshes_pkey";
ALTER TABLE "landing_refreshes" RENAME CONSTRAINT "landing_deploys_requested_by_id_fkey" TO "landing_refreshes_requested_by_id_fkey";
ALTER INDEX "landing_deploys_status_idx" RENAME TO "landing_refreshes_status_idx";
ALTER INDEX "landing_deploys_requested_at_idx" RENAME TO "landing_refreshes_requested_at_idx";

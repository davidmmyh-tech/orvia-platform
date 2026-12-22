-- Everything the team writes or makes can be rated (docs/features/output-feedback.md, plan 15 stage 1).
ALTER TYPE "output_kind" ADD VALUE 'role_reply';
ALTER TYPE "output_kind" ADD VALUE 'campaign_plan';
ALTER TYPE "output_kind" ADD VALUE 'task_draft';
ALTER TYPE "output_kind" ADD VALUE 'draft_picture';
ALTER TYPE "output_kind" ADD VALUE 'product_draft';
ALTER TYPE "output_kind" ADD VALUE 'site_fill';
ALTER TYPE "output_kind" ADD VALUE 'page_run';

-- Which model made each draft, copied into a rating of it. Older ones stay unknown.
ALTER TABLE "role_chat_messages" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "campaign_plans" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "task_drafts" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "task_draft_pictures" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "product_drafts" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "store_site_fills" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;
ALTER TABLE "store_page_runs" ADD COLUMN "model" TEXT, ADD COLUMN "provider" TEXT;

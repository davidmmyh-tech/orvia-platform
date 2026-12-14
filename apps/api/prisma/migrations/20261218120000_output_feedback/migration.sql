-- CreateEnum
CREATE TYPE "output_kind" AS ENUM ('chat_reply');

-- CreateEnum
CREATE TYPE "feedback_rating" AS ENUM ('good', 'not_good');

-- CreateEnum
CREATE TYPE "feedback_reason" AS ENUM ('wrong_language', 'wrong_facts', 'off_brand', 'broken_text', 'wrong_product', 'unsafe', 'other');

-- CreateEnum
CREATE TYPE "feedback_status" AS ENUM ('new', 'reviewed');

-- CreateTable
CREATE TABLE "output_feedback" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "output_kind" "output_kind" NOT NULL,
    "output_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "model" TEXT,
    "provider" TEXT,
    "role" TEXT,
    "credits" INTEGER,
    "rating" "feedback_rating" NOT NULL,
    "report_reason" "feedback_reason",
    "notes" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "status" "feedback_status" NOT NULL DEFAULT 'new',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "staff_note" TEXT,

    CONSTRAINT "output_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "output_feedback_created_at_id_idx" ON "output_feedback"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "output_feedback_workspace_id_idx" ON "output_feedback"("workspace_id");

-- CreateIndex
CREATE INDEX "output_feedback_model_created_at_idx" ON "output_feedback"("model", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "output_feedback_output_kind_output_id_created_by_id_key" ON "output_feedback"("output_kind", "output_id", "created_by_id");

-- AddForeignKey
ALTER TABLE "output_feedback" ADD CONSTRAINT "output_feedback_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "output_feedback" ADD CONSTRAINT "output_feedback_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "output_feedback" ADD CONSTRAINT "output_feedback_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


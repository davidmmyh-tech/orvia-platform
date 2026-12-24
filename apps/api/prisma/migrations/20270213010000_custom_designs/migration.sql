-- Custom designs (docs/features/sites/custom-designs.md): requests and their references, the
-- private templates each account may choose, the default price, a package's free designs, a
-- gift of free designs, the design payment's purpose and the reference pictures' file kind.

-- CreateEnum
CREATE TYPE "design_request_status" AS ENUM ('submitted', 'in_review', 'awaiting_payment', 'in_progress', 'ready', 'changes_requested', 'delivered', 'declined', 'cancelled');
-- CreateEnum
CREATE TYPE "design_paid_with" AS ENUM ('free', 'payment');
-- AlterEnum
ALTER TYPE "limit_feature" ADD VALUE 'customDesigns';
-- AlterEnum
ALTER TYPE "payment_purpose" ADD VALUE 'custom_design';
-- AlterEnum
ALTER TYPE "workspace_file_kind" ADD VALUE 'design_reference';
-- AlterTable
ALTER TABLE "package_versions" ADD COLUMN     "custom_designs" INTEGER NOT NULL DEFAULT 0;
-- AlterTable
ALTER TABLE "workspace_files" ADD COLUMN     "design_reference_id" UUID;
-- CreateTable
CREATE TABLE "design_requests" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "requested_by_id" UUID,
    "status" "design_request_status" NOT NULL DEFAULT 'submitted',
    "status_since" TIMESTAMP(3) NOT NULL,
    "pages" TEXT[],
    "notes" TEXT NOT NULL,
    "price" INTEGER,
    "price_reason" TEXT,
    "decline_reason" TEXT,
    "paid_with" "design_paid_with",
    "payment_id" UUID,
    "template_key" TEXT,
    "changes" TEXT,
    "changes_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "ready_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    CONSTRAINT "design_requests_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "design_references" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 0,
    "position" INTEGER NOT NULL,
    "url" TEXT,
    "note" TEXT NOT NULL,
    "picture_removed_at" TIMESTAMP(3),
    CONSTRAINT "design_references_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "template_grants" (
    "template_key" TEXT NOT NULL,
    "account_id" UUID NOT NULL,
    "request_id" UUID,
    "granted_by_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "template_grants_pkey" PRIMARY KEY ("template_key","account_id")
);
-- CreateTable
CREATE TABLE "design_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "price" INTEGER,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,
    CONSTRAINT "design_settings_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "design_requests_payment_id_key" ON "design_requests"("payment_id");
-- CreateIndex
CREATE INDEX "design_requests_status_status_since_idx" ON "design_requests"("status", "status_since");
-- CreateIndex
CREATE INDEX "design_requests_workspace_id_created_at_idx" ON "design_requests"("workspace_id", "created_at");
-- CreateIndex
CREATE INDEX "design_requests_account_id_idx" ON "design_requests"("account_id");
-- CreateIndex
CREATE INDEX "design_requests_ended_at_idx" ON "design_requests"("ended_at");
-- CreateIndex
CREATE INDEX "design_references_request_id_round_position_idx" ON "design_references"("request_id", "round", "position");
-- CreateIndex
CREATE INDEX "template_grants_account_id_idx" ON "template_grants"("account_id");
-- CreateIndex
CREATE UNIQUE INDEX "workspace_files_design_reference_id_key" ON "workspace_files"("design_reference_id");
-- AddForeignKey
ALTER TABLE "design_requests" ADD CONSTRAINT "design_requests_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "design_requests" ADD CONSTRAINT "design_requests_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "design_requests" ADD CONSTRAINT "design_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "design_requests" ADD CONSTRAINT "design_requests_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "design_references" ADD CONSTRAINT "design_references_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "design_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "template_grants" ADD CONSTRAINT "template_grants_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "template_grants" ADD CONSTRAINT "template_grants_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "design_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_design_reference_id_fkey" FOREIGN KEY ("design_reference_id") REFERENCES "design_references"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One row of settings, like the others.
ALTER TABLE "design_settings" ADD CONSTRAINT "design_settings_one_row" CHECK ("id" = 1);

-- One request per store until it ends (design-rules.ts, OPEN).
CREATE UNIQUE INDEX "design_requests_one_open" ON "design_requests"("workspace_id") WHERE "status" NOT IN ('delivered', 'declined', 'cancelled');

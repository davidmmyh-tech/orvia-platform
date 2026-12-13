-- CreateEnum
CREATE TYPE "retention_run_mode" AS ENUM ('live', 'dry');

-- CreateEnum
CREATE TYPE "retention_run_status" AS ENUM ('ok', 'failed', 'paused');

-- CreateTable
CREATE TABLE "retention_runs" (
    "id" UUID NOT NULL,
    "rule_id" TEXT NOT NULL,
    "mode" "retention_run_mode" NOT NULL,
    "status" "retention_run_status" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3) NOT NULL,
    "rows_deleted" INTEGER NOT NULL DEFAULT 0,
    "rows_anonymised" INTEGER NOT NULL DEFAULT 0,
    "more_left" BOOLEAN NOT NULL DEFAULT false,
    "error_code" TEXT,
    "requested_by_id" UUID,

    CONSTRAINT "retention_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "retention_runs_rule_id_started_at_idx" ON "retention_runs"("rule_id", "started_at" DESC);

-- CreateIndex
CREATE INDEX "retention_runs_started_at_id_idx" ON "retention_runs"("started_at" DESC, "id" DESC);

-- Text moves to Runware (plan 08, step 2): the model is a setting, token prices are read from the
-- provider instead of typed by staff, and every call is kept with what it cost.
ALTER TABLE "ai_settings" DROP COLUMN "input_micro_usd_per_mtok",
DROP COLUMN "output_micro_usd_per_mtok",
ADD COLUMN "text_model" TEXT;

CREATE TABLE "ai_model_rates" (
    "model" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "input_micro_usd_per_mtok" INTEGER NOT NULL,
    "output_micro_usd_per_mtok" INTEGER NOT NULL,
    "cached_input_micro_usd_per_mtok" INTEGER,
    "cache_write_micro_usd_per_mtok" INTEGER,
    "cache" BOOLEAN NOT NULL,
    "thinking" BOOLEAN NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_model_rates_pkey" PRIMARY KEY ("model")
);

CREATE TABLE "ai_calls" (
    "id" UUID NOT NULL,
    "task_id" TEXT,
    "action" TEXT NOT NULL,
    "account_id" UUID,
    "workspace_id" UUID,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "finish" TEXT,
    "error_code" TEXT,
    "hold_micro_usd" INTEGER NOT NULL,
    "hold_credits" INTEGER NOT NULL,
    "cost_micro_usd" INTEGER NOT NULL,
    "cost_source" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "input_estimate" INTEGER NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "cached_tokens" INTEGER NOT NULL,
    "cache_write_tokens" INTEGER NOT NULL,
    "reasoning_tokens" INTEGER NOT NULL,
    "rate_input" INTEGER NOT NULL,
    "rate_output" INTEGER NOT NULL,
    "rate_cached_input" INTEGER,
    "rate_cache_write" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_calls_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ai_calls_status_check" CHECK ("status" IN ('complete', 'stopped', 'failed')),
    CONSTRAINT "ai_calls_cost_source_check" CHECK ("cost_source" IN ('provider', 'rates', 'estimate', 'none'))
);

CREATE INDEX "ai_calls_created_at_idx" ON "ai_calls"("created_at");
CREATE INDEX "ai_calls_provider_created_at_idx" ON "ai_calls"("provider", "created_at");
CREATE INDEX "ai_calls_account_id_idx" ON "ai_calls"("account_id");

ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

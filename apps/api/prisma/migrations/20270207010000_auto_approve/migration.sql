-- A role's drafts approved as soon as they are ready (plan 15, stage 5).
CREATE TABLE "role_auto_approvals" (
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "enabled_by_id" UUID,
    "enabled_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_auto_approvals_pkey" PRIMARY KEY ("workspace_id", "role")
);
ALTER TABLE "role_auto_approvals" ADD CONSTRAINT "role_auto_approvals_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_auto_approvals" ADD CONSTRAINT "role_auto_approvals_enabled_by_id_fkey" FOREIGN KEY ("enabled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "campaign_tasks" ADD COLUMN "approved_automatically" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "product_drafts" ADD COLUMN "approved_automatically" BOOLEAN NOT NULL DEFAULT false;

-- A workspace's own skills (docs/features/skills.md): what its people wrote about how their work
-- should be written and look, told to the roles each names. A new table; nothing to backfill.

-- CreateTable
CREATE TABLE "team_skills" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "roles" TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "team_skills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "team_skills_workspace_id_created_at_idx" ON "team_skills"("workspace_id", "created_at");

-- AddForeignKey
ALTER TABLE "team_skills" ADD CONSTRAINT "team_skills_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_skills" ADD CONSTRAINT "team_skills_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

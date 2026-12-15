-- Roles a workspace hired (plan 08 step 7).
CREATE TABLE "team_roles" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "hired_at" TIMESTAMP(3) NOT NULL,
    "hired_by_id" UUID,

    CONSTRAINT "team_roles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "team_roles_workspace_id_role_key" ON "team_roles"("workspace_id", "role");
CREATE INDEX "team_roles_role_idx" ON "team_roles"("role");

ALTER TABLE "team_roles" ADD CONSTRAINT "team_roles_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "team_roles" ADD CONSTRAINT "team_roles_hired_by_id_fkey" FOREIGN KEY ("hired_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

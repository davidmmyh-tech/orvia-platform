-- Every workspace starts with the whole team (decided 2026-12-15): a role with no row is hired.
-- A row is a person's choice: let go, or hired back. Rows from before are roles someone hired.
ALTER TABLE "team_roles" ADD COLUMN "hired" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "team_roles" RENAME COLUMN "hired_at" TO "changed_at";
ALTER TABLE "team_roles" RENAME COLUMN "hired_by_id" TO "changed_by_id";
ALTER TABLE "team_roles" RENAME CONSTRAINT "team_roles_hired_by_id_fkey" TO "team_roles_changed_by_id_fkey";

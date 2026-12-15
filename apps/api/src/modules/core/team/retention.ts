import { moduleRules, withParent } from "@/infra/retention/retention-rule";

/** The roles a workspace hired (docs/features/team-roles.md). */
export const teamRules = moduleRules("team", [
  withParent({
    id: "team.roles",
    model: "TeamRole",
    parent: "Workspace",
    personalData: false,
    description: "The roles a workspace hired are deleted with the workspace, or one at a time when a role is let go. When the person who hired a role is deleted, the role stays hired without them.",
  }),
]);

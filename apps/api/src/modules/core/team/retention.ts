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
  withParent({
    id: "team.campaign_plans",
    model: "CampaignPlan",
    parent: "Campaign",
    personalData: true,
    description: "A campaign's plan (its lines, written by the team and edited by people) goes with the campaign. When the person who asked for it or approved it is deleted, it stays without them.",
  }),
  withParent({
    id: "team.campaign_tasks",
    model: "CampaignTask",
    parent: "Campaign",
    personalData: true,
    description: "A campaign's tasks (what each asks a role to make) go with the campaign.",
  }),
]);

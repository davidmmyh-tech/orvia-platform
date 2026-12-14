import { moduleRules, withParent } from "@/infra/retention/retention-rule";

/** The workspace brief (docs/features/workspace-brief.md). */
export const briefRules = moduleRules("brief", [
  withParent({
    id: "brief.brief",
    model: "WorkspaceBrief",
    parent: "Workspace",
    personalData: false,
    description: "A workspace's brief (the business, audience, voice, goals, channels and rules) is deleted with the workspace. When the person who last changed it is deleted, the brief stays without them.",
  }),
  withParent({
    id: "brief.products",
    model: "BriefProduct",
    parent: "Workspace",
    personalData: false,
    description: "The products and services in a workspace's brief are deleted with the workspace.",
  }),
]);

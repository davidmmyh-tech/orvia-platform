import { moduleRules, withParent } from "@/infra/retention/retention-rule";

/** A workspace's connected social accounts (docs/features/social-publishing.md). */
export const socialRules = moduleRules("social", [
  withParent({
    id: "social.accounts",
    model: "SocialAccount",
    parent: "Workspace",
    personalData: true,
    description: "A workspace's connected social accounts (the channel, the account's handle and name) are deleted with the workspace, or one at a time when a person disconnects one, which also removes it at the social provider. When the person who connected one is deleted, it stays connected without them.",
  }),
]);

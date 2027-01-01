import { moduleRules, withParent } from "@/infra/retention/retention-rule";

/** What the team keeps (docs/features/team-roles.md, plan-and-tasks.md). */
export const teamRules = moduleRules("team", [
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
    parent: "Workspace",
    personalData: true,
    description: "A task (what it asks a role to make) goes with its campaign, and with the workspace. One a person asked for directly belongs to no campaign and goes with the workspace; when that person is deleted, it stays without them.",
  }),
  withParent({
    id: "team.task_drafts",
    model: "TaskDraft",
    parent: "CampaignTask",
    personalData: true,
    description: "A task's drafts (the text the team wrote; for a picture, its prompt) go with the task. The picture itself is a workspace file with its own rule.",
  }),
  withParent({
    id: "team.task_draft_pictures",
    model: "TaskDraftPicture",
    parent: "TaskDraft",
    personalData: true,
    description: "The pictures of a Designer's draft (what each was made from, its shape and its posts) go with the draft. The picture itself is a workspace file with its own rule.",
  }),
  withParent({
    id: "team.posts",
    model: "Post",
    parent: "Campaign",
    personalData: true,
    description: "A campaign's posts (the text the team wrote and people edited, and when they plan to post it) go with the campaign, or one at a time when a person removes one.",
  }),
  withParent({
    id: "team.role_chats",
    model: "RoleChat",
    parent: "Workspace",
    personalData: true,
    description: "A workspace's conversations with its roles are deleted with the workspace; one about a campaign goes with that campaign.",
  }),
  withParent({
    id: "team.role_chat_messages",
    model: "RoleChatMessage",
    parent: "RoleChat",
    personalData: true,
    description: "The messages of a conversation with a role (what people asked and what the role answered) go with the conversation.",
  }),
  withParent({
    id: "team.skills",
    model: "TeamSkill",
    parent: "Workspace",
    personalData: false,
    description: "A workspace's own skills (what its people wrote about how their work should be written and look) are deleted with the workspace. When the person who last changed one is deleted, it stays without them.",
  }),
]);

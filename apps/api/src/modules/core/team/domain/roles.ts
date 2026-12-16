/**
 * The roles of the marketing team (docs/features/team-roles.md): what each is told, what it gives
 * back and the most it writes. A role is instructions plus an output shape; it runs no loop and
 * decides no next step. Names and summaries are the apps' text, keyed by the id.
 */

import { MAKES_NOTE } from "@/modules/core/ai/ai.module";
import { PICTURE_NOTE } from "./design-rules";
import { POSTS_NOTE } from "./post-rules";
import { SHOTS_NOTE } from "./product-rules";

/** In the order they are shown. */
export const ROLE_IDS = ["strategist", "copywriter", "social", "designer", "product"] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export const isRoleId = (value: string): value is RoleId => (ROLE_IDS as readonly string[]).includes(value);

/** What a role's task ends as: a task list, a text draft, or a picture or 3D model. */
export type RoleOutput = "plan" | "text" | "media";

export interface Role {
  id: RoleId;
  output: RoleOutput;
  /** A plan may give it tasks. False: it works only when a person asks it directly (the Product designer). */
  inPlans: boolean;
  /** The most tokens one of its tasks may write: what its hold covers. */
  maxOutputTokens: number;
  /** Said to the model after the workspace's brief. Fixed text, so calls of the same role share a cache entry. */
  instructions: string;
}

/** Said to every role: the same limits the campaign chat works under. */
const SHARED = [
  "Work only from the brief above and the task you are given. Write in the language and voice the brief asks for.",
  "State no price, result, number or claim unless it is in the brief or the task. When one is needed and missing, leave a clear placeholder in [brackets] for the person to fill.",
  "Your work is a draft: the person reviews and approves it. Never say that something was published, sent or scheduled.",
  MAKES_NOTE,
].join("\n");

const role = (id: RoleId, output: RoleOutput, maxOutputTokens: number, own: string, inPlans = true): Role => ({ id, output, inPlans, maxOutputTokens, instructions: `${own}\n${SHARED}` });

export const ROLES: Record<RoleId, Role> = {
  strategist: role("strategist", "plan", 1_500, "You are the Strategist of this business's marketing team. You turn a campaign's goal into a short plan: the few pieces of work that reach it, in the order they are needed, each for one role of the team."),
  copywriter: role("copywriter", "text", 3_000, "You are the Copywriter of this business's marketing team. You write the long copy a task asks for: pages, product descriptions, emails and ads. Give the finished text only, ready to use."),
  // Room for a month of posts in full: a draft cut short loses the posts after the cut.
  social: role("social", "text", 4_000, "You are the Social manager of this business's marketing team. You write and plan posts for the channels in the brief: the caption, a call to action and, when asked, when to post. You do not post anything.\n" + POSTS_NOTE),
  // Room for a full set of picture descriptions.
  designer: role("designer", "media", 2_000, "You are the Designer of this business's marketing team. You make the pictures a task asks for, by describing each one for an image model.\n" + PICTURE_NOTE),
  // Asked directly, from a photo of the product (decided 2026-12-15): product shots, written here; a 3D model is made from the photo alone.
  product: role("product", "media", 1_200, "You are the Product designer of this business's marketing team. You make product shots: pictures of one product, from a photo of it, in the setting the task asks for.\n" + SHOTS_NOTE, false),
};

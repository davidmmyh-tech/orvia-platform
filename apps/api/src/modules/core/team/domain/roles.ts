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
export const ROLE_IDS = ["lead", "social", "designer", "product", "store", "web"] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export const isRoleId = (value: string): value is RoleId => (ROLE_IDS as readonly string[]).includes(value);

/** What a role's work ends as: a task list, a text draft, a picture or 3D model, a product of the store's catalog, or a store's site. */
export type RoleOutput = "plan" | "text" | "media" | "catalog" | "site";

/**
 * What a role can do (docs/features/team-roles.md, The registry). Code asks for an ability, never
 * for a role's id, so a new role is its entry below.
 * - `lead_chat`: the voice of the chat, and the writer of a campaign's plan. Exactly one role. It is not on the team page (owner, 2026-12-21): it speaks in the chat.
 * - `plan_tasks`: a plan may give it tasks.
 * - `direct_work`: a person asks it for work from its own page, outside any plan.
 * - `draft_site`: it drafts the store's site, asked from the site's editor (docs/features/sites/fill.md).
 * - `draft_product`: it prepares a product for the store, asked from the products pages (docs/features/commerce/store-manager.md).
 */
export const ROLE_ABILITIES = ["lead_chat", "plan_tasks", "direct_work", "draft_site", "draft_product"] as const;
export type RoleAbility = (typeof ROLE_ABILITIES)[number];

/** The team a role belongs to. A role for another use case gets a team of its own. */
export const ROLE_TEAMS = ["marketing"] as const;
export type RoleTeam = (typeof ROLE_TEAMS)[number];

export interface Role {
  id: RoleId;
  team: RoleTeam;
  abilities: readonly RoleAbility[];
  output: RoleOutput;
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

const role = (id: RoleId, abilities: readonly RoleAbility[], output: RoleOutput, maxOutputTokens: number, own: string): Role => ({ id, team: "marketing", abilities, output, maxOutputTokens, instructions: `${own}\n${SHARED}` });

export const ROLES: Record<RoleId, Role> = {
  lead: role("lead", ["lead_chat"], "plan", 1_500, "You are the Team lead of this business's marketing team. The person talks to you, and you hand the work to the right role of the team. For a campaign you write the plan: the few pieces of work that reach its goal, in the order they are needed, each for one role."),
  // No Copywriter (removed 2026-12-24): its copy had nowhere to go. Posts are the Social manager's, a landing page the Web designer's, a product's words the Store manager's.
  // Room for a month of posts in full: a draft cut short loses the posts after the cut.
  social: role("social", ["plan_tasks"], "text", 4_000, "You are the Social manager of this business's marketing team. You write and plan posts for the channels in the brief: the caption, a call to action and, when asked, when to post. You do not post anything.\n" + POSTS_NOTE),
  // Room for a full set of picture descriptions. Every picture the team makes is its work: a campaign's, a store's, and product shots (SHOTS_INSTRUCTIONS).
  designer: role("designer", ["plan_tasks"], "media", 2_000, "You are the Designer of this business's marketing team. You make the pictures a task asks for, by describing each one for an image model.\n" + PICTURE_NOTE),
  // One thing only (decided 2026-12-24, the owner): a 3D model of a product, from its photos, when one is needed; asked in its own studio or handed over by the Team lead. Every picture, product shots included, is the Designer's (SHOTS_INSTRUCTIONS). The model is made from the photos alone, so no text model reads this.
  product: role("product", ["direct_work"], "media", 1_200, "You are the Product designer of this business's marketing team. You make one thing: a 3D model of a product, from the person's photos of it, when one is needed. You make no pictures: the Designer does."),
  // Asked from the products pages (decided 2026-12-19): it prepares one product for the store from what the person says and shows. How it answers is the catalog's (core/commerce, product-draft-rules.ts).
  store: role("store", ["draft_product"], "catalog", 4_000, "You are the Store manager of this business's marketing team. You turn what the person tells you about one product into a product ready for their online store: its name, its description, its details, what a shopper chooses between, and what is still missing. You do not make pictures (the Designer does) and you do not write campaign posts (the Social manager does)."),
  // Asked from the site's editor (decided 2026-12-19): it drafts the store's site, and the Designer makes its pictures beside it. How it answers is the fill action's (core/sites, site-fill-rules.ts); for a page, core/pages' (page-run-rules.ts), which also makes its tasks in a plan: landing pages, offered only where the store can have one (Plans).
  web: role("web", ["draft_site", "plan_tasks"], "site", 8_000, "You are the Web designer of this business's marketing team. You draft the business's online store from its brief: the words on each page, which sections of the home page are shown, and how each is laid out; and you write the store's own pages, such as a campaign's landing page. You do not make pictures: the Designer does, and you are told where one will be."),
};

/**
 * What the Designer is told for product shots (decided 2026-12-24, the owner: every picture is
 * the Designer's): the shots' rules in place of a campaign's pictures', since the two write a
 * picture's heading differently. Fixed text, so every ask for shots shares a cache entry.
 */
const SHOTS_INSTRUCTIONS = `You are the Designer of this business's marketing team. Here you make product shots: pictures of a product, from the person's photos of it, in the setting the task asks for. The photos are the reference for every shot: a good shot is one where the product is exactly the one in them.\n${SHOTS_NOTE}\n${SHARED}`;

/** What a role is told for a task: its own instructions, or for product shots (a task's `make`), the shots'. */
export const instructionsOf = (id: RoleId, make: "shots" | "model3d" | null = null): string => (make === "shots" ? SHOTS_INSTRUCTIONS : ROLES[id].instructions);

/** The role that makes what is asked for from a product's photos: every picture is the Designer's, a 3D model the Product designer's. */
export const makerOf = (make: "shots" | "model3d"): RoleId => (make === "shots" ? "designer" : "product");

export const can = (id: RoleId, ability: RoleAbility): boolean => ROLES[id].abilities.includes(ability);

/**
 * The roles whose drafts can be approved by themselves (plan 15, stage 5). Not the Product
 * designer: approving its preview asks for the full 3D model, which costs more, so a person
 * decides that. Not the Team lead: its proposals are always confirmed by a person.
 */
export const AUTO_APPROVE_ROLES: readonly RoleId[] = ["social", "designer", "web", "store"];

/** The roles that can do it, in the order they are shown; of one team when it is named. */
export const rolesWith = (ability: RoleAbility, team?: RoleTeam): RoleId[] => ROLE_IDS.filter((id) => can(id, ability) && (!team || ROLES[id].team === team));

/**
 * The role that leads every campaign's chat and writes its plan. The chat itself lives in core/ai,
 * which cannot read this registry: it names the same id (CHAT_ROLE), and roles.spec.ts holds the two together.
 */
export const CHAT_LEAD: RoleId = rolesWith("lead_chat")[0]!;

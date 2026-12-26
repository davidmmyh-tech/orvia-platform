/**
 * What kind of work a task is (plan-and-tasks.md; videos.md, In a campaign's plan). Pure.
 * `make` alone does not say how a task was asked: a campaign's plan gives the Videographer a task
 * with `make` set too.
 */
import type { TaskWork } from "./task.service";

/** Asked of a role directly, from its studio or the chat, outside any campaign: named by what it makes, kept or discarded by the person. */
export const isDirect = (work: Pick<TaskWork, "campaignId" | "make">): boolean => !work.campaignId && work.make !== null;

/**
 * Whether a task is called by what it makes ("3D model", "Video") where it is told or shown: work
 * asked for directly is, its note standing under the name; a plan's task is called by what the
 * plan asked for, unless that is empty.
 */
export const namedByMake = (work: Pick<TaskWork, "campaignId" | "make" | "what">): boolean => work.make !== null && (isDirect(work) || work.what === "");

/** The text key of what work is called by, where it is called by what it makes (`namedByMake`); null: it is called by what was asked for (`what`). */
export const taskTitleKey = (work: Pick<TaskWork, "campaignId" | "make" | "what">) => (work.make !== null && namedByMake(work) ? (`team.product.make.${work.make}` as const) : null);

/** A 3D model whose preview was approved, and whose full model is not there yet. */
export const isMakingFull = (work: Pick<TaskWork, "make" | "full" | "draft">): boolean => work.make === "model3d" && work.full && work.draft?.preview === true;

/** The studio that shows work asked for directly beside its other requests: a 3D model's, a video's. Null for other work, which is on the Tasks page. */
export const studioOf = (work: Pick<TaskWork, "campaignId" | "make">): "/w/$workspaceId/team/product" | "/w/$workspaceId/team/video" | null =>
  !isDirect(work) ? null : work.make === "model3d" ? "/w/$workspaceId/team/product" : work.make === "video" ? "/w/$workspaceId/team/video" : null;

/**
 * Paused: the API keeps the task `queued` with why it could not start (`error`: no credits, no
 * plan, a switch that is off, a brief that is not complete), and tries it again by itself.
 */
export const isPaused = (work: Pick<TaskWork, "status"> & { error: string | null }): boolean => work.status === "queued" && Boolean(work.error);

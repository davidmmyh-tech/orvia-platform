/**
 * The template's films, asked of the Videographer by the fill action (docs/features/sites/fill.md,
 * "The film"). Pure: no database, no clock.
 */
import type { VideoSlot } from "@orvistra/templates";
import type { VideoAsk } from "@/modules/core/team/team.module";

/**
 * Why a film was not asked for, as a key the dashboard turns into text: `photo_missing` is a store
 * with no published product, or whose product has no photo (a film is never made up), and
 * `ai_video_closed` and `ai_media_closed` are the switches for videos and for pictures.
 */
export const VIDEO_ERRORS = ["photo_missing", "ai_video_closed", "ai_media_closed", "ai_unavailable", "plan_required", "credits_exhausted", "workspace_locked", "failed"] as const;
export type VideoError = (typeof VIDEO_ERRORS)[number];
export const videoErrorOf = (code: string | null | undefined): VideoError => ((VIDEO_ERRORS as readonly string[]).includes(code ?? "") ? (code as VideoError) : "failed");

/**
 * The pictures that stand where a template's films go, from the photos the person picked: the first
 * of them, in each place that has none. They show until a film is there, and stay when none is made.
 */
export const stillsFor = (slots: ReadonlyArray<Pick<VideoSlot, "plan">>, photos: readonly string[], has: (path: string) => boolean): Record<string, string> =>
  Object.fromEntries(photos[0] === undefined ? [] : slots.flatMap(({ plan }) => (plan.still && !has(plan.still) ? [[plan.still, photos[0]!]] : [])));

/** A film asked for: the setting it is for, and the task of the Videographer that makes it. */
export interface AskedVideo {
  path: string;
  taskId: string;
}

/** A run's stored films, read by rules that trust none of it. */
export const askedVideos = (stored: unknown): AskedVideo[] =>
  (Array.isArray(stored) ? stored : []).flatMap((item: unknown) => {
    const { path, taskId } = (item ?? {}) as Partial<AskedVideo>;
    return typeof path === "string" && typeof taskId === "string" ? [{ path, taskId }] : [];
  });

/**
 * A film as the Videographer is asked for it: the template's plan word for word, every scene drawn
 * from the product's own photos (at most as many as a scene takes). Silent, with nothing put on
 * it: the page writes its own words over it.
 */
export function filmAsk({ plan }: Pick<VideoSlot, "plan">, photos: readonly string[], photosMax: number): VideoAsk {
  const given = photos.slice(0, photosMax);
  return {
    shape: plan.shape,
    scroll: plan.scroll,
    note: plan.note,
    scenes: plan.scenes.map((line) => ({ kind: "product", photos: given, line })),
    sound: { music: { on: false }, voice: { on: false } },
    on: { logo: false, end: { on: false } },
  };
}

import type { FeedbackRating, FeedbackReason, FeedbackStatus } from "./ai-feedback.service";

/** Words and badge tones for feedback, shared by the list and the item. English only: the admin has no catalogs. */
export const RATING: Record<FeedbackRating, { label: string; tone: "ok" | "bad" }> = {
  good: { label: "Good", tone: "ok" },
  not_good: { label: "Not good", tone: "bad" },
};

export const REASON: Record<FeedbackReason, string> = {
  wrong_language: "Wrong language or dialect",
  wrong_facts: "Wrong or invented facts or prices",
  off_brand: "Off brand or off voice",
  broken_text: "Broken or unreadable text",
  wrong_product: "Wrong product",
  unsafe: "Unsafe or unsuitable",
  other: "Other",
};
export const REASONS = Object.keys(REASON) as FeedbackReason[];

export const STATUS: Record<FeedbackStatus, { label: string; tone: "warn" | "off" }> = {
  new: { label: "New", tone: "warn" },
  reviewed: { label: "Reviewed", tone: "off" },
};

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
/** A moment, in UTC: the filters count days in UTC. */
export const when = (iso: string): string => `${dateTime.format(new Date(iso))} UTC`;

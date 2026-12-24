/**
 * Words for the CMS: each entry's name, a refresh's status and failure reason, and field and option
 * labels. English only: the admin has no catalogs.
 */
import type { ContentKey } from "@orvistra/content/schemas";
import type { LandingRefresh } from "./cms.service";

export const ENTRY_LABELS: Record<ContentKey, string> = {
  contact: "Contact page",
  "legal.privacy": "Privacy policy",
  "legal.terms": "Terms of service",
  "legal.refund": "Refund and exchange policy",
};

export const REFRESH_STATUS_LABELS: Record<LandingRefresh["status"], string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

/** Text for a refresh's errorCode: `hook_timeout`, `hook_unreachable` or `hook_status_<status>`. */
export function refreshReason(errorCode: string): string {
  if (errorCode === "hook_timeout") return "The landing didn't answer in time.";
  if (errorCode === "hook_unreachable") return "The landing couldn't be reached.";
  const status = /^hook_status_(\d{3})$/.exec(errorCode)?.[1];
  return status ? `The landing answered ${status}.` : "The call to the landing failed.";
}

/** Names of the content fields in the editor; a field missing here shows its own name. */
const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  subtitle: "Subtitle",
  channels: "Channel",
  label: "Label",
  value: "Value",
  note: "Note",
  updated: "Last updated",
  intro: "Introduction",
  sections: "Section",
  heading: "Heading",
  paragraphs: "Paragraph",
};

/** Names of select options in the editor; an option missing here shows as it is. No entry has a select today. */
const OPTION_LABELS: Record<string, string> = {};

export const fieldLabel = (name: string): string => FIELD_LABELS[name] ?? name;
export const optionLabel = (option: string): string => OPTION_LABELS[option] ?? option;

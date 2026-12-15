/**
 * Words for the CMS: each entry's name, a refresh's status and failure reason, and field and option
 * labels. English only: the admin has no catalogs.
 */
import type { ContentKey } from "@orvia/content/schemas";
import type { LandingRefresh } from "./cms.service";

export const ENTRY_LABELS: Record<ContentKey, string> = {
  landing: "Landing page",
  contact: "Contact page",
  "legal.privacy": "Privacy policy",
  "legal.terms": "Terms of service",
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
  siteName: "Site name",
  nav: "Menu link",
  label: "Label",
  href: "Link",
  cta: "Button",
  signIn: "Sign in link",
  languageSwitch: "Language switch",
  themeSwitch: "Theme switch",
  toDark: "Switch to dark",
  toLight: "Switch to light",
  hero: "Hero",
  eyebrow: "Eyebrow",
  headline: "Headline",
  subheadline: "Subheadline",
  primaryCta: "Main button",
  secondaryCta: "Second button",
  room: "Team room preview",
  title: "Title",
  live: "Live label",
  tasks: "Task",
  agent: "Agent",
  task: "Task",
  status: "Status",
  tone: "Tone",
  approval: "Approval card",
  from: "From",
  draft: "Draft",
  approve: "Approve button",
  requestChanges: "Request changes button",
  how: "How it works",
  steps: "Step",
  body: "Text",
  team: "The team",
  subtitle: "Subtitle",
  agents: "Agent",
  id: "Id",
  name: "Name",
  summary: "Summary",
  closing: "Closing",
  footer: "Footer",
  copyright: "Copyright",
  links: "Link",
  description: "Description",
  updated: "Last updated",
  intro: "Introduction",
  sections: "Section",
  heading: "Heading",
  paragraphs: "Paragraph",
  channels: "Channel",
  value: "Value",
  note: "Note",
};

/** Names of select options in the editor; an option missing here shows as it is. */
const OPTION_LABELS: Record<string, string> = {
  strategist: "Strategist",
  copywriter: "Copywriter",
  designer: "Designer",
  "web-builder": "Web builder",
  social: "Social",
  analyst: "Analyst",
  done: "Done",
  working: "Working",
  queued: "Queued",
};

export const fieldLabel = (name: string): string => FIELD_LABELS[name] ?? name;
export const optionLabel = (option: string): string => OPTION_LABELS[option] ?? option;

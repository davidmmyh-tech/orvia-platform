/**
 * The rules of a campaign's posts (docs/features/posts-and-calendar.md): how the Social manager
 * writes each post in a draft, how an approved draft is split into posts kept in their parts,
 * and when each goes out. Pure, so each rule is tested alone.
 */
import { COUNTRY } from "@orvistra/content";
import { storeTimeZone } from "@orvistra/templates";
import { addDays, dayOf as dayAt, daysBetween, instantAt, offsetMinutes, zoneBehind } from "@/common/time/zone-days";
import type { PostChannel as StoredPostChannel } from "@/generated/prisma/client";
import type { BriefChannel } from "@/modules/core/brief/brief.module";
import { INSTAGRAM_HASHTAGS_MAX, POST_CRAFT } from "./post-kinds";

/**
 * Where a post can go (decided 2026-12-15): social channels only, each one a channel a brief can
 * name. The database keeps the same list as an enum, and these lines fail to compile when one
 * has a channel the other lacks.
 */
export const POST_CHANNELS = ["instagram", "facebook", "tiktok", "linkedin"] as const satisfies readonly BriefChannel[] & readonly StoredPostChannel[];
export type PostChannel = (typeof POST_CHANNELS)[number];
const everyStoredChannel: readonly PostChannel[] = [] as StoredPostChannel[];
void everyStoredChannel;

/** The longest caption of one post. */
export const POST_CAPTION_MAX = 5000;
/** The longest call to action: one short line. */
export const POST_CTA_MAX = 300;
/** The most hashtags on one post, and the longest one (without its #). */
export const POST_HASHTAGS_MAX = 30;
export const POST_HASHTAG_MAX = 100;
/** The most posts taken from one draft. */
export const POSTS_PER_DRAFT_MAX = 30;
/** What a draft of posts may take to write: the role's own cap (`base`), and more for a long set, so it is never cut or shortened to fit. Arabic takes more tokens a word. */
const POST_TOKENS = 500;
export const postsTokens = (base: number, posts: number | null): number => Math.max(base, (posts ?? 0) * POST_TOKENS);
/** The last day of a campaign the Social manager may plan a post for. */
export const SCHEDULE_DAY_MAX = 90;
/** The furthest ahead a post's own date is read as one: a year further out is a slip, not a plan. */
export const SCHEDULE_DATE_DAYS_MAX = 366;
/** The furthest a person's clock is from UTC, in minutes, either way (UTC+14, UTC-12). */
export const UTC_OFFSET_MIN = -840;
export const UTC_OFFSET_MAX = 720;
/** The time a post planned for a day with no time goes out. */
export const SCHEDULE_TIME_DEFAULT = "09:00";
/** The longest stretch of days one calendar read covers: a month's page with its edges. */
export const CALENDAR_DAYS_MAX = 62;

/**
 * The channels where a post is a video before it is a picture (docs/features/posts-and-calendar.md,
 * A post's video): a campaign's video goes on its posts there even when they have a picture,
 * which then is the video's cover.
 */
export const VIDEO_FIRST_CHANNELS: readonly PostChannel[] = ["instagram", "tiktok"];

/**
 * Whether a campaign's video goes on a post by itself: on a video-first channel always; on any
 * other channel that takes a video only when the post has no picture, so it does not go out as
 * words alone. A post with no channel gets none: nobody knows yet where it goes. `takesVideo`:
 * the channels' own answer (channel-rules.ts).
 */
export const getsVideo = (post: { channel: PostChannel | null; hasPicture: boolean }, takesVideo: (channel: PostChannel) => boolean): boolean =>
  post.channel !== null && takesVideo(post.channel) && (VIDEO_FIRST_CHANNELS.includes(post.channel) || !post.hasPicture);

/** A campaign's task as the chain of its work sees it: who it is and which task it waits for. */
export interface ChainTask {
  id: string;
  role: string;
  waitsForId: string | null;
}

/**
 * The Videographer's task whose video goes with the posts of one Social manager's task: the one
 * that waits for that task, or for the Designer's task that serves it (the one that waits for it,
 * or that it waits for: the same pairing as a post's picture). With none tied to it, a video task
 * tied to no Social manager's task at all (one made of the person's own photos, waiting for
 * nothing) serves every post of the campaign. `socialId` null (the post's task is gone): the
 * campaign's first video task. Give only the video tasks whose video can be used; the first in
 * the list wins.
 */
export function videoTaskFor<T extends ChainTask>(tasks: readonly T[], socialId: string | null): T | null {
  const videos = tasks.filter((task) => task.role === "video");
  const tiedTo = (video: T, social: T): boolean =>
    video.waitsForId !== null && (video.waitsForId === social.id || tasks.some((task) => task.role === "designer" && task.id === video.waitsForId && (task.waitsForId === social.id || task.id === social.waitsForId)));
  const socials = tasks.filter((task) => task.role === "social");
  const own = socials.find((task) => task.id === socialId);
  if (!own) return videos[0] ?? null;
  return videos.find((video) => tiedTo(video, own)) ?? videos.find((video) => !socials.some((social) => tiedTo(video, social))) ?? null;
}

/**
 * Said to the Social manager with every task: each post is a block of its own, in parts the API
 * can read, so an approved draft becomes posts that are scheduled and, later, published one by one.
 */
export const POSTS_NOTE = [
  "When the task asks for posts, write each post as a block of its own, in exactly this shape and nothing else inside it:",
  "### Post: <channel> | <day> | <HH:MM>",
  "**Caption:** <the words that are published, as they go out; several lines are fine>",
  "**Call to action:** <one short line, or leave this line out>",
  "**Hashtags:** <#one #two, or leave this line out>",
  `For example the heading "### Post: instagram | day 3 | 18:30", or "### Post: instagram | 2027-01-14 | 18:30". <channel> is the one channel the post is for, one of ${POST_CHANNELS.join(", ")}; the same words for two channels are two posts.`,
  `You set the schedule, and it is put on the calendar exactly as you give it, with nobody filling it in after you. <day> is one of three things. When the task gives a post a date or a day ("today", "Thursday", "the 5th"), it is that date, written YYYY-MM-DD and counted from today. When the task says a post goes out at once, or as soon as it is approved, it is the word now, with no time after it. Otherwise it is "day <n>", the day of the campaign as a number: day 1 is the day after the person approves the posts, day 8 the same weekday a week later, up to day ${String(SCHEDULE_DAY_MAX)}. <HH:MM> is the time of day in 24-hour form: the one the task gives, else the one time the brief's audience is most likely to see the post, and for a post on today's date a time still to come. Never write a weekday name, a choice of times, a bracket or a blank to fill in. Spread the posts over the days the task and the goal call for.`,
  "Each part is used on its own when the post is published, so put nothing in a part that is not published: no title, no description of the picture, no notes, and no hashtags inside the caption. Notes for the person (the picture each post needs, why this day) go before the first post, never inside one.",
  "A post goes out exactly as you write it, with nobody reading it first: never a placeholder, a bracket or a blank in any part of a post, whatever else you were told about leaving one. Write a link only when the brief says where to send people, exactly as it is given; with none, write a call to action that needs no link (to message, to visit, to ask for it by name) and no place for one. A fact you do not have is left out of the post, and said in a note before the first post.",
  "Every post goes out in the channel's feed. A story cannot be posted from here: when the task asks for one, write no post in its place, and say so in a note before the first post.",
  "Write every post the task asks for in full, each once, and keep notes short so they all fit.",
  POST_CRAFT,
].join("\n");

/** A heading that starts a post: "### Post: instagram | day 3 | 18:30", "### Post: tiktok | 2027-01-14 | 18:30", "### Post: facebook | now", "## Post 2 - Facebook". */
const HEADING = /^#{1,6}\s*post\b[^:\n-]*[:-]?\s*(.*)$/i;
const DAY = /^(?:day\s*)?(\d{1,3})$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NOW = /^(?:right\s+)?now$|^at once$|^immediately$/i;
const TIME = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i;
/** A label at the start of a line inside a post: "**Platform:** Facebook", "**Caption:**", "Hashtags: #a". */
const LABEL = /^(\*\*)?\s*([a-z][a-z -]{0,30}?)\s*(?::\s*\*\*|\*\*\s*:|:)\s*(.*)$/i;
/** A line of hashtags and nothing else. */
const TAGS_LINE = /^(?:#[\p{L}\p{N}_]+[\s,]*)+$/u;

type Part = "caption" | "callToAction" | "hashtags";
/** The labels of the parts that are published, as models write them. */
const PARTS: Record<string, Part> = {
  caption: "caption",
  text: "caption",
  copy: "caption",
  post: "caption",
  "call to action": "callToAction",
  "call-to-action": "callToAction",
  cta: "callToAction",
  hashtags: "hashtags",
  tags: "hashtags",
};
/** Labels whose lines say where and when, not what is published. */
const META = new Set(["platform", "platforms", "channel", "day", "date", "time"]);

const channelOf = (said: string): PostChannel | null => {
  const key = said.trim().toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  return (POST_CHANNELS as readonly string[]).includes(key) ? (key as PostChannel) : null;
};

/** A day of the campaign as said ("day 3", "3"); null when it is not one, or out of range. */
function dayOf(said: string): number | null {
  const n = Number(DAY.exec(said.trim())?.[1] ?? 0);
  return n >= 1 && n <= SCHEDULE_DAY_MAX ? n : null;
}

/** A date as said (`YYYY-MM-DD`); null when it is not one of the calendar's. */
function dateOf(said: string): string | null {
  const date = said.trim();
  return DATE.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && addDays(date, 0) === date ? date : null;
}

/** A time of day as said ("18:30", "6 PM", "6:30pm") in `HH:mm`; null when it is not one. */
function timeOf(said: string): string | null {
  const time = TIME.exec(said.trim());
  if (!time || (!time[2] && !time[3])) return null;
  const half = time[3]?.toLowerCase();
  let hours = Number(time[1]);
  if (half ? hours < 1 || hours > 12 : hours > 23) return null;
  if (half) hours = (hours % 12) + (half === "pm" ? 12 : 0);
  return `${String(hours).padStart(2, "0")}:${time[2] ?? "00"}`;
}

/**
 * Hashtags as they are kept: without their #, letters, digits and _ only, each once (whatever
 * its case), capped in length and number. Takes what a person or a model wrote, in one text or a list.
 */
export function hashtagsOf(said: string | readonly string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const word of (typeof said === "string" ? [said] : said).flatMap((text) => text.split(/[\s,]+/))) {
    const tag = word.replace(/[^\p{L}\p{N}_]/gu, "").slice(0, POST_HASHTAG_MAX);
    if (tag === "" || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  return tags.slice(0, POST_HASHTAGS_MAX);
}

/** A post as it is read from a draft: its parts, and the Social manager's schedule for it. */
export interface SplitPost {
  channel: PostChannel | null;
  /** The words that are published. */
  caption: string;
  /** One short line that asks for the next step. Null when the post has none. */
  callToAction: string | null;
  /** Without their #. */
  hashtags: string[];
  /** The day of the campaign it goes out, from 1. Null when it goes out on a date or at once, or none was given. */
  day: number | null;
  /** The date it goes out (`YYYY-MM-DD`), when the person named one. */
  date: string | null;
  /** It goes out as soon as it is approved. */
  now: boolean;
  /** The time of day (`HH:mm`). Null where none was given. */
  time: string | null;
}

interface Block extends Pick<SplitPost, "channel" | "day" | "date" | "now" | "time"> {
  lines: string[];
}

const tidy = (lines: readonly string[]) => lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

/**
 * A block's parts. Lines under a part's label belong to that part; where-and-when labels fill
 * what the heading left out and are taken off; any other bold label (a picture's description, a
 * note) and what is under it is left out. Lines before any label are the caption when no line is labelled as it. Lines of
 * nothing but hashtags at the caption's end are its hashtags.
 */
function partsOf(block: Block): SplitPost {
  const labelOf = (line: string) => {
    const label = LABEL.exec(line.trim());
    if (!label) return null;
    const name = label[2]!.toLowerCase();
    // A plain "Word: …" line is ordinary writing unless it is a label this reader knows.
    return label[1] || name in PARTS || META.has(name) ? { name, said: (label[3] ?? "").trim() } : null;
  };
  const labelled = block.lines.some((line) => (labelOf(line)?.name ?? "") in PARTS);
  const parts: Record<Part, string[]> = { caption: [], callToAction: [], hashtags: [] };
  // With no caption label, what comes first is the caption, also when the hashtags have a label: the post is never lost for it.
  const captioned = block.lines.some((line) => PARTS[labelOf(line)?.name ?? ""] === "caption");
  let into: Part | null = captioned ? null : "caption";
  for (const line of block.lines) {
    const label = labelOf(line);
    if (label && META.has(label.name)) {
      if (label.name === "day" || label.name === "date") {
        if (block.day === null && block.date === null && !block.now) Object.assign(block, { day: dayOf(label.said), date: dateOf(label.said), now: NOW.test(label.said) });
      } else if (label.name === "time") block.time ??= timeOf(label.said);
      else block.channel ??= channelOf(label.said);
    } else if (label && (labelled || label.name in PARTS)) {
      into = PARTS[label.name] ?? null;
      if (into && label.said) parts[into].push(label.said);
    } else if (into && line.trim() !== "---") parts[into].push(line);
  }
  const caption = tidy(parts.caption).split("\n");
  while (caption.length > 0 && (TAGS_LINE.test(caption.at(-1)!.trim()) || caption.at(-1)!.trim() === "")) parts.hashtags.unshift(caption.pop()!);
  const callToAction = tidy(parts.callToAction).replace(/\s*\n\s*/g, " ").slice(0, POST_CTA_MAX);
  return { channel: block.channel, caption: caption.join("\n").slice(0, POST_CAPTION_MAX), callToAction: callToAction === "" ? null : callToAction, hashtags: hashtagsOf(parts.hashtags).slice(0, block.channel === "instagram" ? INSTAGRAM_HASHTAGS_MAX : POST_HASHTAGS_MAX), day: block.day, date: block.date, now: block.now, time: block.now ? null : block.time };
}

/**
 * The clock posts are planned on: the business's own, Egypt's, unless the person approving is on
 * another, whose offset their app sends (`utcOffsetMinutes`, minutes behind UTC). As a zone, so
 * an hour stays that hour after Egypt's clocks change.
 */
export function postsZone(approvedAt: Date, utcOffsetMinutes?: number): string {
  const home = storeTimeZone(COUNTRY);
  return utcOffsetMinutes === undefined || -utcOffsetMinutes === offsetMinutes(approvedAt, home) ? home : zoneBehind(utcOffsetMinutes);
}

/**
 * When each post of one draft goes out, once approved at `approvedAt`, on the clock of `zone`. A
 * post goes out at once, on its date, or on its day of the campaign, day 1 being the day after the
 * approval; one the Social manager gave none of these goes on the day after the post before it
 * (day 1 for the first), so every post has a day. With no time it is SCHEDULE_TIME_DEFAULT, or at
 * once when that has passed today. A date that has passed stays as it was given: the post is then
 * late, and nobody's plan is changed without a word.
 */
export function plannedInstants(posts: readonly SplitPost[], approvedAt: Date, zone: string): Date[] {
  const today = dayAt(approvedAt, zone);
  const lastDay = addDays(today, SCHEDULE_DAY_MAX);
  let before = today;
  return posts.map((post) => {
    const date = post.date !== null && daysBetween(today, post.date) <= SCHEDULE_DATE_DAYS_MAX ? post.date : null;
    before = post.now ? today : (date ?? (post.day !== null ? addDays(today, post.day) : before < lastDay ? addDays(before, 1) : before));
    const at = instantAt(before, post.time ?? SCHEDULE_TIME_DEFAULT, zone);
    return post.now || (post.time === null && before === today && at < approvedAt) ? approvedAt : at;
  });
}

/**
 * The posts in an approved draft: one for each block under a post heading, in order, in its
 * parts (partsOf). What comes before the first heading, and what stands under any other heading (a
 * week's title, next steps), is for the person and is left out. A draft with no post heading is one post, read the same way. A post with no caption is dropped, and
 * the list is capped.
 */
export function splitPosts(draft: string): SplitPost[] {
  const blocks: Block[] = [];
  const lines = draft.replace(/\r\n/g, "\n").split("\n");
  /** Inside a post: false before the first one, and after any other heading (a week's title, "Next steps"). */
  let inPost = false;
  for (const line of lines) {
    const heading = HEADING.exec(line.trim());
    if (!heading && /^#{1,6}\s/.test(line.trim())) inPost = false;
    else if (heading) {
      inPost = true;
      const [channel = "", ...rest] = (heading[1] ?? "").split("|");
      const first = <T>(read: (said: string) => T | null): T | null => rest.map(read).find((value) => value !== null) ?? null;
      blocks.push({ channel: channelOf(channel), day: first(dayOf), date: first(dateOf), now: rest.some((said) => NOW.test(said.trim())), time: first(timeOf), lines: [] });
    } else if (inPost) blocks.at(-1)!.lines.push(line);
  }
  const all = blocks.length > 0 ? blocks : [{ channel: null, day: null, date: null, now: false, time: null, lines }];
  return all.map(partsOf).filter((post) => post.caption !== "").slice(0, POSTS_PER_DRAFT_MAX);
}

/** How many of the posts asked for a draft does not hold; 0 when it holds them all, or no number was decided. */
export const missingPosts = (draft: string, asked: number | null): number => (asked === null ? 0 : Math.max(0, asked - splitPosts(draft).length));

/** Said to the Social manager once, when its draft holds fewer posts than were decided. */
export const morePostsNote = (asked: number, missing: number): string =>
  `[From the system, not from the person] Your draft holds ${String(asked - missing)} of the ${String(asked)} posts that were decided. A post is counted by its heading, in the shape you were given ("### Post: <channel> | <day> | <HH:MM>"). Write the whole draft again with all ${String(asked)}, the ones you wrote among them, and spread them over the days the campaign runs.`;

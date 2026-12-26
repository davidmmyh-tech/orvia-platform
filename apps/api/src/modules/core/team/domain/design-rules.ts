/**
 * The rules of the Designer's pictures (docs/features/plan-and-tasks.md, The Designer's pictures):
 * the brief every picture is written to, how the Designer marks each picture of a set, how its
 * draft is split into pictures, and which picture goes with which post. Pure, so each rule is
 * tested alone.
 */
import { WRITES_NO_WORDS } from "@/modules/core/ai/ai.module";
import type { DesignFormat as StoredDesignFormat } from "@/generated/prisma/client";
import type { SplitPost } from "./post-rules";

/** The most pictures one task makes: each is charged, so a set stays a set. */
export const DESIGN_PICTURES_MAX = 8;

/** The shapes a picture is made in, in pixels (width, height): the longest side is the same in all. */
export const DESIGN_FORMATS = {
  square: [1024, 1024],
  portrait: [832, 1024],
  tall: [576, 1024],
  wide: [1024, 576],
} as const satisfies Record<string, readonly [number, number]>;
export type DesignFormat = keyof typeof DESIGN_FORMATS;
export const DESIGN_FORMAT_IDS = Object.keys(DESIGN_FORMATS) as DesignFormat[];
// The database keeps the same list as an enum: these fail to compile when one has a format the other lacks.
const everyStoredFormat: readonly DesignFormat[] = [] as StoredDesignFormat[];
const everyFormatStored: readonly StoredDesignFormat[] = [] as DesignFormat[];
void everyStoredFormat;
void everyFormatStored;
/** The shape of a picture that names none, and the one tried again when a model refuses another. */
export const DESIGN_FORMAT_DEFAULT: DesignFormat = "square";

/**
 * Said to the Designer with every task: the one brief every picture of the platform is written
 * to. An image model draws only what it is told, so the Designer writes what can be seen.
 */
export const PICTURE_NOTE = [
  "You do not draw: you write what an image model draws from, so every word must be something it can show. You make the set of pictures the task needs, not one picture for everything.",
  "Write each picture as a block of its own, in exactly this shape:",
  "### Picture: posts <numbers> | <format> | <title>",
  "<the description of the picture>",
  `For example "### Picture: posts 1, 4 | portrait | Morning on the balcony". <numbers> are the posts the picture goes with, from the numbered posts you are given; with no posts given, write "### Picture: | <format> | <title>". <title> names the picture in the business's files: 2 to 6 words that say what it shows and tell it from the others, in the language the business's brief is written in, and it is never drawn. <format> is one of: square (a feed post), portrait (an Instagram or Facebook feed post that fills more of the screen), tall (TikTok, a story or a reel's cover), wide (a website banner or a link post). Choose it from the channel the post is for: a picture in a shape its channel does not take keeps the post from going out, and Instagram takes square, portrait or wide, never tall.`,
  `Give every post you are given its own picture, up to ${String(DESIGN_PICTURES_MAX)} pictures. Two posts share a picture only when they say the same thing on two channels that take the same format. No post is left without a picture: with more posts than pictures, a post with none of its own takes the picture of the post closest to it in what it says, in a format its channel takes, and that picture's heading names both. A heading names only the posts that picture is for, never all of them on every picture.`,
  "The set reads as one campaign: the same style, light and colours in every picture, and a different subject, angle or moment in each, so no two look alike. Each picture shows what its post says.",
  "Write the description in English whatever the brief's language, in 60 to 120 words of plain sentences, in this order: the subject (what is shown, exactly; a product is shown only from its photo, as the task says under The product: never describe a product's pack, shape, label or sizes from the brief's words, and a price is never a size); the composition (framing, angle, and where the subject sits); the setting; the light; the style (a photograph or an illustration, and its mood); the colours (the brand's colours from the brief, by name).",
  WRITES_NO_WORDS,
  "Leave out: any logo or mark you were not given, other brands, a real person's likeness, a price or claim that is not in the brief, a watermark, a frame or a collage. Put notes for the person before the first picture, never inside one.",
].join("\n");

/** Said to the Team chat with every plan: how pictures for posts are asked for. */
export const PICTURES_PLAN_NOTE =
  `When posts need pictures, give the Designer one task that waits for the Social manager's task that writes those posts: the Designer then makes a picture for each post. Do not ask the Designer for one picture to go with many posts. One Designer task makes at most ${String(DESIGN_PICTURES_MAX)} pictures: never ask it for more or promise more, and with more posts than that, say that some posts share a picture.`;

export interface SplitPicture {
  /** The posts it goes with, numbered from 1 in the order of the draft it was made for. Empty: none named. */
  forPosts: number[];
  format: DesignFormat;
  /** What the image model draws from. */
  prompt: string;
  /** What it is called in the workspace's files. Left out: the draft gave none. */
  title?: string;
}

/** A heading that starts a picture: "### Picture: posts 1, 4 | portrait", "### Picture 2 | wide | At the beach". */
const HEADING = /^#{1,6}\s*picture\b[^:\n|]*[:|-]?\s*(.*)$/i;

/**
 * The pictures in the Designer's draft: one for each block under a picture heading, in order.
 * What comes before the first heading is a note to the person and is left out. A draft with no
 * heading is one square picture, described by the whole draft. A block with no description is
 * dropped, and the set is capped.
 */
export function splitPictures(draft: string, headed = false): SplitPicture[] {
  const blocks: Array<{ forPosts: number[]; format: DesignFormat; title?: string; lines: string[] }> = [];
  for (const line of draft.replace(/\r\n/g, "\n").split("\n")) {
    const heading = HEADING.exec(line.trim());
    if (heading) {
      const parts = (heading[1] ?? "").split("|");
      // The title is what follows the part that is a format and nothing else: a format's word in a title ("A wide road") is not one.
      const at = parts.findIndex((part) => (DESIGN_FORMAT_IDS as readonly string[]).includes(part.trim().toLowerCase()));
      const title = at < 0 ? "" : parts.slice(at + 1).join(" ").trim();
      const said = (at < 0 ? parts : parts.slice(0, at + 1)).join("|").toLowerCase();
      const format = DESIGN_FORMAT_IDS.find((id) => new RegExp(`\\b${id}\\b`).test(said)) ?? DESIGN_FORMAT_DEFAULT;
      // The numbers before the format are the posts; a picture's own number ("Picture 2") is not in this part.
      const forPosts = [...new Set((said.split("|")[0]!.match(/\d{1,3}/g) ?? []).map(Number).filter((n) => n >= 1))];
      blocks.push({ forPosts, format, ...(title ? { title } : {}), lines: [] });
    } else blocks.at(-1)?.lines.push(line);
  }
  const all = blocks.length > 0 ? blocks.map(({ lines, ...block }) => ({ ...block, prompt: lines.join("\n").trim() })) : headed ? [] : [{ forPosts: [], format: DESIGN_FORMAT_DEFAULT, prompt: draft.trim() }];
  return onePerPost(all.filter((picture) => picture.prompt !== "").slice(0, DESIGN_PICTURES_MAX));
}

/**
 * A set in which every picture names the same posts, as many as there are pictures (seen
 * 2026-12-26: two pictures, each "posts 1, 2", so both posts went out with the first): each goes
 * with one, in order. Any other set is left as it was written.
 */
function onePerPost(pictures: SplitPicture[]): SplitPicture[] {
  const [first] = pictures;
  if (!first || pictures.length < 2 || first.forPosts.length !== pictures.length) return pictures;
  const posts = [...first.forPosts].sort((a, b) => a - b);
  if (!pictures.every((picture) => picture.forPosts.length === posts.length && posts.every((post) => picture.forPosts.includes(post)))) return pictures;
  return pictures.map((picture, index) => ({ ...picture, forPosts: [posts[index]!] }));
}

/** A set written back as the Designer's draft: each picture under its heading, in the shape splitPictures reads. */
export function joinPictures(pictures: readonly SplitPicture[]): string {
  return pictures.map((picture) => `### Picture: ${picture.forPosts.length > 0 ? `posts ${picture.forPosts.join(", ")} ` : ""}| ${picture.format}${picture.title ? ` | ${picture.title}` : ""}\n${picture.prompt}`).join("\n\n");
}

/**
 * The picture made again in place of `old`, from what the Designer wrote: its new description,
 * for the same posts and in the same shape unless the Designer named others. Null when it
 * wrote no description.
 */
export function redonePicture(old: SplitPicture, written: string): SplitPicture | null {
  const [made] = splitPictures(written);
  if (!made) return null;
  const headed = written.split("\n").some((line) => HEADING.test(line.trim()));
  return { prompt: made.prompt, ...(made.title ? { title: made.title } : {}), forPosts: made.forPosts.length > 0 ? made.forPosts : [...old.forPosts], format: headed ? made.format : old.format };
}

/** The posts the Designer makes pictures for, as they are listed in its task: numbered, each with its channel and words. */
export function postsForDesign(posts: readonly SplitPost[]): string {
  return posts.map((post, index) => `Post ${String(index + 1)} (${post.channel ?? "no channel"}):\n${[post.caption, post.callToAction].filter(Boolean).join("\n")}`).join("\n\n");
}

/**
 * Which picture of a set goes with the post numbered `post` (from 1): the one that names it;
 * when no picture of the set names any post, the picture in the same place; a set of one picture
 * that names no post goes with every post. Null when the post has none.
 */
export function pictureForPost<T extends { forPosts: readonly number[] }>(pictures: readonly T[], post: number): T | null {
  const named = pictures.find((picture) => picture.forPosts.includes(post));
  if (named) return named;
  if (pictures.some((picture) => picture.forPosts.length > 0)) return null;
  return pictures.length === 1 ? pictures[0]! : (pictures[post - 1] ?? null);
}

/**
 * What a post is for, how it is written, and how a campaign's posts are mixed
 * (docs/features/posts-and-calendar.md, How posts are written). A campaign names one mix; code
 * turns it and the number of posts into the kind each post is, in order, so a set never says the
 * same thing over and over. The Social manager writes each to its kind. Pure.
 */

export interface PostKindWords {
  /** What the post does for the person reading it. */
  does: string;
  /** What its first line is made of. */
  opens: string;
}

/** Every kind works from facts the brief or the task gives: one whose facts are missing is written as another (KINDS_RULE). */
export const POST_KINDS = {
  tease: { does: "Says that something is coming, and one true detail of it, without naming it. Asks for nothing but attention.", opens: "the detail itself, said plainly" },
  new: { does: "Says what is new, what it is and who it is for, and how to get it.", opens: "the new thing by its name, with the one reason to care" },
  show: { does: "Shows one product through one detail: what it is made of, how it feels, what is in it, how it is used. One detail, not a list.", opens: "that detail, as someone holding it would say it" },
  scene: { does: "Puts the product in one real moment of the customer's day, and lets the moment sell it.", opens: "the moment: the hour, the place, what is going on" },
  tip: { does: "Teaches one useful thing the reader can do today, even if they buy nothing. The product comes in at the end at most.", opens: "the thing they will be able to do, or the mistake it saves them" },
  worry: { does: "Takes one thing that stops people from buying (whether it is original, whether it looks like its picture, the size, sending it back, how to pay, the delivery) and answers it with a fact.", opens: "the worry, in the customer's own words" },
  choose: { does: "Helps the reader pick between two or three of the business's things, and says plainly who each one suits.", opens: "the choice they are stuck on" },
  made: { does: "Tells how it is made, or who makes it and why, in one short true story from the brief.", opens: "one concrete moment or step of the making" },
  ask: { does: "Asks one easy question that has something to do with the product and that people enjoy answering in a word or two.", opens: "the question" },
  offer: { does: "Says the offer whole: what, how much, on what, until when, and how to get it. Everything needed to decide is in the post.", opens: "the offer itself, with its number" },
  last: { does: "Reminds that the offer or the date is near its end, for people who already know of it. Short.", opens: "the day or the date it ends, as the task gives it" },
} as const satisfies Record<string, PostKindWords>;
export type PostKind = keyof typeof POST_KINDS;
export const POST_KIND_IDS = Object.keys(POST_KINDS) as PostKind[];

/** Where in the campaign a post of a mix goes: before its first post, its beginning, its middle or its end. */
type Phase = 0 | 1 | 2 | 3;
interface Mix {
  /** What it is good for: told to the Team chat, which chooses. */
  fits: string;
  /** The posts it is made of, the most needed first: with fewer posts, the last ones are left out. */
  posts: ReadonlyArray<readonly [PostKind, Phase]>;
  /** What more posts than that are, over and over, in its middle. */
  more: readonly PostKind[];
}

export const POST_MIXES = {
  steady: {
    fits: "a normal month, no occasion and no offer: staying present and wanted",
    posts: [["show", 1], ["tip", 2], ["scene", 2], ["worry", 2], ["ask", 2], ["made", 2], ["choose", 2], ["offer", 3]],
    more: ["show", "tip", "scene", "worry", "show", "ask", "made", "choose"],
  },
  launch: {
    fits: "something new: a product, a collection, a branch, a service",
    posts: [["new", 1], ["show", 2], ["scene", 2], ["tease", 0], ["worry", 2], ["made", 2], ["choose", 2], ["show", 3]],
    more: ["scene", "show", "tip", "ask", "worry"],
  },
  sale: {
    fits: "a real offer with its terms: a discount, a bundle, free delivery",
    posts: [["offer", 1], ["last", 3], ["show", 2], ["worry", 2], ["choose", 2], ["offer", 2], ["scene", 2], ["tip", 2]],
    more: ["show", "scene", "offer", "choose", "tip"],
  },
  season: {
    fits: "an occasion with a date: Ramadan, Eid, Mother's Day, back to school, winter",
    posts: [["scene", 1], ["choose", 2], ["offer", 2], ["last", 3], ["tip", 2], ["show", 2], ["worry", 2], ["ask", 1]],
    more: ["scene", "show", "tip", "choose", "made"],
  },
  hello: {
    fits: "a new business, or one people do not know yet: who it is and why to trust it",
    posts: [["made", 1], ["show", 2], ["worry", 2], ["scene", 2], ["choose", 2], ["ask", 2], ["tip", 2], ["offer", 3]],
    more: ["show", "scene", "tip", "worry", "made", "ask"],
  },
} as const satisfies Record<string, Mix>;
export type PostMix = keyof typeof POST_MIXES;
export const POST_MIX_IDS = Object.keys(POST_MIXES) as PostMix[];

/** The mix written or stored, or null when it is none of ours. */
export const mixOf = (written: unknown): PostMix | null => {
  const id = typeof written === "string" ? written.trim().toLowerCase() : "";
  return Object.hasOwn(POST_MIXES, id) ? (id as PostMix) : null;
};

/** The kind of each of `count` posts of a mix, in the order they go out. */
export function kindsOf(mix: PostMix, count: number): PostKind[] {
  const { posts, more }: Mix = POST_MIXES[mix];
  const chosen = Array.from({ length: count }, (_, index): readonly [PostKind, Phase] => posts[index] ?? [more[(index - posts.length) % more.length]!, 2]);
  const inOrder = ([0, 1, 2, 3] as const).flatMap((phase) => chosen.filter((post) => post[1] === phase).map((post) => post[0]));
  // Two of a kind never follow each other where another can stand between them.
  for (let at = 1; at < inOrder.length - 1; at += 1) {
    if (inOrder[at] !== inOrder[at - 1]) continue;
    const other = inOrder.findIndex((kind, index) => index > at && index < inOrder.length - 1 && kind !== inOrder[at]);
    if (other > 0) [inOrder[at], inOrder[other]] = [inOrder[other]!, inOrder[at]!];
  }
  const end = inOrder.length - 1;
  if (end >= 3 && inOrder[end] === inOrder[end - 1]) [inOrder[end - 1], inOrder[end - 2]] = [inOrder[end - 2]!, inOrder[end - 1]!];
  return inOrder;
}

/** Said with a social task's brief: the mix, chosen once for its posts. */
export const MIX_SHAPE = `"mix" is what the posts are, so that they do not all sell in the same words: one of ${POST_MIX_IDS.map((id) => `"${id}" (${POST_MIXES[id].fits})`).join(", ")}. Always given; choose "sale" only for an offer that exists. The kind of each post follows from it. A post the person described is said in the task's "what", and stands over the mix. Say the mix in plain words, never by its id.`;

/** Said to the Social manager of a task with a mix: each post's kind, and what those kinds are. */
export function mixNote(mix: PostMix, count: number): string {
  const kinds = kindsOf(mix, count);
  return [
    "[What each post is]",
    kinds.map((kind, index) => `Post ${String(index + 1)}: ${kind}`).join("\n"),
    ...POST_KIND_IDS.filter((id) => kinds.includes(id)).map((id) => `"${id}": ${POST_KINDS[id].does} Opens with ${POST_KINDS[id].opens}.`),
    "Post 1 goes out first. What the task says of a post stands over this list. When the same post goes out on several channels, its versions are one kind: then use the kinds in order, keep the first and the last, and leave out what does not fit in the number. A kind whose facts you were not given (an offer, an end date, how it is made, two things to choose from) is not made up: write that post as \"show\" or \"scene\" from another side, and say so in a note before the first post. The kind's name is never written in a post.",
  ].join("\n");
}

/** The most hashtags Instagram takes on a post. What the Social manager writes beyond them is left out when its draft is split. */
export const INSTAGRAM_HASHTAGS_MAX = 5;

/**
 * How every post is written, said to the Social manager with the shape of a post (POSTS_NOTE).
 * The brief's own voice stands over all of it.
 */
export const POST_CRAFT = [
  "How to write a post. The brief's voice, its words to use and to avoid, and its use of emoji stand over everything here.",
  "One post says one thing to one person. Before writing, know what a reader gets from it even if they buy nothing.",
  "The first line decides whether the rest is read, and is often all that shows. Make it one short sentence, under 120 characters, complete in itself and specific: a detail, a moment, a number from the brief, a worry people really have. Never open with a greeting, the business's name or how proud it is.",
  "Then the few lines that earn it: what it is, felt or seen, in the customer's words. Useful facts sell better than entertainment: prefer one concrete detail over three adjectives. People here choose first by price and quality, so when the brief or the task gives the price, or a fact that proves the quality, do not hide it. Leave out any sentence that would be as true of any other business.",
  "End when it is said. The call to action is one small, easy step and is not repeated in the caption; vary it from post to post (write to us, tell us which one, save this, order), and a post that asks a question needs no other.",
  `By channel. instagram: a strong first line, then two to five short lines; 3 to ${String(INSTAGRAM_HASHTAGS_MAX)} hashtags, never more, that name the thing, the use or the city, never general ones. facebook: a little fuller, with the practical facts people ask for (how to order, delivery, where); no hashtag, or one or two. tiktok: one or two lines that add to the video and do not describe it; 2 to 4 hashtags. linkedin: for people at work, plain and informative, what was done and what it teaches; at most 3 hashtags. The same post on two channels keeps its idea and is written again for each, with another first line.`,
  "Across the set: no two posts open the same way, use the same sentence shape or make the same point. Read them in order as one follower would.",
  "Write as a person at the business talks. Leave out what gives machine writing away: \"not X, it's Y\"; a row of \"no this, no that\"; a question that answers itself (\"The result? ...\"); everything in threes; long dashes; an emoji at the start of each line; one word per line; praise with nothing behind it (unique, amazing, the best, perfect, high quality); \"Agree?\" and other begging for comments.",
  "Be true. No invented customer, review, number of buyers, shortage or deadline. \"Last days\" and \"few left\" only when the task or the brief says so.",
  "In Egyptian Arabic, write it as it is spoken, not formal Arabic with a few words changed: دلوقتي، عشان، بتاعك، مش، إزاي. Short sentences, a verb early. Never the phrases of translated advertising: هل تبحث عن، نقدم لكم، اكتشف، لا تفوّت الفرصة، وداعًا لـ، الحل الأمثل، تجربة فريدة، بأعلى جودة. Write it in Arabic from the start; do not write it in English and translate.",
].join("\n");

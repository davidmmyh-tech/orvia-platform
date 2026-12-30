/**
 * The rules of a campaign's plan (docs/features/plan-and-tasks.md): what the Team chat is asked,
 * how its answer is checked, how a person edits the lines, and what state a line's task starts in.
 * Pure, so each rule is tested alone.
 */
import { z } from "zod";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { firstJsonObject } from "@/modules/core/brief/brief.module";
import { type Drop, dropAt, type Dropped, droppedLines, type DroppedPart, droppedParts, readDroppedParts, type SoundMade, soundMakesNote, todayNote } from "@/modules/core/ai/ai.module";
import { PICTURES_PLAN_NOTE } from "./design-rules";
import { TEAM_CHAT, makerOf, type RoleId, ROLES, rolesWith } from "./roles";
import { type CampaignStyle, STYLE_SHAPE, styleOf } from "./campaign-styles";
import { briefShape, briefWritten, DIRECTION_MAX, DIRECTION_SHAPE, readBrief, type TaskBrief, usesDesignerPictures, withoutDesignerPictures } from "./task-brief-rules";
import { VIDEO_MAKE } from "./video-rules";
import { SOUND_BOTH } from "./video-sound-rules";

/** The most tasks a plan holds. */
export const PLAN_MAX_TASKS = 10;
/** The most characters of a task's "what to make". */
export const TASK_WHAT_MAX = 300;

/** A line of a plan that is still a draft. Approving the plan makes a task of it, with the same id. */
export interface PlanLine {
  id: string;
  role: RoleId;
  what: string;
  /** Brief products it is about. */
  productIds: string[];
  /** The line whose approved draft this one starts from. */
  waitsForId: string | null;
  /** For the Designer: photos of the product the person sent, which its pictures are drawn from. For a Videographer's line with no Designer's line to wait for: the same photos, which its video is made of. */
  sourceFileIds?: string[];
  /** What was decided for it (task-brief-rules.ts): the Designer's pictures, the Videographer's storyboard, the Web designer's page. None: the role works from "what" alone, as every line did before 2026-12-25. */
  brief?: TaskBrief;
  /** What was decided for it and could not be read, also after the Team chat was asked again: said on the plan page until the person changes the line. Left out: nothing. */
  dropped?: DroppedPart[];
}

/** A plan as it is read: the campaign's direction ("" when none was written), its look (null when none was named) and its lines. */
export interface ReadPlan {
  direction: string;
  style: CampaignStyle | null;
  lines: PlanLine[];
}

/** The action's name in the ledger, the AI call records and the admin's numbers. */
export const PLAN_ACTION = "team.plan";

/** The roles a plan gives work to: every role but the Team chat, which only plans, and a role that works only when asked directly. */
export const PLAN_MAKERS: readonly RoleId[] = rolesWith("plan_tasks");
/** The role whose task in a plan is a video. */
export const VIDEO_MAKER: RoleId = makerOf(VIDEO_MAKE);
/** The role whose pictures a plan's video is made of. */
const PICTURE_MAKER: RoleId = makerOf("shots");

/**
 * What the Team chat is told about a plan's tasks, wherever it writes one: a plan's JSON here, and
 * the campaign it proposes in a chat (team-proposals.ts). One text, so the two are told the same.
 * `brief`: how a task's brief is said: whole (`briefShape`) unless what it names is said beside
 * it, as in a chat (`BRIEF_LINES`, team-proposals.ts).
 * `makers`: the roles this workspace's plan may give work to now (`makersNow`); a kind of work
 * whose role is not among them is said to be unavailable, never left for the model to try.
 */
export function planTasksNote(makers: readonly RoleId[], brief: string = briefShape()): string {
  const video = makers.includes(VIDEO_MAKER);
  const web = makers.some((role) => ROLES[role].output === "site");
  return [
    `Give work only to these roles: ${makers.join(", ")}. One task makes one thing.`,
    PICTURES_PLAN_NOTE,
    "Posts have one writer: the social role writes every post whole, its caption included, in one task. Do not give one role a task to write captions for another to post.",
    'When posts go out: a day, an hour or an occasion the person named for a post is said in the social task\'s "what" as a date and a time (such as 2027-01-14 at 18:30), counted from today, today\'s own date included; a post they want out at once is said to go out "as soon as it is approved". What they did not name is not made up: the social role then chooses the days and hours, from the day after the person approves.',
    STORIES_PLAN_NOTE,
    video
      ? `The video role makes one short video, which is whatever its storyboard says. Give it one task, and write the storyboard in its "brief". A video whose scenes are the designer's pictures has "waitsFor" the designer's task. A video costs far more than pictures: plan one only when a video serves the goal (a reel, a story, a video ad) or the person asked for one, and at most one in a plan.`
      : "No video can be made here now: plan no video, and when the person asked for one say that videos are not available yet.",
    web
      ? "The web role makes one thing: a landing page on the business's own store, where the campaign's posts send people. At most one such task in a plan."
      : "No landing page can be made here now, since the business's store has no address a page could open at: plan no page of the store, and when the person asked for one say that their store needs its address first.",
    brief,
  ].join("\n");
}

/** A post is published in its channel's feed; nothing publishes a story, so one is never planned as a post without a word. */
const STORIES_PLAN_NOTE =
  "A post goes out in its channel's feed. The team does not post stories: when the person asks for one, never plan a post in its place without saying so. Say plainly that stories are not posted from here yet, and offer what can be made: a post in the feed, or a tall picture or video that they put up as a story themselves.";

const PLAN_SHAPE = (makers: readonly RoleId[], sound: SoundMade) =>
  [
    "Answer with one JSON object and nothing else, in this shape:",
    `{"direction": the campaign's direction, "style": the campaign's look, "tasks": [{"role": a role from the list you are given, "what": what to make, in one or two sentences, "products": names of the products it is about, from the list you are given (may be empty), "waitsFor": the number of an earlier task whose approved result this one needs, or null, "brief": what you decided for it, for a role that has one}]}`,
    `At most ${PLAN_MAX_TASKS} tasks; fewer is better. Tasks are numbered from 1 in the order you give them.`,
    "Plan for the people the conversation says the campaign is for and the idea it chose; when it names neither, for the brief's audience. Each task's \"what\" says the angle and who it speaks to, so whoever makes it needs nothing else.",
    DIRECTION_SHAPE,
    STYLE_SHAPE,
    planTasksNote(makers, briefShape(sound)),
    soundMakesNote(sound),
    `Write "what" in the language of the campaign's goal, in at most ${TASK_WHAT_MAX} characters. Keep the JSON compact: no key that is empty.`,
  ].join("\n");

/** The roles a plan of a workspace may give work to now: a landing page only where the store can have one (`pages`), a video only while videos are on (`videos`, the flag `ai_video`). The one answer, for a written plan and for what the Team chat is told in a chat. */
export const makersNow = (can: { pages: boolean; videos: boolean }): RoleId[] => PLAN_MAKERS.filter((role) => (ROLES[role].output !== "site" || can.pages) && (role !== VIDEO_MAKER || can.videos));

/**
 * Why tasks a chat proposed cannot be this workspace's plan although they read as one: the role
 * that does a part of it cannot work here now. `page`: a landing page, with no store address to
 * open at. `video`: a video, while videos are off. Null: no such reason.
 */
export function unavailableIn(tasks: unknown, makers: readonly RoleId[]): "page" | "video" | null {
  const roles = (Array.isArray(tasks) ? tasks : []).map((task) => (typeof task === "object" && task !== null ? (task as { role?: unknown }).role : null));
  const missing = PLAN_MAKERS.filter((role) => !makers.includes(role) && roles.includes(role));
  return missing.some((role) => ROLES[role].output === "site") ? "page" : missing.includes(VIDEO_MAKER) ? "video" : null;
}

/** The system turn of a plan request: the Team chat's instructions, the shape (for the roles it may use and the sound a video can have now), then the brief. Fixed per workspace while its roles are, so the provider's cache can hit. */
export const planSystemTurn = (brief: string, makers: readonly RoleId[] = PLAN_MAKERS, sound: SoundMade = SOUND_BOTH): TextTurn => ({ role: "system", content: `${ROLES[TEAM_CHAT].instructions}\n\n${PLAN_SHAPE(makers, sound)}\n\n${brief}` });

/** What the Team chat plans from: today, the campaign, what was said lately, the roles it may use and the products. */
export function planRequest(input: { now: Date; goal: string; summary: string; messages: readonly { role: "user" | "assistant"; content: string }[]; makers: readonly RoleId[]; products: readonly string[]; note?: string | null; before?: string | null; direction?: string | null }): TextTurn {
  const parts = [todayNote(input.now), `[Campaign goal]\n${input.goal}`];
  if (input.summary) parts.push(`[Summary of the conversation so far]\n${input.summary}`);
  if (input.messages.length > 0) parts.push(`[Latest messages]\n${input.messages.map((message) => `${message.role === "user" ? "Business" : "Team"}: ${message.content}`).join("\n\n")}`);
  parts.push(`[Roles you may give work to]\n${input.makers.join(", ")}`);
  if (input.products.length > 0) parts.push(`[Products]\n${input.products.join("\n")}`);
  // The person wrote or changed the direction themselves: it is theirs, and the plan is written to it.
  if (input.direction) parts.push(`[The campaign's direction, as the person set it: keep it word for word as "direction", and plan to it]\n${input.direction}`);
  // Asked again with a note (plan 15): the plan as it is, and what to change in it.
  if (input.note) parts.push(`${input.before ? `[The plan as it is now]\n${input.before}\n\n` : ""}[What to change, from the person]\n${input.note}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** Added to the request when the first answer was not a valid plan: asked once more, then given up. */
export const PLAN_RETRY_NOTE = "Your last answer was not a valid plan. Answer again with the JSON object only, in the shape asked, using only the roles and products listed.";

/** The same, when what was wrong is known: said exactly, so it is put right and not only written again. `help`: facts needed for it (the store's products with their ids). */
export const planRetryNote = (dropped: readonly Dropped[], help = ""): string => (dropped.length === 0 ? PLAN_RETRY_NOTE : [PLAN_RETRY_NOTE, "What was wrong with it:", droppedLines(dropped), ...(help ? [help] : []), "Keep everything else of the plan as it was. An id you do not have is left out with what needs it, never made up."].join("\n"));

/** The number of the task a task starts from, as a model writes it: 0 names none (seen 2026-12-26). */
export const waitsForTask = z.preprocess((value) => (value === 0 ? null : value), z.number().int().min(1).nullish());

/**
 * The plan in a model's answer, or null when it is not one: no JSON, no task, more than
 * PLAN_MAX_TASKS, a role not offered, or a task waiting for one that is not before it.
 * A product name not in the brief is dropped: the task still stands. A task's brief is read by the
 * one reader (`readBrief`): what it cannot make is dropped, and the task stands with what is left
 * or with none. `files`: the pictures a brief may name (the photos a chat's campaign carries);
 * none for a plan written from the plan page, which is given no picture. `drop`: told of all of
 * it, for an answer that can be asked again; each line then keeps what it lost (`dropped`).
 */
export function parsePlan(answer: string, makers: readonly RoleId[], products: readonly { id: string; name: string }[], newId: () => string, files: ReadonlySet<string> = new Set(), drop?: Drop): ReadPlan | null {
  if (makers.length === 0) return null;
  const shape = z.object({
    direction: z.string().nullish(),
    style: z.unknown().optional(),
    tasks: z
      .array(
        z.looseObject({
          role: z.enum(makers as [RoleId, ...RoleId[]]),
          what: z.string().trim().min(1).max(TASK_WHAT_MAX),
          products: z.array(z.string()).nullish(),
          waitsFor: waitsForTask,
          brief: z.unknown().optional(),
        }),
      )
      .min(1)
      .max(PLAN_MAX_TASKS),
  });
  const parsed = shape.safeParse(firstJsonObject(answer));
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 10)) drop?.({ part: "part", path: issue.path.join("."), code: issue.code, fix: issue.message });
    return null;
  }
  const { tasks } = parsed.data;
  const early = tasks.findIndex((task, index) => task.waitsFor != null && task.waitsFor > index);
  if (early >= 0) {
    drop?.({ part: "part", path: `tasks.${String(early)}.waitsFor`, code: "not_before", fix: "a task waits only for one that is before it in the list, by its number from 1" });
    return null;
  }
  const byName = new Map(products.map((product) => [product.name.trim().toLowerCase(), product.id]));
  const names = products.map((product) => product.name);
  const ids = tasks.map(() => newId());
  const lines = tasks.map((task, index): PlanLine => {
    const lost: Dropped[] = [];
    const own: Drop | undefined = drop && ((dropped) => { lost.push(dropped); drop(dropped); });
    const brief = readBrief(task.role, briefWritten(task.role, task), { files, products: names, plan: true, drop: dropAt(own, `tasks.${String(index)}.brief`) });
    return {
      id: ids[index]!,
      role: task.role,
      what: task.what.replace(/\s+/g, " "),
      productIds: [...new Set((task.products ?? []).map((name) => byName.get(name.trim().toLowerCase())).filter((id): id is string => id !== undefined))],
      waitsForId: task.waitsFor != null ? ids[task.waitsFor - 1]! : null,
      ...(brief ? { brief } : {}),
      ...(lost.length > 0 ? { dropped: droppedParts(lost) } : {}),
    };
  });
  return { direction: directionOf(parsed.data.direction), style: styleOf(parsed.data.style), lines: videoAfterPictures(picturesAfterPosts(lines)) };
}

/** A task a campaign already has, as changing its plan reads it. */
export interface PlannedTask {
  id: string;
  role: string;
  waitsForId: string | null;
}

/**
 * What changing an approved plan does (docs/features/plan-and-tasks.md, Changing an approved
 * plan). `changes`: for a new line, the task of the campaign it changes; a line with none is added.
 * A line of the same role takes that task's place. A line of another role is made for it (a
 * picture or a video for posts that are planned): it starts from that task, and takes the place of
 * the one of its role that was made for it before. A picture or a
 * video that names none, with no new posts beside it, is for the posts that have none, or for the
 * campaign's only ones (seen 2026-12-26: a model left the name out, and the picture reached no
 * post). Everything no line names stays. Answers the
 * lines as they start, the tasks that end, and for each the line that takes its place; null when a
 * line names a task the campaign does not have.
 */
export function changedPlan(lines: readonly PlanLine[], changes: ReadonlyMap<string, string>, tasks: readonly PlannedTask[]): { lines: PlanLine[]; ended: Map<string, string> } | null {
  const socials = tasks.filter((task) => task.role === "social");
  const serves = (role: string, social: PlannedTask) => tasks.some((task) => task.role === role && (task.waitsForId === social.id || task.id === social.waitsForId));
  /** The posts a picture or a video is for when it does not say. */
  const meant = (line: PlanLine): string | undefined => {
    if ((line.role !== "designer" && line.role !== VIDEO_MAKER) || line.waitsForId !== null || lines.some((each) => each.role === "social")) return undefined;
    return (socials.length === 1 ? socials[0] : socials.find((social) => !serves(line.role, social)))?.id;
  };
  const ended = new Map<string, string>();
  const from = new Map<string, string | null>();
  for (const line of lines) {
    const named = changes.get(line.id) ?? meant(line);
    if (named === undefined) continue;
    const target = tasks.find((task) => task.id === named);
    if (!target) return null;
    const before = target.role === line.role ? target : tasks.find((task) => task.role === line.role && (task.waitsForId === target.id || task.id === target.waitsForId));
    if (before && !ended.has(before.id)) ended.set(before.id, line.id);
    // What it takes the place of says where it starts, so a task made first is not made to wait for the one that waits for it.
    from.set(line.id, before ? before.waitsForId : target.id);
  }
  const place = (id: string | null) => (id === null ? null : (ended.get(id) ?? id));
  return { lines: lines.map((line) => ({ ...line, waitsForId: line.waitsForId ?? place(from.get(line.id) ?? null) })), ended };
}

/** Where a task stands, in words the Team chat can say: a bare "approved" was read as not made yet (seen 2026-12-26). */
const STANDS: Record<string, string> = { waiting: "not started, waits for another task", queued: "about to start", working: "being made now", in_review: "made, waits for the person to approve it", changes_requested: "being made again with the person's changes", approved: "done: made and approved", failed: "stopped, needs the person" };

/** What the Team chat is told of work asked for directly in a chat (pictures, a 3D model, a video): each by its id, so one still to approve can be asked for differently, and done work too, so it is never offered again as if it were not made. "" for none. */
export function directWorkNote(tasks: ReadonlyArray<{ id: string; role: string; what: string; status: string; shots?: ReadonlyArray<{ fileId: string; name: string | null }> }>): string {
  if (tasks.length === 0) return "";
  // Approved product shots are named by file id, as a picture the person sent is: without it they could be talked about and never put on the product (seen 2026-12-27).
  const shots = (task: (typeof tasks)[number]) => (task.shots ?? []).map((shot) => `  - its picture (file id ${shot.fileId})${shot.name ? `: ${shot.name}` : ""}`);
  return ["[Work asked for in this chat outside a campaign, the latest first]", ...tasks.flatMap((task) => [`- work ${task.id}: ${task.role}, ${STANDS[task.status] ?? task.status}: ${task.what.slice(0, TASK_WHAT_MAX)}`, ...shots(task)]), "What is done is in the workspace's Files. It is on no post by itself.", `When the person wants work that is not done yet made differently, propose it again whole, with the change in it and "changes": the id of that work. The new one takes its place once they confirm, and its draft can no longer be approved. For one picture of a set, point at "Ask for changes" on its card instead: it changes that picture and keeps the others. More of it, or another version of work that is done, is proposed without "changes".`].join("\n");
}

/** A campaign whose plan is approved, as the Team chat is told of it: its tasks by id, and its posts. Times are the workspace's, as written. */
export interface StandingCampaign {
  title: string;
  /** Its look, kept by what is added to it. Null: none. */
  style?: CampaignStyle | null;
  tasks: ReadonlyArray<PlannedTask & { what: string; status: string }>;
  posts: ReadonlyArray<{ taskId: string | null; channel: string | null; at: string; picture: boolean; video: boolean; state: string }>;
}

/** What the Team chat is told of the campaigns of a chat whose plans are approved, the chat's own first: what each has, and how to change it or start another beside it. "" for none. */
export function standingPlanNote(campaigns: readonly StandingCampaign[]): string {
  if (campaigns.length === 0) return "";
  const several = campaigns.length > 1;
  return [
    ...campaigns.flatMap(({ title, style, tasks, posts }) => [
      several ? `[What the campaign "${title}" already has]` : "[What this campaign already has]",
      ...(style ? [`Its look: "style": "${style}".`] : []),
      ...tasks.map((task) => `- task ${task.id}: ${task.role}, ${STANDS[task.status] ?? task.status}${task.waitsForId ? `, starts from task ${task.waitsForId}` : ""}: ${task.what.slice(0, TASK_WHAT_MAX)}`),
      ...(posts.length > 0 ? ["Its posts on the calendar:", ...posts.map((post) => `- ${post.channel ?? "no channel"}, ${post.at}, ${post.state}, ${post.picture ? "with a picture" : "no picture"}${post.video ? ", with a video" : ""}${post.taskId ? ` (from task ${post.taskId})` : ""}`)] : ["It has no posts on the calendar yet."]),
    ]),
    "An approved plan can still be changed: propose a campaign item with only the tasks that change or are new, never the whole campaign again. Everything you do not name stays as it is.",
    `A campaign for something else (another goal, offer, occasion or product, asked for beside ${several ? "these" : "this one"}) is no change of ${several ? "them" : "it"}: propose it whole, with "separate": true, and it starts as a campaign of its own. A task that is new and in a campaign item that is not separate joins ${several ? `"${campaigns[0]!.title}"` : "this campaign"}${several ? ", or the campaign of the task the item changes" : ""}.`,
    'To change something, give the new task "changes": the id of the task it changes. A social task that changes a social task writes its posts again: the ones that have not gone out come off the calendar when the person confirms, and the new ones go on it once approved. To give posts that stay a picture or a video, propose a designer or a video task alone, always with "changes" the id of the social task: the words, the day and the time stay. When posts are written again, "what" gives each one that keeps its day the date and the time it has in this list, else they are planned anew. To move a post that stays to another day or time, the person moves it on the calendar page; say so. Say plainly what is on the calendar and when, from this list.',
  ].join("\n");
}

/** A direction as it is kept: one paragraph's worth of plain lines, cut to DIRECTION_MAX. */
export const directionOf = (written: string | null | undefined): string =>
  (written ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, DIRECTION_MAX)
    .trim();

/**
 * A plan's pictures belong to its posts (seen 2026-12-24: twelve posts stored with no picture,
 * because the Designer was planned beside the Social manager and not after it). A Designer line
 * that waits for nothing, in a plan whose posts no Designer line makes pictures for, waits for the
 * Social manager's line: it is then given the posts, and each post gets its picture
 * (pictureForPost). A Designer line that already waits for something is left as planned.
 */
export function picturesAfterPosts(lines: PlanLine[]): PlanLine[] {
  const social = lines.find((line) => line.role === "social");
  if (!social || lines.some((line) => line.role === "designer" && line.waitsForId === social.id)) return lines;
  const index = lines.findIndex((line) => line.role === "designer" && line.waitsForId === null && social.waitsForId !== line.id);
  if (index < 0) return lines;
  // A line starts from one before it: the Designer's goes after the posts it waits for.
  const moved = { ...lines[index]!, waitsForId: social.id };
  const rest = lines.filter((_, at) => at !== index);
  const after = rest.findIndex((line) => line.id === social.id);
  return [...rest.slice(0, after + 1), moved, ...rest.slice(after + 1)];
}

/**
 * A plan's video and the Designer's pictures (docs/features/videos.md, In a campaign's plan). A
 * video whose storyboard names its own pictures and photos alone waits for nothing. One that takes
 * the Designer's pictures (a scene that is "the n-th picture", or a line with no storyboard, whose
 * video is made of that task's pictures) and waits for nothing, in a plan with a Designer's line,
 * waits for that line (the last one that does not itself start from the video) and is moved after
 * it. One that already waits for something is left as planned. In a plan with no Designer's line,
 * the scenes that are its pictures are dropped from the storyboard, and with none left the line
 * has no brief: its video is made of the photos the person sent, or its task fails for want of a
 * picture (`photo_missing`).
 */
export function videoAfterPictures(lines: PlanLine[]): PlanLine[] {
  let next = lines;
  for (const video of lines.filter((line) => line.role === VIDEO_MAKER)) {
    const board = video.brief?.video;
    const needsPictures = !board || usesDesignerPictures(board);
    if (!needsPictures) continue;
    /** Whether `line` starts, directly or through others, from the video's line. */
    const startsFromVideo = (line: PlanLine | undefined, seen = new Set<string>()): boolean => {
      if (!line?.waitsForId || seen.has(line.id)) return false;
      seen.add(line.id);
      return line.waitsForId === video.id || startsFromVideo(next.find((each) => each.id === line.waitsForId), seen);
    };
    const waited = next.find((line) => line.id === video.waitsForId);
    const pictures = waited?.role === PICTURE_MAKER ? waited : video.waitsForId === null ? next.findLast((line) => line.role === PICTURE_MAKER && !startsFromVideo(line)) : undefined;
    if (!pictures) {
      // No Designer's pictures to take: what is left of the storyboard stands by itself.
      if (board) {
        const left = withoutDesignerPictures(board);
        const bare: PlanLine = { id: video.id, role: video.role, what: video.what, productIds: video.productIds, waitsForId: video.waitsForId, ...(video.sourceFileIds ? { sourceFileIds: video.sourceFileIds } : {}) };
        next = next.map((line) => (line.id === video.id ? (left ? { ...video, brief: { video: left } } : bare) : line));
      }
      continue;
    }
    if (video.waitsForId !== null) continue;
    // A line starts from one before it: the video's goes after the pictures it waits for.
    const rest = next.filter((line) => line.id !== video.id);
    const after = rest.findIndex((line) => line.id === pictures.id);
    next = [...rest.slice(0, after + 1), { ...video, waitsForId: pictures.id }, ...rest.slice(after + 1)];
  }
  return next;
}

/** The lines without one of them. A line that waited for it waits for nothing. */
export const withoutLine = (lines: readonly PlanLine[], id: string): PlanLine[] =>
  lines.filter((line) => line.id !== id).map((line) => (line.waitsForId === id ? { ...line, waitsForId: null } : line));

/** The lines with one line's "what to make" changed, and its brief when one is given (`undefined` leaves it as it is). */
export const withWhat = (lines: readonly PlanLine[], id: string, what: string, brief?: TaskBrief | null): PlanLine[] =>
  lines.map((line) => {
    if (line.id !== id) return line;
    if (brief === undefined) return { ...line, what };
    // The person decided it now: what the Team chat could not write of it no longer matters.
    const { brief: _before, dropped: _lost, ...bare } = line;
    void _before;
    void _lost;
    return brief ? { ...bare, what, brief } : { ...bare, what };
  });

/** A stored draft plan's lines, read back: each line's brief through the one reader, so a line stored before there were briefs has none. */
export const storedLines = (lines: unknown): PlanLine[] =>
  (Array.isArray(lines) ? (lines as PlanLine[]) : []).map(({ brief: stored, dropped, ...line }) => {
    const brief = readBrief(line.role, stored, { files: null, plan: true });
    const lost = readDroppedParts(dropped);
    return { ...line, ...(brief ? { brief } : {}), ...(lost.length > 0 ? { dropped: lost } : {}) };
  });

/** The state a task starts in when its plan is approved: one that waits for another starts when that one's draft is approved. */
export const startingStatus = (line: Pick<PlanLine, "waitsForId">): "queued" | "waiting" => (line.waitsForId ? "waiting" : "queued");

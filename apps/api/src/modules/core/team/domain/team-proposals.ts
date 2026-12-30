import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { Campaigns, CHAT_ROLE, type Drop, dropAt, MediaRunner, type ProposalAsk, ProposalKinds, type ProposalNote, type ProposalResult } from "@/modules/core/ai/ai.module";
import { SocialAccounts } from "@/modules/core/social/social.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { ChatCampaigns } from "./chat-campaigns";
import { PlanMakers } from "./plan-makers";
import { directionOf, PLAN_MAX_TASKS, PLAN_MAKERS, planTasksNote, TASK_WHAT_MAX, waitsForTask } from "./plan-rules";
import { Plans } from "./plans";
import { CAMPAIGN_PHOTOS_MAX, productsWithoutPhoto, severalProducts, withOnlyProduct } from "./picture-products";
import { PRODUCT_MAKES, PRODUCT_PHOTOS_MAX } from "./product-rules";
import { ProductWork } from "./product-work";
import { PutOn } from "./put-on";
import { makerOf, type RoleId } from "./roles";
import { STYLE_SHAPE, styleOf } from "./campaign-styles";
import { BRIEF_LINES, briefShared, briefWritten, DIRECTION_SHAPE, ON_SHARED, readBrief, readStoryboard, REFERENCES_SHARED, storyboardShared, type Storyboard, type TaskBrief, VIDEO_WORK_SHAPE } from "./task-brief-rules";
import { Tasks } from "./tasks";
import { Team } from "./team";
import { VIDEO_MAKE } from "./video-rules";
import { soundMade } from "./video-sound-rules";
import { VideoWork } from "./video-work";

const MAX_GOAL = 500;
const MAX_NOTE = 1_000;

const campaign = z.object({
  goal: z.string().trim().min(1).max(MAX_GOAL),
  // The campaign's direction, kept as a plan's is ("" when none was written).
  direction: z.string().nullish().transform(directionOf),
  // The campaign's look (campaign-styles.ts). One that is none of ours is left out: a new plan then has the default.
  style: z
    .unknown()
    .transform((written) => styleOf(written) ?? undefined)
    .optional(),
  tasks: z
    .array(
      z
        .looseObject({
          role: z.enum(PLAN_MAKERS as [string, ...string[]]),
          what: z.string().trim().min(1).max(TASK_WHAT_MAX),
          products: z.array(z.string().max(200)).max(20).nullish(),
          waitsFor: waitsForTask,
          // In a campaign already approved: the id of the task of it that this one changes (changedPlan). None: a task more.
          changes: z.uuid().nullish(),
          brief: z.unknown().optional(),
        })
        // What was decided for the task, read by the reader a plan's line is read by (task-brief-rules.ts): the card shows what the plan will hold.
        .transform((written): { role: string; what: string; products?: string[] | null; waitsFor?: number | null; changes?: string | null; brief?: TaskBrief } => {
          const { role, what, products, waitsFor, changes } = written;
          const task = { role, what, ...(products !== undefined ? { products } : {}), ...(waitsFor !== undefined ? { waitsFor } : {}), ...(changes ? { changes } : {}) };
          const brief = readBrief(role, briefWritten(role, written), { files: null, plan: true });
          return brief ? { ...task, brief } : task;
        }),
    )
    .min(1)
    .max(PLAN_MAX_TASKS),
  // Photos of its products the person sent in the chat: what the Designer's pictures show them from.
  photos: z.array(z.uuid()).max(CAMPAIGN_PHOTOS_MAX).nullish(),
  // In a chat that has a campaign: this one is another, and starts beside it (ChatCampaigns.placeOf). Else its tasks join the one there is.
  separate: z.boolean().nullish(),
});

/** A storyboard with the work it takes the place of, when it names one. */
const withChanges = (board: Storyboard, changes: string | null | undefined): Storyboard & { changes?: string } => (changes ? { ...board, changes } : board);

/**
 * A video, as the Team chat hands it over: its storyboard (task-brief-rules.ts), the same shape a
 * plan's video and the studio's ask have. Every choice about the work is the Team chat's, made in
 * the chat and shown on the card (decided 2026-12-25, the owner): the scenes and their order, what
 * each starts from, what happens in each, the shape and whether it loops. The role is handed these
 * and decides none. An item kept before the storyboard (`from`, `fileIds`, `note`, a number of
 * `scenes`, `sceneFileId`) is read as the storyboard it was. `changes`: work of the chat it is made in place of.
 */
const videoWork = z.unknown().transform((written, context): Storyboard & { changes?: string } => {
  const board = readStoryboard(written, { files: null });
  // A product scene handed over from the chat always says its setting: the Team chat decides it, never the role.
  if (!board || board.scenes.some((scene) => scene.kind === "product" && scene.line === "" && board.note === "")) {
    context.addIssue({ code: "custom", path: ["scenes"], message: "No scene that can be made" });
    return z.NEVER;
  }
  const changes = z.uuid().nullish().safeParse(fieldOf(written, "changes"));
  if (!changes.success) {
    context.addIssue({ code: "custom", path: ["changes"], message: "The id of work of this chat, copied whole, or left out" });
    return z.NEVER;
  }
  return withChanges(board, changes.data);
});


const productWork = z.object({
  make: z.enum(PRODUCT_MAKES),
  // At least one: the product's photo is its reference, and a product is never drawn from words (productAskProblem).
  fileIds: z.array(z.uuid()).min(1).max(PRODUCT_PHOTOS_MAX),
  note: z.string().trim().max(MAX_NOTE).default(""),
  // Work of this chat outside a campaign, not approved yet, that this one is made in place of (Tasks.replaceable). None: more work.
  changes: z.uuid().nullish(),
});

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const fieldOf = (value: unknown, key: string): unknown => (typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined);
/** Tells of a photo that is not one the person sent in the chat, once for its list. */
function toldPhotos(written: unknown, sent: ReadonlySet<string>, drop: Drop, at: string): void {
  if (listOf(written).some((id) => typeof id !== "string" || !sent.has(id))) drop({ part: "photo", path: at, code: "not_sent", fix: "a photo is named by the file id of a picture the person sent in this chat, copied whole" });
}

/**
 * The photos of a product that a campaign's briefs draw it from, whichever of them "photos" left
 * out: they are the person's own from this chat, so the Designer is given them too. Not a scene's
 * example, nor a picture brought to life: those show no product to draw.
 */
const productPhotosOf = (tasks: ReadonlyArray<{ brief?: TaskBrief | null }>): string[] =>
  tasks.flatMap(({ brief }) => [...(brief?.pictures ?? []).flatMap((picture) => picture.products.flatMap((product) => product.photos)), ...(brief?.video?.scenes ?? []).flatMap((scene) => (scene.kind === "product" ? scene.photos : []))]);

/**
 * What the Team chat can hand to the team (docs/features/ai-and-chat.md, Proposals): a campaign
 * with its tasks, product shots (the Designer's) or a 3D model (the Product designer's), and a
 * video (the Videographer's: its storyboard). Each is an item of the work the person confirms, and
 * confirming goes through the plan's, the product work's and the video work's own services.
 */
@Injectable()
export class TeamProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly campaigns: Campaigns,
    private readonly plans: Plans,
    private readonly tasks: Tasks,
    private readonly planMakers: PlanMakers,
    private readonly productWork: ProductWork,
    private readonly videoWork: VideoWork,
    private readonly team: Team,
    private readonly putOn: PutOn,
    private readonly media: MediaRunner,
    private readonly flags: FeatureFlags,
    private readonly accounts: SocialAccounts,
    private readonly chatCampaigns: ChatCampaigns,
  ) {}

  /** Starts work asked for in a chat; one that takes the place of work asked for there before ends that one, once the new one is taken. */
  private async startWork({ workspaceId, userId, conversationId }: ProposalAsk, changes: string | null | undefined, ask: () => Promise<{ taskId: string }>, target: ProposalResult["target"]): Promise<ProposalResult> {
    await this.team.assertOpen();
    const before = await this.tasks.replaceable(workspaceId, conversationId, changes);
    const { taskId } = await ask();
    if (before) await this.tasks.replace(workspaceId, before, taskId, userId);
    return { target, id: taskId };
  }

  onModuleInit(): void {
    /** What of a video's sound can be made now: all that a storyboard is told it may have. */
    const sound = async () => soundMade(await this.media.soundOptions());
    const prepare = (workspaceId: string, written: unknown) => this.putOn.named(workspaceId, written);
    /** For work asked for directly: the one it takes the place of, while that can still be changed. */
    const replaced = async (workspaceId: string, conversationId: string, changes: string | null | undefined) => [await this.tasks.replaceable(workspaceId, conversationId, changes)].filter((id) => id !== null);
    /** What the Team chat is told of a campaign, for the roles a plan may give work to (`makers`): this workspace's, so it never proposes a part the plan would refuse. */
    const campaignAbout = (makers: readonly RoleId[]) =>
      `a campaign, and also a single post, or a picture with words on it: that is a campaign of one task. A role's name is never a "kind": what a role makes is a task here. {"goal": "what it is for and who it is for, one line", "direction": "the campaign's direction", "style": "the campaign's look", "photos": [file ids of photos of its products the person sent in this chat, at most ${CAMPAIGN_PHOTOS_MAX}, or leave it out], "separate": true only for another campaign beside the one this chat already has, "tasks": [{"role": one of ${makers.join(", ")}, "what": "what to make, under ${TASK_WHAT_MAX} characters", "products": ["product names from the brief"], "waitsFor": the number of the task it starts from, or null, "changes": only for a campaign that is already approved, the id of its task this one changes, "brief": what you decided for it, for a role that has one}]}, at most ${PLAN_MAX_TASKS} tasks. ${DIRECTION_SHAPE} ${STYLE_SHAPE} ${planTasksNote(makers, BRIEF_LINES).replace(/\n/g, " ")} You decide the direction and every brief, and never leave one to a role: say the direction and what each picture, scene and section is in your answer, in a line each, so the person sees what they confirm; they can change any of it on the card before confirming. A product is shown in a picture or a video only from its photo, never from words: the photos the person sent of it in this chat are the reference, and every picture and product scene is drawn from them. So "photos" holds every one of them, each time: when you propose again or change a campaign, name the same photos again, also ones sent many messages ago; a campaign proposed without them loses the product. A brief names only photos that are in "photos". When the person asked for pictures or a video of a product and sent no photo of it in this chat, ask for one before you propose, once; if they would rather go on without, propose with no "photos" and no product scene, and say that the pictures will be generic ones in the brand's identity and will not show the product. A campaign may be for several products, as a marketplace's is: ask for a photo of each one that has none here, all in one question; those still without one are in no picture, and you say which. How they are shown is the person's choice: a picture for each product, several together in one picture, or some of both. When they have not said and it changes the work, ask it once, with these as the options to pick from; say in your answer which products each picture shows. When they asked for posts, propose the posts without waiting, and say that a photo of the product lets the team add its picture. Each photo is checked as a product's references are. A post carries a link only when the brief says where to send people: when the campaign needs one and the brief has none, propose without one and say that the posts carry no link until the brief says where to send people. Each "what" says the idea's angle and who it speaks to, so whoever makes it needs nothing else from this chat. At most one campaign in a block. A 3D model is never part of a campaign, not as a task and not as an item beside it. Confirmed, the campaign is started from this chat and the team starts its tasks; in a chat that has a campaign already, its tasks join that one unless it is "separate".`;
    this.kinds.register({
      kind: "campaign",
      about: campaignAbout(PLAN_MAKERS),
      // A brief's storyboard and what is put on a piece are said once, with the chat's own video; a product's references once, with product shots.
      shared: [...briefShared(), REFERENCES_SHARED],
      sharedFor: async () => [...briefShared(await sound()), REFERENCES_SHARED],
      // Every role a plan gives work to works inside a campaign: an item named after one is told to go there.
      holds: PLAN_MAKERS,
      prepare,
      dropped: (written, sent, drop) => {
        toldPhotos(fieldOf(written, "photos"), sent, drop, "photos");
        const tasks = listOf(fieldOf(written, "tasks")).map((task, index) => {
          const role = String(fieldOf(task, "role"));
          return { role, products: listOf(fieldOf(task, "products")).filter((name) => typeof name === "string"), brief: readBrief(role, briefWritten(role, task), { files: sent, plan: true, drop: dropAt(drop, `tasks.${String(index)}.brief`) }) };
        });
        // Of several products, a photo tied to none is used for none: it could be shown as another.
        const tied = new Set(productPhotosOf(tasks));
        if (severalProducts(tasks) && tasks.some((task) => task.role === "designer") && listOf(fieldOf(written, "photos")).some((id) => typeof id === "string" && sent.has(id) && !tied.has(id))) drop({ part: "photo", path: "photos", code: "not_tied", fix: 'the campaign is about several products, so each photo in "photos" also stands in the brief of a picture, under the product it shows: "products": [{"name": ..., "photos": [its ids]}]' });
      },
      aboutFor: async (workspaceId) => campaignAbout(await this.planMakers.of(workspaceId)),
      schema: campaign,
      // The Team chat's: its plan names the role of each task.
      role: () => CHAT_ROLE,
      once: true,
      // The photos are the person's own from this chat; any other id is dropped, from the briefs too, and the campaign still stands.
      keepPictures: (payload, sent) => {
        const tasks = payload.tasks.map(({ brief: decided, ...task }): (typeof payload.tasks)[number] => {
          const brief = readBrief(task.role, decided, { files: sent, plan: true });
          return brief ? { ...task, brief } : task;
        });
        const photos = [...new Set([...(payload.photos ?? []).filter((id) => sent.has(id)), ...productPhotosOf(tasks)])].slice(0, CAMPAIGN_PHOTOS_MAX);
        // About one product, the card says which photos each picture is drawn from, also where the Team chat left it out.
        const only = severalProducts(tasks) ? null : photos.slice(0, PRODUCT_PHOTOS_MAX);
        const name = tasks.flatMap((task) => task.products ?? [])[0] ?? null;
        return { ...payload, ...(payload.photos || photos.length > 0 ? { photos } : {}), tasks: tasks.map((task) => (only && task.brief?.pictures ? { ...task, brief: { ...task.brief, pictures: withOnlyProduct(task.brief.pictures, only, name) } } : task)) };
      },
      notes: async ({ workspaceId, conversationId, started }, payload) => {
        const notes: ProposalNote[] = [];
        if (!started && (await this.chatCampaigns.placeOf(workspaceId, conversationId, payload)).plan === "approved") notes.push(payload.tasks.some((task) => task.changes) ? "changes_approved" : "joins_campaign");
        if (payload.tasks.some((task) => task.role === "social") && !(await this.accounts.list(workspaceId)).some((account) => account.state === "connected")) notes.push("no_social_account");
        if (payload.tasks.some((task) => task.role === "designer")) {
          const without = productsWithoutPhoto(payload.tasks);
          // Of one product with nothing decided for its pictures, they are all drawn from the campaign's photos.
          const given = productPhotosOf(payload.tasks).length > 0 || ((payload.photos ?? []).length > 0 && !severalProducts(payload.tasks));
          if (without > 0 && !given) notes.push("pictures_without_product");
          else if (without > 0 && severalProducts(payload.tasks)) notes.push("some_products_without_photo");
        }
        return notes;
      },
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_chat")),
      // The chat's campaign, and the pictures, models and videos asked for beside it.
      standing: async (workspaceId, conversationId) => (await Promise.all([this.plans.standing(workspaceId, conversationId), this.tasks.directWork(workspaceId, conversationId)])).filter(Boolean).join("\n\n"),
      made: (workspaceId, conversationId) => this.tasks.approvedShots(workspaceId, conversationId),
      replaces: async (workspaceId, conversationId, payload) => {
        const { campaignId, plan } = await this.chatCampaigns.placeOf(workspaceId, conversationId, payload);
        if (!campaignId || plan === "none") return [];
        // A plan that still waits for the person is written over whole: the campaign's own card is what waits then.
        return plan === "draft" ? [campaignId] : this.plans.wouldReplace(workspaceId, campaignId, payload.tasks, payload.photos ?? []);
      },
      confirm: async ({ caller, userId, workspaceId, conversationId }, payload) => {
        await this.team.assertOpen();
        // Before the campaign is started: a plan this workspace cannot run starts nothing, and says why.
        await this.plans.assertAdoptable(workspaceId, payload.tasks);
        const place = await this.chatCampaigns.placeOf(workspaceId, conversationId, payload);
        const campaignId = place.campaignId ?? (place.apart ? (await this.campaigns.start(caller, userId, payload.goal)).id : await this.campaigns.fromChat(caller, userId, conversationId, payload.goal));
        await this.plans.adopt(caller, userId, campaignId, payload.tasks, payload.photos ?? [], payload.direction, payload.style ?? null);
        return { target: "campaign", id: campaignId };
      },
    });
    this.kinds.register({
      kind: "product_work",
      about: `product shots, or a 3D model, of one product: {"make": "shots" or "model3d", "fileIds": [ids of photos of the product the person sent, up to ${PRODUCT_PHOTOS_MAX}], "note": "the setting for shots, or what to change", "changes": only for work of this chat that is not approved yet and is made again in another way, its id}. Every picture is the Designer's work, product shots included: "shots" goes to the Designer. The Product designer makes one thing, a 3D model ("model3d"), and only when one is needed: the person asked for a 3D model, or for something only a model gives (the product turned and seen from every side on their store's page). Never propose a 3D model for pictures, in place of shots, or beside them unasked. A 3D model is never made with a campaign: it is asked for on its own, or for the store's website, and never stands in one block with a campaign. Asked for both, propose the campaign, say in a line that the 3D model is made on its own, and propose it once the campaign's card is confirmed; when you are not sure which they mean, it is shots. The photos are the reference, and they go with the work every time: "fileIds" holds every photo of this product the person sent in this chat, also ones sent many messages ago, and when you propose again or change what you proposed, the same photos again. A photo of the product is its reference: shots keep the product exactly as the photo shows it, so the note says only the setting and the mood; every shot is square, so never ask for or promise another shape: a picture needed tall or wide is a campaign's picture; nothing is written on a shot, so when the person wants words on the picture propose it as a campaign's picture; never describe the product's look, and never ask for another product, container, colour, flavour or size than a photo shows (for those, a photo of that very product is needed). The team cannot change the product itself in a photo, its label, colour or text included: asked for that, propose nothing for it, say so in a line, and offer to go on with the product as the photo shows it or to wait for a photo of the changed one. A pack or a box of one item needs one photo of the item: the note says how many of it to show together and how. A set of different items needs a photo of each item, all in "fileIds": the note says they are a set and how they sit together, and an item with no photo is not in it until the person sends its photo. A product's picture is never made up: "fileIds" always holds at least one photo of this very product that the person sent in this chat, for shots and for a 3D model alike. Its photos are checked as a product's references are; what the work itself puts right around the product, say in the note.`,
      shared: [REFERENCES_SHARED],
      dropped: (written, sent, drop) => toldPhotos(fieldOf(written, "fileIds"), sent, drop, "fileIds"),
      schema: productWork,
      role: (payload) => makerOf(payload.make),
      // Decided 2026-12-30, the owner: a 3D model is asked for alone or for the website, never with a campaign. Shots may stand beside one.
      apartFrom: (payload) => (payload.make === "model3d" ? ["campaign"] : []),
      // The photos are the person's own from this chat; with none left, there is nothing to start from.
      keepPictures: (payload, sent) => {
        const fileIds = payload.fileIds.filter((id) => sent.has(id));
        return fileIds.length > 0 ? { ...payload, fileIds } : null;
      },
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_media")),
      replaces: (workspaceId, conversationId, { changes }) => replaced(workspaceId, conversationId, changes),
      confirm: (ask, { changes, ...work }) => this.startWork(ask, changes, () => this.productWork.ask(ask.workspaceId, ask.userId, work), "product_work"),
    });
    this.kinds.register({
      kind: "video_work",
      about: VIDEO_WORK_SHAPE,
      shared: [storyboardShared(), ON_SHARED, REFERENCES_SHARED],
      sharedFor: async () => [storyboardShared(await sound()), ON_SHARED, REFERENCES_SHARED],
      // The Videographer's name for its only work handed over by itself.
      aliases: [makerOf(VIDEO_MAKE)],
      prepare,
      dropped: (written, sent, drop) => void readStoryboard(written, { files: sent, drop }),
      schema: videoWork,
      role: () => makerOf(VIDEO_MAKE),
      // The pictures are the person's own from this chat: a scene that names another is dropped, and with none left there is nothing to make a video of. A scene example that is not one of them is left out, and its scene still stands.
      keepPictures: (payload, sent) => {
        const board = readStoryboard(payload, { files: sent });
        return board && withChanges(board, payload.changes);
      },
      offered: async () => (await this.flags.isEnabled("agents")) && (await this.flags.isEnabled("ai_video")),
      replaces: (workspaceId, conversationId, { changes }) => replaced(workspaceId, conversationId, changes),
      confirm: (ask, { changes, ...board }) => this.startWork(ask, changes, () => this.videoWork.ask(ask.workspaceId, ask.userId, board), "video_work"),
    });
  }
}

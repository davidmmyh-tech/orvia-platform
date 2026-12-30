import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type ProposalKind, ProposalKinds, readWork, splitProposals } from "@/modules/core/ai/ai.module";
import { withCatalogIds } from "./put-on-rules";
import { PLAN_MAKERS } from "./plan-rules";
import { TeamProposals } from "./team-proposals";

type Name = "haikuVideoWithNamedProduct" | "haikuRolesAsKinds" | "haikuCampaignPartsAsItems" | "sonnetVideoNested" | "sonnetDesignerAsKind" | "sonnetVoiceoverNested" | "sonnetCampaignPriceByName" | "haikuBracketsLeftOpen" | "sonnetPicturesBesideTask";
const blocks = JSON.parse(readFileSync(join(process.cwd(), "test/fixtures/real-model-blocks.json"), "utf8")) as Record<Name, string>;
/** The photo the person sent in every one of those conversations. */
const PHOTO = "4aaa4601-952e-4574-baf4-f7780b243746";
const TOTE = "7b0b6c0e-3a55-4c7e-9f3e-1d2f3a4b5c6d";

/**
 * docs/features/ai-and-chat.md, Proposals; plan 17 stage 12. The blocks are as the two real models
 * wrote them on 2026-12-26 (test/fixtures/real-model-blocks.json), read by the kinds as they are
 * registered: five of nine made no card then, and nothing said so.
 */
describe("the blocks real models wrote, read by the team's kinds", () => {
  const kinds = new ProposalKinds();
  let offered: Map<string, ProposalKind>;

  beforeAll(async () => {
    const open = { isEnabled: async () => true };
    const none = {} as never;
    const putOn = { named: async (_workspaceId: string, written: unknown) => ({ written: withCatalogIds(written, { products: [{ id: TOTE, names: ["Real leather tote", "شنطة توت جلد طبيعي"] }], discounts: [], known: new Set() }), help: "The store's products" }) };
    const media = { soundOptions: async () => ({ music: false, voices: [] }) };
    new TeamProposals(kinds, none, none, none, { of: async () => PLAN_MAKERS } as never, none, none, none, putOn as never, media as never, open as never, none, none).onModuleInit();
    offered = new Map((await kinds.offered()).map((kind) => [kind.kind, kind]));
  });

  async function read(name: Name) {
    const { proposals, unread } = splitProposals(blocks[name], [...offered.keys()]);
    expect(unread).toEqual([]);
    const { written } = await offered.get("campaign")!.prepare!("w1", proposals);
    return readWork(written as typeof proposals, offered, new Set([PHOTO]));
  }

  it("a video whose storyboard stands under a key of its own is that video, whole", async () => {
    for (const [name, scenes] of [["sonnetVideoNested", 2], ["sonnetVoiceoverNested", 1]] as const) {
      const { items, dropped } = await read(name);
      expect(items).toMatchObject([{ kind: "video_work", payload: { shape: "tall", scenes: Array.from({ length: scenes }, () => ({ kind: "product", photos: [PHOTO] })), on: { logo: true, end: { on: true, items: ["text", "storeAddress"] } } } }]);
      expect(dropped).toEqual([]);
    }
  });

  it("parts of a campaign written as items are not guessed into one: each is told, with where it belongs", async () => {
    for (const name of ["haikuRolesAsKinds", "haikuCampaignPartsAsItems", "sonnetDesignerAsKind"] as const) {
      const { items, dropped } = await read(name);
      expect(items).toEqual([]);
      expect(dropped.length).toBeGreaterThan(0);
      for (const lost of dropped) {
        expect(lost).toMatchObject({ part: "part", code: expect.stringMatching(/^unknown_kind_(designer|social|video)$/) as string });
        expect(lost.fix).toContain('inside a "campaign" item, so write it as a task there');
      }
    }
  });

  it("a 3D model is never handed over with a campaign: it is left out and said; shots may stand beside one, and a model stands alone", () => {
    const campaign = { kind: "campaign", goal: "Sell the tote", direction: "Calm", tasks: [{ role: "social", what: "Three posts", products: [], waitsFor: null, brief: { posts: 3 } }] };
    const product = (make: string) => ({ kind: "product_work", make, fileIds: [PHOTO], note: "On stone" });
    const read = (...items: unknown[]) => readWork([{ kind: "work", payload: { items } }], offered, new Set([PHOTO]));
    const both = read(campaign, product("model3d"));
    expect(both.items.map((item) => item.kind)).toEqual(["campaign"]);
    expect(both.dropped).toMatchObject([{ part: "apart", path: "items.1", code: "made_apart" }]);
    expect(read(campaign, product("shots"))).toMatchObject({ items: [{ kind: "campaign" }, { kind: "product_work" }], dropped: [] });
    expect(read(product("model3d"))).toMatchObject({ items: [{ kind: "product_work", payload: { make: "model3d" } }], dropped: [] });
  });

  it("a campaign whose last brackets were left open is read, and what was not a brief is told", async () => {
    const { items, dropped } = await read("haikuBracketsLeftOpen");
    expect(items).toMatchObject([{ kind: "campaign", payload: { photos: [PHOTO], tasks: [{ role: "social", waitsFor: 2 }, { role: "designer" }] } }]);
    expect(dropped).toMatchObject([{ part: "brief", path: "items.0.tasks.0.brief", code: "not_read" }, { part: "brief", path: "items.0.tasks.1.brief", code: "not_read" }]);
  });

  it("pictures decided beside a task's words, and not under its brief, are its brief", async () => {
    const { items, dropped } = await read("sonnetPicturesBesideTask");
    const task = (items[0]!.payload.tasks as Array<{ role: string; brief?: { pictures?: unknown[] } }>).find((each) => each.role === "designer")!;
    expect(task.brief!.pictures).toHaveLength(7);
    expect(task).not.toHaveProperty("pictures");
    // It never said how many posts: told, so it is asked for.
    expect(dropped).toMatchObject([{ part: "brief", path: "items.0.tasks.0.brief" }]);
  });

  it("a price whose product was named by its name in the store keeps it", async () => {
    const { items } = await read("sonnetCampaignPriceByName");
    const tasks = (items[0]!.payload as { tasks: Array<{ role: string; brief?: { pictures?: Array<{ on: unknown }> } }> }).tasks;
    for (const picture of tasks.find((task) => task.role === "designer")!.brief!.pictures!) expect(picture.on).toMatchObject({ items: ["price", "storeAddress"], productId: TOTE });
  });

  it("a price whose product no name tells is lost and said, for the model with the way to put it right, and the video stands", async () => {
    const { items, dropped } = await read("haikuVideoWithNamedProduct");
    expect(items).toMatchObject([{ kind: "video_work", payload: { on: { end: { items: ["text", "storeAddress"] } } } }]);
    expect(new Set(dropped.map((each) => each.part))).toEqual(new Set(["put_on"]));
    expect(dropped[0]!.path).toMatch(/^items\.0\.on\.end/);
    // What was written is for nobody's log.
    expect(JSON.stringify(dropped.map(({ path, code }) => ({ path, code })))).not.toContain("tote-bag");
  });

  describe("a campaign about several products", () => {
    const WALLET = "5cc9c0f0-6b0b-4f7e-8a53-0f6a1c1f2b3c";
    const campaign = (photos: string[], pictures: object[], products: string[]) => ({ kind: "campaign", goal: "Sell the range", direction: "Calm", photos, tasks: [{ role: "designer", what: "Pictures", products, waitsFor: null, brief: { pictures } }] });
    const read = (item: object) => readWork([{ kind: "work", payload: { items: [item] } }], offered, new Set([PHOTO, WALLET]));
    const picturesOf = (items: Array<{ payload: Record<string, unknown> }>) => (items[0]!.payload.tasks as Array<{ brief: { pictures: Array<{ products: unknown }> } }>)[0]!.brief.pictures.map((picture) => picture.products);
    const tote = { name: "Tote", photos: [PHOTO] };
    const wallet = { name: "Wallet", photos: [WALLET] };

    it("keeps several in one picture and each with its own photo", () => {
      const { items, dropped } = read(campaign([PHOTO, WALLET], [{ shows: "Both on a shelf", products: [tote, wallet] }, { shows: "The wallet", products: [wallet] }], ["Tote", "Wallet"]));
      expect(picturesOf(items)).toEqual([[tote, wallet], [wallet]]);
      expect(dropped).toEqual([]);
    });

    it("a photo tied to no product is asked about, never guessed; of one product it goes to its pictures", () => {
      const several = read(campaign([PHOTO, WALLET], [{ shows: "The tote", products: [tote] }, { shows: "The wallet", products: ["Wallet"] }], ["Tote", "Wallet"]));
      expect(picturesOf(several.items)).toEqual([[tote], [{ name: "Wallet", photos: [] }]]);
      expect(several.dropped).toMatchObject([{ part: "photo", code: "not_tied" }]);
      const one = read(campaign([PHOTO], [{ shows: "On a shelf" }], ["Tote"]));
      expect(picturesOf(one.items)).toEqual([[tote]]);
      expect(one.dropped).toEqual([]);
    });
  });

  it("tells the model of music and a voiceover only when they can be made", async () => {
    const told = (await kinds.told("w1")).flatMap((kind) => kind.shared ?? []).map((shared) => shared.text).join("\n");
    expect(told).not.toMatch(/Music is light and instrumental and is on unless/);
    expect(told).not.toContain("A voiceover is off unless the person asked for one");
  });
});

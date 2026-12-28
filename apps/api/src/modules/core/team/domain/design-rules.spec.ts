import { DESIGN_FORMATS, DESIGN_PICTURES_MAX, joinPictures, pictureForPost, postsForDesign, redonePicture, splitPictures } from "./design-rules";
import { PLAN_MAX_TASKS } from "./plan-rules";
import { instructionsOf, ROLES } from "./roles";
import { WRITES_NO_WORDS } from "@/modules/core/ai/ai.module";

describe("pictures of a set that all name the same posts", () => {
  it("go one to a post, in order (both posts went out with the first picture, 2026-12-26)", () => {
    const set = (first: string, second: string) => splitPictures(`### Picture: posts ${first} | square\nA bag on a desk.\n\n### Picture: posts ${second} | square\nA bag by a door.`).map((picture) => picture.forPosts);
    expect(set("1, 2", "1, 2")).toEqual([[1], [2]]);
    // Decided otherwise by who wrote them: left as it is.
    expect(set("1, 2", "3")).toEqual([[1, 2], [3]]);
    expect(set("1", "1")).toEqual([[1], [1]]);
  });
});

describe("design rules", () => {
  it("splits the Designer's draft into its pictures: the posts each goes with, its format and its description", () => {
    const draft = "Posts 5 and 6 have no picture.\n\n### Picture: posts 1, 4 | portrait\nA can on a marble counter.\nNo words on the picture.\n\n### Picture: posts 2 | Tall\nA hand lifting a can.\n\n### Picture: | wide\nA banner.\n\n### Picture 4: post 3\nA crate of cans.";
    expect(splitPictures(draft)).toEqual([
      { forPosts: [1, 4], format: "portrait", prompt: "A can on a marble counter.\nNo words on the picture." },
      { forPosts: [2], format: "tall", prompt: "A hand lifting a can." },
      { forPosts: [], format: "wide", prompt: "A banner." },
      { forPosts: [3], format: "square", prompt: "A crate of cans." },
    ]);
  });

  it("takes a draft with no heading as one square picture; drops an empty block; caps the set", () => {
    expect(splitPictures("A can on a counter.")).toEqual([{ forPosts: [], format: "square", prompt: "A can on a counter." }]);
    expect(splitPictures("### Picture: posts 1 | square\n\n### Picture: posts 2 | square\nA can.")).toEqual([{ forPosts: [2], format: "square", prompt: "A can." }]);
    expect(splitPictures("  ")).toEqual([]);
    const many = Array.from({ length: DESIGN_PICTURES_MAX + 3 }, (_, i) => `### Picture: posts ${String(i + 1)} | square\nPicture ${String(i)}`).join("\n");
    expect(splitPictures(many)).toHaveLength(DESIGN_PICTURES_MAX);
  });

  it("makes every format with the same longest side, in steps an image model takes", () => {
    for (const [width, height] of Object.values(DESIGN_FORMATS)) {
      expect(Math.max(width, height)).toBe(1024);
      expect(width % 64).toBe(0);
      expect(height % 64).toBe(0);
    }
  });

  it("lists the posts for the Designer, numbered, with their channel and words", () => {
    const post = { hashtags: [], day: null, date: null, now: false, time: null };
    expect(postsForDesign([{ ...post, channel: "instagram", caption: "Gift sets are here.", callToAction: "Shop now." }, { ...post, channel: null, caption: "Free delivery.", callToAction: null }])).toBe("Post 1 (instagram):\nGift sets are here.\nShop now.\n\nPost 2 (no channel):\nFree delivery.");
  });

  it("gives a post the picture that names it; by place when none is named; one picture for all when it is alone", () => {
    const named = [{ forPosts: [1, 3] }, { forPosts: [2] }];
    expect(pictureForPost(named, 3)).toBe(named[0]);
    expect(pictureForPost(named, 2)).toBe(named[1]);
    expect(pictureForPost(named, 4)).toBeNull();
    const unnamed = [{ forPosts: [] }, { forPosts: [] }];
    expect(pictureForPost(unnamed, 2)).toBe(unnamed[1]);
    expect(pictureForPost(unnamed, 3)).toBeNull();
    const one = [{ forPosts: [] }];
    expect(pictureForPost(one, 5)).toBe(one[0]);
    expect(pictureForPost([], 1)).toBeNull();
  });

  it("writes a set back in the shape it is read in", () => {
    const set = [
      { forPosts: [1, 4], format: "portrait" as const, prompt: "A can on a counter.\nNo words on the picture." },
      { forPosts: [], format: "wide" as const, prompt: "A banner." },
    ];
    expect(joinPictures(set)).toBe("### Picture: posts 1, 4 | portrait\nA can on a counter.\nNo words on the picture.\n\n### Picture: | wide\nA banner.");
    expect(splitPictures(joinPictures(set))).toEqual(set);
  });

  it("a picture made again keeps its posts and shape unless the Designer named others", () => {
    const old = { forPosts: [2], format: "tall" as const, prompt: "A hand lifting a can." };
    expect(redonePicture(old, "A hand lifting a can, at night.")).toEqual({ forPosts: [2], format: "tall", prompt: "A hand lifting a can, at night." });
    expect(redonePicture(old, "### Picture: posts 2 | square | A can at night\nA can.")).toMatchObject({ title: "A can at night" });
    expect(redonePicture(old, "### Picture: posts 2 | square\nA can at night.")).toEqual({ forPosts: [2], format: "square", prompt: "A can at night." });
    expect(redonePicture(old, "### Picture: | wide\nA can at night.\n### Picture: posts 9 | tall\nAnother.")).toEqual({ forPosts: [2], format: "wide", prompt: "A can at night." });
    expect(redonePicture(old, "  ")).toBeNull();
  });

  it("the Designer is told the picture brief, and the Team chat how to ask for pictures", () => {
    expect(ROLES.designer.instructions).toContain("### Picture: posts <numbers> | <format> | <title>");
    // No writer of pictures asks a model for words: a campaign's, product shots', a scene's still.
    for (const told of [ROLES.designer.instructions, instructionsOf("designer", "shots"), instructionsOf("video", "scene")]) {
      expect(told).toContain(WRITES_NO_WORDS);
      expect(told).not.toMatch(/in quotes|six words/);
    }
    expect(ROLES.social.instructions).not.toContain("### Picture:");
    expect(PLAN_MAX_TASKS).toBeGreaterThan(0);
  });
});

describe("a set where only headed writing is a picture (product shots)", () => {
  it("draws nothing from a note with no heading, and the headed pictures as usual", () => {
    expect(splitPictures("The photo shows a red can, not the bottle asked for. Send a photo of the bottle.", true)).toEqual([]);
    expect(splitPictures("A note first.\n### Picture: | square\nThe product from the photo, unchanged, on a marble table.", true)).toEqual([{ forPosts: [], format: "square", prompt: "The product from the photo, unchanged, on a marble table." }]);
    // Without it, a draft with no heading is one picture, as before.
    expect(splitPictures("A tote on a table.")).toHaveLength(1);
  });
});


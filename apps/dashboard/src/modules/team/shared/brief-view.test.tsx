import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import type { Storyboard, TaskBrief } from "./brief";
import { BriefView, DecidedBrief, StoryboardView } from "./brief-view";

const show = (ui: React.ReactElement) => renderWithRouter(ui, "/w/w1/team");
const rows = (name: string) => Array.from(screen.getByRole("list", { name }).children).map((row) => row.textContent);
const PICTURES: TaskBrief = {
  pictures: [
    { shows: "The tote on a wooden shelf", product: "Classic tote", photos: ["p1", "p2"], format: "portrait" },
    { shows: "A hand holding the mug", product: null, photos: [], format: null },
  ],
};
const BOARD: Storyboard = {
  shape: "wide",
  loop: true,
  note: "Slow and calm",
  scenes: [
    { kind: "picture", fileId: "tote", picture: null, line: "Steam rises" },
    { kind: "picture", fileId: null, picture: 2, line: "" },
    { kind: "product", photos: ["p1", "p2"], line: "On a marble counter", example: "cap" },
  ],
};
const PAGE: TaskBrief = { page: { purpose: "Sell the gift sets", sections: ["A hero with the offer", "The three sets"] } };

/** docs/features/plan-and-tasks.md, Briefs and Reviewing a draft */
describe("what was decided for a task, read only", () => {
  afterEach(() => window.localStorage.clear());

  it("draws a Designer's pictures: what each shows, its product and format, and the photos it is drawn from", async () => {
    await show(<BriefView workspaceId="w1" brief={PICTURES} />);
    expect(rows("Pictures")).toEqual(["1.The tote on a wooden shelfProduct: Classic tote · Portrait", "2.A hand holding the mug"]);
    const photos = within(screen.getByRole("list", { name: "Photos of the product" })).getAllByRole("link");
    expect(photos.map((photo) => [photo.getAttribute("title"), photo.getAttribute("href")])).toEqual([
      ["Product photo 1", expect.stringContaining("/workspaces/w1/files/p1/")],
      ["Product photo 2", expect.stringContaining("/workspaces/w1/files/p2/")],
    ]);
    // A brief of pictures alone draws no storyboard and no page.
    expect(screen.queryByRole("list", { name: "Scenes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Sections" })).not.toBeInTheDocument();
  });

  it("draws a video's storyboard: its shape, how many scenes, that it loops, its note, and each scene with what it starts from and what happens", async () => {
    await show(<BriefView workspaceId="w1" brief={{ video: BOARD }} />);
    expect(screen.getByText("Wide · Scenes: 3 · Loops")).toBeInTheDocument();
    expect(screen.getByText("Slow and calm")).toBeInTheDocument();
    expect(rows("Scenes")).toEqual(["1.A picture brought to life: Steam rises", "2.The Designer's picture 2", "3.The product in a scene: On a marble counterScene example:"]);
    const [first, second, third] = Array.from(screen.getByRole("list", { name: "Scenes" }).children) as HTMLElement[];
    // A picture scene shows its picture; one that waits for the Designer has none yet.
    expect(within(first!).getByTitle("Picture 1")).toHaveAttribute("href", expect.stringContaining("/files/tote/"));
    expect(within(second!).queryByRole("link")).not.toBeInTheDocument();
    // A product scene shows the photos of the product, then the example of a scene it follows.
    expect(within(third!).getAllByRole("link").map((link) => link.getAttribute("title"))).toEqual(["Product photo 1", "Product photo 2", "Scene example"]);
    expect(within(third!).getByTitle("Scene example")).toHaveAttribute("href", expect.stringContaining("/files/cap/"));
  });

  it("a storyboard that does not loop and has no note says neither", async () => {
    await show(<StoryboardView workspaceId="w1" board={{ shape: "tall", loop: false, note: "", scenes: [{ kind: "picture", fileId: "tote", picture: null, line: "" }] }} />);
    expect(screen.getByText("Tall · Scenes: 1")).toBeInTheDocument();
    expect(rows("Scenes")).toEqual(["1.A picture brought to life"]);
  });

  it("draws a page: what it is for, and its sections in order", async () => {
    await show(<BriefView workspaceId="w1" brief={PAGE} />);
    expect(screen.getByText("What it is for:").parentElement).toHaveTextContent("What it is for: Sell the gift sets");
    expect(rows("Sections")).toEqual(["1.A hero with the offer", "2.The three sets"]);
  });

  it("where a draft is reviewed, what was decided is open while it is short, and closes and opens under its heading", async () => {
    await show(<DecidedBrief workspaceId="w1" direction="Warm and quiet." brief={PAGE} />);
    const decided = screen.getByRole("region", { name: "What was decided" });
    const heading = within(decided).getByRole("button", { name: "What was decided" });
    expect(heading).toHaveAttribute("aria-expanded", "true");
    expect(within(decided).getByText("Direction:").parentElement).toHaveTextContent("Direction: Warm and quiet.");
    expect(within(decided).getByText("Sell the gift sets")).toBeVisible();
    fireEvent.click(heading);
    expect(heading).toHaveAttribute("aria-expanded", "false");
    expect(within(decided).getByText("Sell the gift sets")).not.toBeVisible();
    fireEvent.click(heading);
    expect(within(decided).getByText("Sell the gift sets")).toBeVisible();
  });

  it("a long one opens closed under its heading: more than a few lines, or a long direction", async () => {
    const sections = ["A hero", "The sets", "What is in each", "Delivery", "Questions"];
    const lines = await show(<DecidedBrief workspaceId="w1" direction={null} brief={{ page: { purpose: "Sell the gift sets", sections } }} />);
    const heading = screen.getByRole("button", { name: "What was decided" });
    expect(heading).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Questions")).not.toBeVisible();
    fireEvent.click(heading);
    expect(heading).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Questions")).toBeVisible();
    // No direction was decided: none is said.
    expect(screen.queryByText("Direction:")).not.toBeInTheDocument();
    lines.unmount();

    await show(<DecidedBrief workspaceId="w1" direction={"Warm. ".repeat(50)} brief={null} />);
    expect(screen.getByRole("button", { name: "What was decided" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Direction:")).not.toBeVisible();
  });

  it("says nothing when neither a direction nor a brief was decided", async () => {
    const none = await show(<DecidedBrief workspaceId="w1" direction={null} brief={null} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(screen.queryByText("What was decided")).not.toBeInTheDocument();
    none.unmount();
    await show(<DecidedBrief workspaceId="w1" direction="" brief={null} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await show(<DecidedBrief workspaceId="w1" direction="دافي وهادي" brief={{ ...PICTURES, video: BOARD, ...PAGE }} />);
    const decided = screen.getByRole("region", { name: "اللي اتقرر" });
    // All three parts: long, so it opens closed.
    fireEvent.click(within(decided).getByRole("button", { name: "اللي اتقرر" }));
    expect(within(decided).getByText("الاتجاه:").parentElement).toHaveTextContent("الاتجاه: دافي وهادي");
    expect(rows("الصور")[0]).toBe("1.The tote on a wooden shelfالمنتج: Classic tote · بالطول");
    expect(within(decided).getByText("عريض · المشاهد: 3 · بيتكرر")).toBeInTheDocument();
    expect(rows("المشاهد")).toEqual(["1.صورة بتتحرك: Steam rises", "2.صورة المصمم رقم 2", "3.المنتج في مشهد: On a marble counterمثال المشهد:"]);
    expect(within(decided).getByText("الغرض منها:")).toBeInTheDocument();
    expect(rows("الأقسام")).toHaveLength(2);
  });
});

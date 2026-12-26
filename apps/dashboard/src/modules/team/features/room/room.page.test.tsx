import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { RoomPage } from "./room.page";

const base = "/v1/workspaces/w1/team";
const IDS = ["web", "social", "designer", "product"] as const;
/** The team as the API answers it: everyone, with where their tasks are. */
const NONE = { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 };
/** What each role can do, as the API says it. */
const CAN: Record<(typeof IDS)[number], string[]> = { web: ["plan_tasks", ], social: ["plan_tasks", ], designer: ["plan_tasks", ], product: ["direct_work", ] };
const team = (tasks: Record<string, object> = {}, can: Record<string, string[]> = CAN) => ok({ roles: IDS.map((id) => ({ id, team: "marketing", abilities: can[id], autoApprove: id === "product" ? null : false, tasks: { ...NONE, ...tasks[id] } })) });

// jsdom draws no 3D, so the page shows the room as its plain list: the same buttons, the same choices.
const page = (manages = true) => renderWithRouter(<RoomPage workspaceId="w1" manages={manages} />, "/w/w1/team");
const open = async (label: string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("RoomPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows everyone on the team", async () => {
    mockApi({ [`GET ${base}`]: () => team() });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open the Web designer", "Open the Social manager", "Open the Designer", "Open the Product designer"]);
    // A role that does not exist is not shown.
    expect(screen.queryByText("Analyst")).not.toBeInTheDocument();
  });

  it("the Web designer's work is the store's site and a campaign's landing page: the way to its editor, and its tasks", async () => {
    const at = "2026-01-12T09:00:00.000Z";
    const landingPage = { taskId: "t1", role: "web", campaignId: "c1", campaignTitle: "Winter launch", what: "A landing page", status: "in_review", error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, changePicture: null, draft: { version: 1, text: "Gift sets", fileId: null, pageId: "p1", preview: false, pictures: [], posts: [], createdAt: at }, updatedAt: at };
    mockApi({ [`GET ${base}`]: () => ok({ roles: [{ id: "web", team: "marketing", abilities: ["draft_site", "plan_tasks", ], tasks: { ...NONE, inReview: 1 } }] }), [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [landingPage] }) });
    await page();
    await open("Open the Web designer: 1 to review");
    const person = await screen.findByRole("dialog", { name: "Web designer" });
    expect(within(person).getByText(/Drafts your store's site from your brief/)).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Open your site's editor" })).toHaveAttribute("href", "/w/w1/website/editor");
    expect(within(person).getByRole("link", { name: "View work history" })).toBeInTheDocument();
    fireEvent.click(within(person).getByRole("button", { name: "Review the Web designer's work" }));
    // A landing page is looked at, and published, on its own page.
    expect(await screen.findByRole("link", { name: "Open the page" })).toHaveAttribute("href", "/w/w1/website/pages/p1");
  });

  it("the Store manager's work is the store's products: the way to them, with no tasks or history of its own", async () => {
    mockApi({ [`GET ${base}`]: () => ok({ roles: [{ id: "store", team: "marketing", abilities: ["draft_product", ], tasks: NONE }] }) });
    await page();
    await open("Open the Store manager");
    const person = await screen.findByRole("dialog", { name: "Store manager" });
    expect(within(person).getByText(/Turns what you tell it into a product ready for your store/)).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Open your products" })).toHaveAttribute("href", "/w/w1/products");
    expect(within(person).queryByRole("button", { name: /work/ })).not.toBeInTheDocument();
    expect(within(person).queryByRole("link", { name: "View work history" })).not.toBeInTheDocument();
  });

  it("says on each person where their tasks are, and offers the review first", async () => {
    mockApi({ [`GET ${base}`]: () => team({ web: { inReview: 2, queued: 1 }, social: { working: 1 }, designer: { waiting: 1, failed: 1 } }) });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open the Web designer: 2 to review, 1 queued",
      "Open the Social manager: Working on 1",
      "Open the Designer: 1 waiting, 1 failed",
      "Open the Product designer",
    ]);
    const web = within(room).getByRole("button", { name: /Open the Web designer/ });
    expect(within(web).getByText("2 to review")).toBeInTheDocument();
    expect(within(web).getByText("1 queued")).toBeInTheDocument();
    fireEvent.click(web);
    const dialog = await screen.findByRole("dialog", { name: "Web designer" });
    expect(within(dialog).getByText("2 to review")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Review the Web designer's work" })).toBeInTheDocument();
  });

  it("choosing someone offers to see their work and open their work history; nobody is let go", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => team() });
    await page();
    await open("Open the Social manager");
    const person = await screen.findByRole("dialog", { name: "Social manager" });
    expect(within(person).getByRole("button", { name: "See the Social manager's work" })).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/social/work");
    expect(within(person).queryByRole("button", { name: /Let .* go|Hire/ })).not.toBeInTheDocument();
    expect(requests.every((r) => r.method === "GET")).toBe(true);
  });

  it("the Product designer's work is a page of its own, the product studio: asked and reviewed there", async () => {
    mockApi({ [`GET ${base}`]: () => team({ product: { inReview: 1 } }) });
    await page();
    await open("Open the Product designer: 1 to review");
    const person = await screen.findByRole("dialog", { name: "Product designer" });
    expect(within(person).getByText(/Makes a 3D model of a product from your photos of it, when you need one./)).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Review in the product studio" })).toHaveAttribute("href", "/w/w1/team/product");
    expect(within(person).queryByRole("button", { name: "Review the Product designer's work" })).not.toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/product/work");
  });

  it("the Videographer's work is a page of its own too, the video studio; its history stays one step away", async () => {
    const videographer = (tasks: object, abilities: string[]) => ok({ roles: [{ id: "video", team: "marketing", abilities, autoApprove: null, tasks: { ...NONE, ...tasks } }] });
    const answer = videographer({ inReview: 1 }, ["direct_work", "plan_tasks"]);
    mockApi({ [`GET ${base}`]: () => answer });
    await page();
    await open("Open the Videographer: 1 to review");
    const person = await screen.findByRole("dialog", { name: "Videographer" });
    expect(within(person).getByText("Turns your pictures into a short video for your posts and your store.")).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Review in the video studio" })).toHaveAttribute("href", "/w/w1/team/video");
    expect(within(person).queryByRole("link", { name: /product studio/ })).not.toBeInTheDocument();
    expect(within(person).queryByRole("button", { name: "Review the Videographer's work" })).not.toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/video/work");
  });

  it("with nothing to review, the Videographer's desk opens the video studio, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok({ roles: [{ id: "video", team: "marketing", abilities: ["direct_work", "plan_tasks"], autoApprove: null, tasks: NONE }] }) });
    await page();
    await open("افتح مصوّر الفيديو");
    const person = await screen.findByRole("dialog", { name: "مصوّر الفيديو" });
    expect(within(person).getByRole("link", { name: "افتح استوديو الفيديو" })).toHaveAttribute("href", "/w/w1/team/video");
  });

  it("offers what the API says a role can do, whoever the role is", async () => {
    // The API's answer decides, not the role's id: here the Web designer cannot be talked to, and the Product designer is no longer asked directly.
    mockApi({ [`GET ${base}`]: () => team({}, { ...CAN, web: ["plan_tasks"], product: ["plan_tasks", ] }) });
    await page();
    await open("Open the Web designer");
    const web = await screen.findByRole("dialog", { name: "Web designer" });
    expect(within(web).queryByRole("button", { name: "Talk to the Web designer" })).not.toBeInTheDocument();
    expect(within(web).getByRole("button", { name: "See the Web designer's work" })).toBeInTheDocument();
    fireEvent.keyDown(web, { key: "Escape" });
    await open("Open the Product designer");
    const product = await screen.findByRole("dialog", { name: "Product designer" });
    expect(within(product).queryByRole("link", { name: /product studio/ })).not.toBeInTheDocument();
    expect(within(product).getByRole("button", { name: "See the Product designer's work" })).toBeInTheDocument();
  });

  it("says when the team did not load, and reads it again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : team()) });
    await page();
    expect(await screen.findByText("Your team did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Open the Web designer" })).toBeInTheDocument();
  });

  describe("someone's work", () => {
    const work = async (role = "Web designer") => {
      await page();
      await open(`Open the ${role}`);
      fireEvent.click(await screen.findByRole("button", { name: `See the ${role}'s work` }));
      return screen.findByRole("dialog", { name: `The ${role}'s work` });
    };
    const draft = { version: 1, text: "Give warmth this winter.", fileId: null, preview: false, pictures: [], posts: [], createdAt: "2026-01-12T09:00:00.000Z" };
    const output = { taskId: "t1", role: "web", campaignId: "c1", campaignTitle: "Winter launch", what: "A landing page for the gift sets", status: "in_review", error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, changePicture: null, draft, updatedAt: "2026-01-12T09:00:00.000Z" };
    const tasks = `${base}/tasks`;

    it("lists each draft with its task, campaign and where it stands", async () => {
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [output] }) });
      const dialog = await work();
      const item = (await within(dialog).findByRole("heading", { level: 3, name: "A landing page for the gift sets" })).closest("li")!;
      expect(within(item).getByText("Needs review")).toBeInTheDocument();
      expect(within(item).getByText("Give warmth this winter.")).toBeInTheDocument();
      expect(within(item).getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1/plan");
      expect(within(item).getByText(/Draft 1 · Jan 12, 2026/)).toBeInTheDocument();
    });

    it("approves a draft in review, and the list and the room are read again", async () => {
      let status = "in_review";
      const requests = mockApi({
        [`GET ${base}`]: () => team({ web: { inReview: status === "in_review" ? 1 : 0 } }),
        [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [{ ...output, status }] }),
        [`POST ${tasks}/t1/approve`]: () => {
          status = "approved";
          return ok({ ...output, status });
        },
      });
      await page();
      await open("Open the Web designer: 1 to review");
      fireEvent.click(await screen.findByRole("button", { name: "Review the Web designer's work" }));
      const dialog = await screen.findByRole("dialog", { name: "The Web designer's work" });
      fireEvent.click(await within(dialog).findByRole("button", { name: "Approve: A landing page for the gift sets" }));
      expect(await within(dialog).findByText("Approved")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: /Approve/ })).not.toBeInTheDocument();
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
      // The room's count follows.
      await waitFor(() => expect(screen.getByRole("button", { name: "Open the Web designer", hidden: true })).toBeInTheDocument());
    });

    it("says why when a draft could not be approved", async () => {
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [output] }), [`POST ${tasks}/t1/approve`]: () => apiError(409, "task_not_in_review") });
      const dialog = await work();
      fireEvent.click(await within(dialog).findByRole("button", { name: /^Approve/ }));
      expect(await within(dialog).findByText(/no longer waiting for review/)).toBeInTheDocument();
    });

    it("asks for changes with a note, which is needed; the task then shows the note", async () => {
      let sent: object | null = null;
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [sent ? { ...output, status: "changes_requested", changeNote: "Shorter" } : output] }),
        [`POST ${tasks}/t1/changes`]: async (request) => {
          sent = (await request.json()) as object;
          return ok({ ...output, status: "changes_requested", changeNote: "Shorter" });
        },
      });
      const dialog = await work();
      fireEvent.click(await within(dialog).findByRole("button", { name: /^Ask for changes/ }));
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      await waitFor(() => expect(within(dialog).getByLabelText("What should change?")).toHaveAttribute("aria-invalid", "true"));
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
      fireEvent.change(within(dialog).getByLabelText("What should change?"), { target: { value: " Shorter " } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      expect(await within(dialog).findByText("Changes requested")).toBeInTheDocument();
      expect(sent).toEqual({ note: "Shorter" });
      expect(within(dialog).getByText("Shorter")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
    });

    it("shows every picture of the Designer's set, with the posts each is for and what they were made from", async () => {
      const pictures = [
        { fileId: "f1", format: "portrait", forPosts: [1, 4] },
        { fileId: "f2", format: "tall", forPosts: [2] },
        { fileId: "f3", format: "wide", forPosts: [] },
      ];
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/designer/outputs`]: () => ok({ outputs: [{ ...output, role: "designer", what: "A banner", draft: { ...draft, fileId: "f1", pictures, text: "A blue banner" } }] }) });
      const dialog = await work("Designer");
      const set = await within(dialog).findByRole("list", { name: "Pictures (3)" });
      // A picture opens large, in the page.
      fireEvent.click(within(set).getByRole("button", { name: "Open Picture 2: A banner" }));
      const viewer = await screen.findByRole("dialog", { name: "Picture 2: A banner" });
      expect(within(viewer).getByRole("img", { name: "Picture 2: A banner" })).toHaveAttribute("src", expect.stringContaining("/v1/workspaces/w1/files/f2/content"));
      fireEvent.click(within(viewer).getByRole("button", { name: "Close" }));
      expect(within(set).getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent)).toEqual(["For posts 1, 4 · Portrait", "For post 2 · Tall", "Wide"]);
      expect(within(dialog).getByText("Made from these descriptions")).toBeInTheDocument();
    });

    it("one picture of a set is sent back alone with its note; the whole set with the other button", async () => {
      const pictures = [
        { fileId: "f1", format: "portrait", forPosts: [1] },
        { fileId: "f2", format: "tall", forPosts: [2] },
      ];
      const sent: object[] = [];
      mockApi({
        [`GET ${base}`]: () => team(),
        [`GET ${base}/roles/designer/outputs`]: () => ok({ outputs: [{ ...output, role: "designer", what: "A banner", status: "in_review", draft: { ...draft, fileId: "f1", pictures, text: "A blue banner" } }] }),
        [`POST ${base}/tasks/${output.taskId}/changes`]: async (request) => {
          sent.push((await request.json()) as object);
          return ok({ ...output, role: "designer", status: "changes_requested", changeNote: "At night", changePicture: 2, draft: { ...draft, pictures } });
        },
      });
      const dialog = await work("Designer");
      fireEvent.click(await within(dialog).findByRole("button", { name: "Redo picture 2 with a note" }));
      fireEvent.change(within(dialog).getByLabelText("What should change in picture 2?"), { target: { value: "At night" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      await waitFor(() => expect(sent).toEqual([{ note: "At night", picture: 2 }]));
      expect(within(dialog).getByRole("button", { name: /^Ask for changes: A banner/ })).toHaveTextContent("Redo all with a note");
    });

    it("asks only for what waits for review; with none it says so, and the history is one step away", async () => {
      const requests = mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [] }) });
      const dialog = await work();
      expect(await within(dialog).findByText("Nothing to review right now.")).toBeInTheDocument();
      expect(new URL(requests.find((r) => r.url.includes("/outputs"))!.url).searchParams.get("status")).toBe("in_review");
      expect(within(dialog).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/web/work");
    });

    it("says when it did not load, and reads it again on request", async () => {
      let fail = true;
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/web/outputs`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })) });
      const dialog = await work();
      expect(await within(dialog).findByText("The work did not load.")).toBeInTheDocument();
      fail = false;
      fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
      expect(await within(dialog).findByText("Nothing to review right now.")).toBeInTheDocument();
    });
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => team() });
    await page();
    await open("افتح المصمم");
    expect(await screen.findByRole("button", { name: "شوف شغل المصمم" })).toBeInTheDocument();
  });

  /** team-roles.md, Auto-approve */
  describe("auto-approve", () => {
    it("the owner switches a role's drafts to approve by themselves; the Social manager says its posts go out unreviewed", async () => {
      let on = false;
      const requests = mockApi({
        [`GET ${base}`]: async () => ({ ...team(), body: { data: { roles: ((await team().body) as { data: { roles: Array<{ id: string }> } }).data.roles.map((role) => (role.id === "social" ? { ...role, autoApprove: on } : role)) } } }),
        [`PUT ${base}/roles/social/auto-approve`]: async (request) => {
          on = ((await request.clone().json()) as { on: boolean }).on;
          return ok({ id: "social", team: "marketing", abilities: CAN.social, autoApprove: on, tasks: NONE });
        },
      });
      await page();
      await open("Open the Social manager");
      const toggle = await screen.findByRole("switch", { name: "Approve drafts by itself" });
      expect(screen.getByText(/posts go on your calendar and out at their time, with no one looking first/)).toBeInTheDocument();
      fireEvent.click(toggle);
      await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
      expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ on: true });
    });

    it("a member reads it, and is told who switches it; the Product designer has none", async () => {
      mockApi({ [`GET ${base}`]: () => team() });
      await page(false);
      await open("Open the Web designer");
      expect(await screen.findByRole("switch", { name: "Approve drafts by itself" })).toBeDisabled();
      expect(screen.getByText(/The account's owner or an admin switches this./)).toBeInTheDocument();
    });
  });
});

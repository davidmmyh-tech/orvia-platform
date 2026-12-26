import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { PreparePage } from "./brief.page";

// The business details are their own section with their own read and test (business-details.section.test.tsx).
vi.mock("./business-details.section", () => ({ BusinessDetailsSection: () => <section aria-label="Business details" /> }));

const BRIEF = "/v1/workspaces/w1/brief";
const none = { business: false, products: false, audience: false, voice: false, goals: false, channels: false, rules: false };
const empty = {
  business: null,
  products: [],
  audience: null,
  voice: null,
  goals: null,
  channels: null,
  rules: null,
  brandName: "Test Business 1",
  done: none,
  ready: false,
  canEdit: true,
  draft: "open",
  updatedAt: null,
};
const business = { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const tote = { id: "p1", name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", priceRange: null, link: null, isKey: true };
const prepared = {
  ...empty,
  business,
  products: [tote],
  audience: { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" },
  voice: { tones: ["warm", "premium"], wordsToUse: ["handmade"], wordsToAvoid: [], emoji: "few", sample: null },
  done: { ...none, business: true, products: true, audience: true, voice: true },
  ready: true,
};

const card = (name: string) => screen.getByRole("region", { name });
/** An empty brief opens on the one box: this chooses the sections instead. */
const byHand = async () => fireEvent.click(await screen.findByRole("button", { name: "Fill it in yourself" }));
/** Picks from a list the way a keyboard does (Radix selects do not open on a jsdom click). */
async function choose(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
}

describe("PreparePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows each section's mark, opens one section at a time and saves it", async () => {
    let saved: object = empty;
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(saved),
      [`PUT ${BRIEF}/business`]: async (request) => {
        saved = { ...empty, business: await request.json(), done: { ...none, business: true } };
        return ok(saved);
      },
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    await byHand();
    expect(await screen.findByRole("heading", { name: "Prepare your workspace" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("0 of 4 required sections done");
    expect(screen.getByText("A few things first")).toBeInTheDocument();
    expect(within(card("The business")).getByText("To do")).toBeInTheDocument();
    expect(within(card("The business")).getByText("Required")).toBeInTheDocument();
    expect(within(card("Rules")).getByText("Optional")).toBeInTheDocument();
    expect(within(card("The business")).getByText("Not filled in yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit The business" }));
    // One part open at a time: the others wait.
    expect(screen.getByRole("button", { name: "Edit Audience" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add a product" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Update description" })).toBeDisabled();

    // Nothing is sent while a required field is missing.
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByLabelText("What you sell, in one line")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(screen.getByText("Choose at least one.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);

    // The brand's name starts as the workspace's, and can be changed.
    expect(screen.getByLabelText("Brand name")).toHaveValue("Test Business 1");
    fireEvent.change(screen.getByLabelText("Brand name"), { target: { value: "Test Brand 1" } });
    fireEvent.change(screen.getByLabelText("What you sell, in one line"), {
      target: { value: " Handmade leather bags " },
    });
    await choose("Category", "Handmade");
    fireEvent.click(screen.getByRole("checkbox", { name: "Social pages only" }));
    fireEvent.change(screen.getByLabelText("Where your customers are"), { target: { value: "Cairo" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("1 of 4"));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ name: "Test Brand 1", ...business, sendTo: null });
    expect(within(card("The business")).getByText("Test Business 1")).toBeInTheDocument();
    // Back to its locked summary, and the others can open.
    expect(within(card("The business")).getByText("Handmade leather bags")).toBeInTheDocument();
    expect(within(card("The business")).getByText("Done")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Audience" })).toBeEnabled();
  });

  it("cancel leaves a section as it was; a refused save shows in the form", async () => {
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(prepared),
      [`PUT ${BRIEF}/business`]: () => apiError(403, "plan_required"),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit The business" }));
    fireEvent.change(screen.getByLabelText("Where your customers are"), { target: { value: "Giza" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(within(card("The business")).getByText("Cairo")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Edit The business" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await within(card("The business")).findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("Arabic content asks for its dialect; English content does not", async () => {
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(empty),
      [`PUT ${BRIEF}/audience`]: async (request) => ok({ ...empty, audience: await request.json() }),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    await byHand();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Audience" }));
    fireEvent.change(screen.getByLabelText("Who buys"), { target: { value: "Gift buyers" } });
    fireEvent.change(screen.getByLabelText("Why they buy, or the problem it solves"), {
      target: { value: "A gift that lasts" },
    });
    expect(screen.queryByRole("combobox", { name: "Arabic dialect" })).not.toBeInTheDocument();
    await choose("Language of your content", "Arabic");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Arabic dialect" })).toHaveAttribute("aria-invalid", "true"),
    );
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
    await choose("Arabic dialect", "Egyptian");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      who: "Gift buyers",
      why: "A gift that lasts",
      language: "ar",
      dialect: "egyptian",
    });
  });

  it("the voice takes words one at a time and 2 or 3 tones", async () => {
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(empty),
      [`PUT ${BRIEF}/voice`]: async (request) => ok({ ...empty, voice: await request.json() }),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    await byHand();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Voice" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Warm" }));
    const words = screen.getByLabelText("Words to use");
    fireEvent.change(words, { target: { value: " handmade " } });
    // Enter adds the word and does not save the section.
    fireEvent.keyDown(words, { key: "Enter" });
    fireEvent.change(words, { target: { value: "made to order" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to Words to use" }));
    fireEvent.change(words, { target: { value: "extra" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to Words to use" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove extra" }));
    await choose("Emoji", "A few");
    expect(requests.some((r) => r.method === "PUT")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose 2 or 3 tones.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Premium" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      tones: ["warm", "premium"],
      wordsToUse: ["handmade", "made to order"],
      wordsToAvoid: [],
      emoji: "few",
      sample: null,
    });
  });

  it("channels are rows edited one at a time, sent together on save", async () => {
    const requests = mockApi({
      [`GET ${BRIEF}`]: () =>
        ok({ ...empty, channels: { items: [{ channel: "instagram", handle: "@testbusiness1" }] } }),
      [`PUT ${BRIEF}/channels`]: async (request) => ok({ ...empty, channels: await request.json() }),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    await byHand();
    fireEvent.click(await screen.findByRole("button", { name: "Edit Channels" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a channel" }));
    // While a channel is open the section cannot be saved, and a channel needs both facts.
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByLabelText("Link or handle")).toHaveAttribute("aria-invalid", "true");
    await choose("Channel", "Website");
    fireEvent.change(screen.getByLabelText("Link or handle"), { target: { value: "https://example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    fireEvent.click(screen.getByRole("button", { name: "Edit Instagram @testbusiness1" }));
    fireEvent.change(screen.getByLabelText("Link or handle"), { target: { value: "@testbusiness2" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(requests.some((r) => r.method === "PUT")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      items: [
        { channel: "instagram", handle: "@testbusiness2" },
        { channel: "website", handle: "https://example.test" },
      ],
    });
  });

  it("products are summary rows: added, changed and removed one at a time", async () => {
    let products: object[] = [];
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok({ ...empty, products }),
      [`POST ${BRIEF}/products`]: async (request) => {
        products = [{ ...tote, ...((await request.json()) as object) }];
        return ok(products[0], 201);
      },
      [`PUT ${BRIEF}/products/p1`]: async (request) => {
        products = [{ ...tote, ...((await request.json()) as object) }];
        return ok(products[0]);
      },
      [`DELETE ${BRIEF}/products/p1`]: () => {
        products = [];
        return { status: 204 };
      },
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    await byHand();
    expect(await screen.findByText("No products yet. Add at least one.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a product" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Classic tote" } });
    fireEvent.change(screen.getByLabelText("Short description"), { target: { value: "A large leather tote" } });
    fireEvent.change(screen.getByLabelText("What makes it different"), { target: { value: "Stitched by hand" } });
    fireEvent.change(screen.getByLabelText("Link (optional)"), { target: { value: "example.test" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "This is a key product" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter a full link, like https://example.com/product.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
    fireEvent.change(screen.getByLabelText("Link (optional)"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("button", { name: "Edit Classic tote" })).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      name: "Classic tote",
      description: "A large leather tote",
      difference: "Stitched by hand",
      priceRange: null,
      link: null,
      isKey: true,
    });
    expect(within(card("Products or services")).getByText("Key")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit Classic tote" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Weekend bag" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Weekend bag" }));
    expect(await screen.findByText("No products yet. Add at least one.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "DELETE")).toBe(true);
  });

  it("a member reads the brief and has nothing to change it with", async () => {
    mockApi({ [`GET ${BRIEF}`]: () => ok({ ...prepared, canEdit: false }) });
    renderWithApp(<PreparePage workspaceId="w1" />);
    expect(await screen.findByText("Your workspace is ready")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("4 of 4");
    expect(screen.getByText(/The account's owner and admins can change it/)).toBeInTheDocument();
    expect(within(card("Audience")).getByText("Egyptian")).toBeInTheDocument();
    expect(within(card("Voice")).getByText("Warm, Premium")).toBeInTheDocument();
    expect(within(card("Products or services")).getByText("Classic tote")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a product" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Your business, in your own words")).not.toBeInTheDocument();
  });

  it("an empty brief starts with one box: your team fills what came back whole, and the rest waits as a draft", async () => {
    const answer = {
      business: null,
      products: [{ name: "Classic tote", description: "A large leather tote" }],
      audience: null,
      voice: { tones: ["warm"] },
      goals: null,
      rules: null,
      filled: ["business"],
      credits: 2,
    };
    let saved: object = empty;
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(saved),
      [`POST ${BRIEF}/draft`]: () => {
        saved = { ...empty, business, done: { ...none, business: true } };
        return ok(answer);
      },
      "GET /v1/me": () => ok({}),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    // Only the box: no section yet, and no dialog to open.
    const box = await screen.findByLabelText("Your business, in your own words");
    expect(screen.queryByRole("region", { name: "The business" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: "We sell bags" } });
    fireEvent.click(screen.getByRole("button", { name: "Fill my brief" }));
    expect(await screen.findByText("Write a little more: at least 20 characters.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "We make leather bags by hand in Cairo and sell them on Instagram." } });
    fireEvent.click(screen.getByRole("button", { name: "Fill my brief" }));

    expect(await screen.findByText("Your team filled what it could")).toBeInTheDocument();
    expect(screen.getByText(/Credits used: 2/)).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      text: "We make leather bags by hand in Cairo and sell them on Instagram.",
      replace: false,
    });
    // What came back whole is in the brief, read and editable like anything saved.
    expect(within(card("The business")).getByText("Handmade leather bags")).toBeInTheDocument();
    expect(within(card("The business")).queryByText("Draft to check")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit The business" })).toBeInTheDocument();
    // The rest waits as a draft the person completes.
    expect(within(card("Voice")).getByText("Draft to check")).toBeInTheDocument();
    expect(within(card("Audience")).queryByText("Draft to check")).not.toBeInTheDocument();
    fireEvent.click(within(card("Voice")).getByRole("button", { name: "Check the draft" }));
    expect(screen.getByRole("checkbox", { name: "Warm" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // A drafted product opens filled in; dismissing one drops it. Discarding drops the rest.
    fireEvent.click(screen.getByRole("button", { name: "Check and add Classic tote" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Classic tote");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss Classic tote" }));
    expect(screen.queryByRole("button", { name: "Check and add Classic tote" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard the draft" }));
    expect(screen.queryByText("Draft to check")).not.toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT" || r.url.endsWith("/products"))).toHaveLength(0);
  });

  it("says so when everything came back whole, and keeps the box on the page to fill again after a yes", async () => {
    let saved: object = empty;
    const requests = mockApi({
      [`GET ${BRIEF}`]: () => ok(saved),
      [`POST ${BRIEF}/draft`]: () => {
        saved = prepared;
        return ok({ business: null, products: [], audience: null, voice: null, goals: null, rules: null, filled: ["business", "audience", "voice", "products"], credits: 3 });
      },
      "GET /v1/me": () => ok({}),
    });
    renderWithApp(<PreparePage workspaceId="w1" />);
    fireEvent.change(await screen.findByLabelText("Your business, in your own words"), { target: { value: "We make leather bags by hand in Cairo." } });
    fireEvent.click(screen.getByRole("button", { name: "Fill my brief" }));
    expect(await screen.findByText("Your team filled your brief")).toBeInTheDocument();
    expect(within(card("Audience")).getByText("Egyptian")).toBeInTheDocument();
    expect(screen.queryByText("Draft to check")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByText("Your team filled your brief")).not.toBeInTheDocument();
    // The box stays on the page with what was typed: changed, it fills again, after a yes.
    // One quiet row once the brief is filled; it opens the same box.
    expect(screen.queryByLabelText("Your business, in your own words")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update description" }));
    const box = screen.getByLabelText("Your business, in your own words");
    expect(box).toHaveValue("We make leather bags by hand in Cairo.");
    fireEvent.change(box, { target: { value: "We make leather bags and belts by hand in Cairo." } });
    fireEvent.click(screen.getByRole("button", { name: "Fill again" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/replaces what is there now/)).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Fill again" }));
    await waitFor(() => expect(requests.filter((r) => r.method === "POST")).toHaveLength(2));
    expect(await requests.filter((r) => r.method === "POST")[1]!.json()).toEqual({ text: "We make leather bags and belts by hand in Cairo.", replace: true });
  });

  it("an empty brief can be filled in by hand instead", async () => {
    mockApi({ [`GET ${BRIEF}`]: () => ok(empty) });
    renderWithApp(<PreparePage workspaceId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Fill it in yourself" }));
    expect(within(card("The business")).getByText("Not filled in yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update description" })).toBeInTheDocument();
  });

  it("says when a draft gave nothing, and when drafting is not available", async () => {
    let state: object = empty;
    mockApi({
      [`GET ${BRIEF}`]: () => ok(state),
      [`POST ${BRIEF}/draft`]: () => apiError(422, "brief_draft_failed"),
      "GET /v1/me": () => ok({}),
    });
    const first = renderWithApp(<PreparePage workspaceId="w1" />);
    const box = await screen.findByLabelText("Your business, in your own words");
    fireEvent.change(box, { target: { value: "We make leather bags by hand in Cairo." } });
    fireEvent.click(screen.getByRole("button", { name: "Fill my brief" }));
    expect(await screen.findByText(/Your team couldn't draft from that/)).toBeInTheDocument();
    // What they wrote stays, to try again.
    expect(box).toHaveValue("We make leather bags by hand in Cairo.");
    first.unmount();

    // With drafting away, the sections are there to fill in by hand.
    state = { ...empty, draft: "unavailable" };
    renderWithApp(<PreparePage workspaceId="w1" />);
    expect(await screen.findByText(/Drafting is not available right now/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Your business, in your own words")).not.toBeInTheDocument();
    expect(within(card("The business")).getByText("Not filled in yet.")).toBeInTheDocument();
  });

  it("says when the brief could not be opened, and tries again", async () => {
    let fail = true;
    mockApi({ [`GET ${BRIEF}`]: () => (fail ? apiError(403, "forbidden") : ok(empty)) });
    renderWithApp(<PreparePage workspaceId="w1" />);
    expect(await screen.findByText("We couldn't open this workspace's brief. Try again.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Prepare your workspace" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BRIEF}`]: () => ok(prepared) });
    renderWithApp(<PreparePage workspaceId="w1" />);
    expect(await screen.findByRole("heading", { name: "جهّز مساحة العمل بتاعتك" })).toBeInTheDocument();
    expect(screen.getByText("مساحة العمل بتاعتك جاهزة")).toBeInTheDocument();
    expect(within(card("النشاط")).getByText("الأعمال اليدوية")).toBeInTheDocument();
    expect(within(card("الجمهور")).getByText("المصرية")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "عدّل النشاط" }));
    expect(screen.getByLabelText("بتبيع إيه، في سطر واحد")).toHaveValue("Handmade leather bags");
    expect(screen.getByRole("button", { name: "احفظ" })).toBeInTheDocument();
  });
});

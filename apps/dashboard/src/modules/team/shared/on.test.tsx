import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { chosenItems, EMPTY_STORYBOARD, hasEndCard, pictureOnToSend, type PictureOn, type PutOnOptions, secondsOf, type Storyboard, storyboardOf, type VideoOn, type VideoOptions, videoOnOf, videoOnToSend, withItem } from "./brief";
import { BriefView, StoryboardView } from "./brief-view";
import { PictureOnEditor, VideoOnEditor } from "./on-editor";
import { LeftOffNote } from "./on-view";
import { toAskVideo } from "../features/video/video-ask.schema";

const P1 = "7b0b6c0e-3a55-4c7e-9f3e-1d2f3a4b5c6d";
const P2 = "7b0b6c0e-3a55-4c7e-9f3e-1d2f3a4b5c6e";
const D1 = "8c1c7d1f-4b66-4d8f-8a4f-2e3a4b5c6d7e";
const OPTIONS: PutOnOptions = {
  items: ["logo", "productName", "offer", "price", "text", "storeAddress", "whatsapp", "phone", "address"],
  places: ["headline", "band", "corner"],
  designs: ["slant", "wave", "arch", "circle", "frame", "cut", "stage", "podium", "type"],
  logo: true,
  storeAddress: "aroma.example.test",
  whatsapp: "+201000000001",
  phone: "+201000000002",
  address: { en: "Maadi, Cairo", ar: "المعادي، القاهرة" },
  products: [
    { id: P1, name: { en: "Winter gift set", ar: "طقم هدايا الشتا" }, price: { now: { en: "EGP 960.00", ar: "٩٦٠٫٠٠ ج.م." }, was: { en: "EGP 1,200.00", ar: "١٬٢٠٠٫٠٠ ج.م." }, from: false } },
    { id: P2, name: { en: "Candle", ar: "" }, price: null },
  ],
  discounts: [{ id: D1, offer: { en: "20% off with code WINTER", ar: "خصم ٢٠٪ بكود WINTER" }, state: "active" }],
  textMax: 60,
  endSeconds: 3,
  languageDefault: "ar",
};
const URL = "GET /v1/workspaces/w1/team/put-on/options";
const show = (ui: React.ReactElement) => renderWithRouter(ui, "/w/w1/team");
const NO_END = { on: false, items: [], text: "", productId: null, discountId: null, language: null };

let picture: PictureOn | null;
function HeldPicture({ start = null }: { start?: PictureOn | null }) {
  const [held, setHeld] = useState<PictureOn | null>(start);
  return <PictureOnEditor workspaceId="w1" value={held} onChange={(next) => { picture = next; setHeld(next); }} />;
}
let video: VideoOn;
function HeldVideo({ start, loop = false }: { start: Pick<Storyboard, "loop" | "on">; loop?: boolean }) {
  const [held, setHeld] = useState<VideoOn>(videoOnOf(start));
  return <VideoOnEditor workspaceId="w1" value={videoOnOf({ loop, on: held })} loop={loop} onChange={(next) => { video = next; setHeld(next); }} />;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("what goes on a piece: the rules", () => {
  it("a video carries its logo and no end card unless it says otherwise; a loop has neither", () => {
    expect(videoOnOf({ loop: false })).toEqual({ logo: true, end: NO_END });
    expect(videoOnOf({ loop: true })).toEqual({ logo: false, end: NO_END });
    expect(videoOnOf({ loop: true, on: { logo: true, end: { on: true, items: ["logo"] } } })).toEqual({ logo: true, end: NO_END });
    expect(videoOnOf({ loop: false, on: { logo: false, end: { on: true, items: ["logo"] } } })).toEqual({ logo: false, end: { ...NO_END, on: true, items: ["logo"] } });
    expect(EMPTY_STORYBOARD.on).toEqual({ logo: true });
    expect(storyboardOf({ scenes: [], on: { end: { on: true, items: ["storeAddress"] } } }).on).toEqual({ logo: true, end: { ...NO_END, on: true, items: ["storeAddress"] } });
  });

  it("an item counts only when what it reads is named, as the API reads it", () => {
    expect(chosenItems({ items: ["productName", "price", "offer", "text", "whatsapp"], text: " " })).toEqual(["whatsapp"]);
    expect(chosenItems({ items: ["price", "offer", "text"], productId: P1, discountId: D1, text: "Hi" })).toEqual(["offer", "price", "text"]);
    expect(chosenItems(null)).toEqual([]);
  });

  it("switches an item on and off in the order it is drawn", () => {
    const on = withItem({ items: ["whatsapp"] }, "logo", true);
    expect(on.items).toEqual(["logo", "whatsapp"]);
    expect(withItem(on, "whatsapp", false).items).toEqual(["logo"]);
  });

  it("sends a picture's choice only when something whole is chosen, and a video's end card only when it is on", () => {
    expect(pictureOnToSend({ items: ["price"], place: "band" })).toBeNull();
    expect(pictureOnToSend({ items: ["text", "price"], text: " Order today ", place: "corner" })).toEqual({ items: ["text"], text: "Order today", place: "corner" });
    expect(videoOnToSend({ loop: false })).toEqual({ logo: true });
    expect(videoOnToSend({ loop: false, on: { logo: false, end: { on: false, items: ["logo"] } } })).toEqual({ logo: false });
    expect(videoOnToSend({ loop: false, on: { end: { on: true, items: ["logo", "text"], text: "" } } })).toEqual({ logo: true, end: { ...NO_END, on: true, items: ["logo"] } });
    expect(toAskVideo({ ...EMPTY_STORYBOARD, scenes: [{ kind: "picture", fileId: "f1", picture: null, line: "" }], on: { logo: true, end: { on: true, items: ["storeAddress"] } } }).on).toEqual({ logo: true, end: { ...NO_END, on: true, items: ["storeAddress"] } });
  });

  it("a video is longer by its end card when it has one", () => {
    const options = { secondsPerPicture: 5, product: { secondsPerScene: 5 } } as VideoOptions;
    const board = { scenes: [{ kind: "picture" as const, fileId: "f1" }, { kind: "picture" as const, fileId: "f2" }] } as Storyboard;
    expect(secondsOf(board, options)).toBe(10);
    expect(secondsOf(board, options, 3)).toBe(13);
    expect(hasEndCard({ loop: false, on: { end: { on: true, items: ["logo"] } } })).toBe(true);
    expect(hasEndCard({ loop: true, on: { end: { on: true, items: ["logo"] } } })).toBe(false);
    expect(hasEndCard({ loop: false, on: { end: { on: true, items: ["price"] } } })).toBe(false);
  });
});

describe("choosing what goes on a picture", () => {
  it("offers each item with what it would carry now, read from the store, and never the logo", async () => {
    mockApi({ [URL]: () => ok(OPTIONS) });
    await show(<HeldPicture />);
    expect(screen.getByRole("status")).toHaveTextContent("Reading what your business has…");
    const group = await screen.findByRole("group", { name: "On the picture" });
    expect(within(group).queryByRole("checkbox", { name: "Logo" })).not.toBeInTheDocument();
    expect(within(group).getAllByRole("checkbox").map((box) => box.getAttribute("aria-checked"))).toEqual(["false", "false", "false", "false", "false", "false", "false", "false"]);
    expect(within(group).getByRole("checkbox", { name: "Store address" })).toHaveAccessibleDescription("aroma.example.test");
    expect(within(group).getByRole("checkbox", { name: "WhatsApp number" })).toHaveAccessibleDescription("+201000000001");
    // The business's phone, and where it is in a line, in the language the piece is drawn in.
    expect(within(group).getByRole("checkbox", { name: "Phone number" })).toHaveAccessibleDescription("+201000000002");
    expect(within(group).getByRole("checkbox", { name: "Where you are" })).toHaveAccessibleDescription("المعادي، القاهرة");

    // A price starts on the store's newest product, and shows the price its page shows, in the language it is drawn in.
    fireEvent.click(within(group).getByRole("checkbox", { name: "Price" }));
    expect(picture).toMatchObject({ items: ["price"], productId: P1, place: "headline" });
    expect(within(group).getByRole("checkbox", { name: "Price" })).toHaveAccessibleDescription("٩٦٠٫٠٠ ج.م. (was ١٬٢٠٠٫٠٠ ج.م.)");
    fireEvent.click(within(group).getByRole("radio", { name: "English" }));
    expect(within(group).getByRole("checkbox", { name: "Price" })).toHaveAccessibleDescription("EGP 960.00 (was EGP 1,200.00)");
    fireEvent.click(within(group).getByRole("checkbox", { name: "Offer" }));
    expect(within(group).getByRole("checkbox", { name: "Offer" })).toHaveAccessibleDescription("20% off with code WINTER");
    fireEvent.click(within(group).getByRole("checkbox", { name: "A line of your own" }));
    fireEvent.change(within(group).getByRole("textbox", { name: "A line of your own" }), { target: { value: "Order today" } });
    fireEvent.click(within(group).getByRole("radio", { name: "A card in the bottom corner" }));
    expect(picture).toEqual({ items: ["offer", "price", "text"], text: "Order today", productId: P1, discountId: D1, language: "en", place: "corner" });
  });

  it("says what the business does not have, and does not offer it; one already chosen says it will be left off", async () => {
    mockApi({ [URL]: () => ok({ ...OPTIONS, logo: false, storeAddress: null, whatsapp: null, phone: null, address: null, products: [OPTIONS.products[1]], discounts: [] }) });
    await show(<HeldPicture start={{ items: ["price", "whatsapp"], productId: P2, place: "band" }} />);
    const group = await screen.findByRole("group", { name: "On the picture" });
    const address = within(group).getByRole("checkbox", { name: "Store address" });
    expect(address).toBeDisabled();
    expect(address).toHaveAccessibleDescription("Your store is not public yet, and your brief has no web link.");
    expect(within(group).getByRole("checkbox", { name: "Offer" })).toBeDisabled();
    expect(within(group).getByRole("checkbox", { name: "Offer" })).toHaveAccessibleDescription("Your store has no discounts yet.");
    // A business with no phone, and one whose address is private or not there, are not offered them.
    expect(within(group).getByRole("checkbox", { name: "Phone number" })).toBeDisabled();
    expect(within(group).getByRole("checkbox", { name: "Phone number" })).toHaveAccessibleDescription("Your business details have no phone number.");
    expect(within(group).getByRole("checkbox", { name: "Where you are" })).toBeDisabled();
    expect(within(group).getByRole("checkbox", { name: "Where you are" })).toHaveAccessibleDescription("Your business details have no address shown to shoppers.");
    // Chosen by the team before, and missing now: it can be taken off, and says what will happen.
    const number = within(group).getByRole("checkbox", { name: "WhatsApp number" });
    expect(number).toBeEnabled();
    expect(number).toHaveAccessibleDescription("Your store has no WhatsApp number for orders, and your business details have none. It will be left off.");
    expect(within(group).getByRole("checkbox", { name: "Price" })).toHaveAccessibleDescription("The product chosen has no price. It will be left off.");
  });

  it("says when what can be put on could not be read, and reads it again when asked", async () => {
    let fail = true;
    mockApi({ [URL]: () => (fail ? apiError(403, "forbidden") : ok(OPTIONS)) });
    await show(<HeldPicture />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't read what can be put on it. What is already chosen stays as it is.");
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Price" })).toBeInTheDocument();
  });

  it("reads in Egyptian Arabic", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [URL]: () => ok(OPTIONS) });
    await show(<HeldPicture />);
    const group = await screen.findByRole("group", { name: "على الصورة" });
    fireEvent.click(within(group).getByRole("checkbox", { name: "اسم المنتج" }));
    expect(within(group).getByRole("checkbox", { name: "اسم المنتج" })).toHaveAccessibleDescription("طقم هدايا الشتا");
    expect(within(group).getByRole("radio", { name: "بوست متصمم: الصورة ومعاها العنوان، على ستايل الحملة" })).toBeChecked();
  });
});

describe("choosing what goes on a video", () => {
  it("has its logo on, and an end card that starts with the logo and takes every item", async () => {
    mockApi({ [URL]: () => ok(OPTIONS) });
    await show(<HeldVideo start={{ loop: false }} />);
    expect(screen.getByRole("switch", { name: "Your logo" })).toBeChecked();
    const end = screen.getByRole("switch", { name: "An end card" });
    expect(end).not.toBeChecked();
    await waitFor(() => expect(end).toHaveAccessibleDescription("A closing frame in your brand's colours and fonts, shown for 3 seconds after the last scene. The sound runs on under it."));
    fireEvent.click(end);
    expect(video.end).toMatchObject({ on: true, items: ["logo"] });
    fireEvent.click(await screen.findByRole("checkbox", { name: "Store address" }));
    expect(video.end).toMatchObject({ on: true, items: ["logo", "storeAddress"] });
    fireEvent.click(screen.getByRole("switch", { name: "Your logo" }));
    expect(video.logo).toBe(false);
  });

  it("says a business with no logo that it will be left off, and a loop that it has no end card", async () => {
    mockApi({ [URL]: () => ok({ ...OPTIONS, logo: false }) });
    const first = await show(<HeldVideo start={{ loop: false }} />);
    expect(await screen.findByText("Your brand kit has no logo yet. It will be left off.")).toBeInTheDocument();
    first.unmount();
    await show(<HeldVideo start={{ loop: true, on: { end: { on: true, items: ["logo"] } } }} loop />);
    expect(screen.getByRole("switch", { name: "Your logo" })).not.toBeChecked();
    const end = screen.getByRole("switch", { name: "An end card" });
    expect(end).toBeDisabled();
    expect(end).not.toBeChecked();
    expect(end).toHaveAccessibleDescription("A video that loops has no end card.");
  });
});

describe("what was decided to go on, read only", () => {
  it("shows a picture's items with the values they would carry, and a video's logo and end card", async () => {
    mockApi({ [URL]: () => ok({ ...OPTIONS, languageDefault: "en" }) });
    const first = await show(<BriefView workspaceId="w1" brief={{ pictures: [{ shows: "The set on a table", products: [], format: null, on: { items: ["productName", "offer", "price", "text"], productId: P1, discountId: D1, text: "Order today", place: "band" } }] }} />);
    expect(screen.getByText("Put on it, in a band across the bottom:")).toBeInTheDocument();
    expect(await screen.findByText("Winter gift set")).toBeInTheDocument();
    expect(screen.getByText("20% off with code WINTER")).toBeInTheDocument();
    expect(screen.getByText("EGP 960.00")).toBeInTheDocument();
    expect(screen.getByText("Order today")).toBeInTheDocument();
    first.unmount();

    const scene = { kind: "picture" as const, fileId: null, picture: 1, line: "" };
    const second = await show(<StoryboardView workspaceId="w1" board={{ ...EMPTY_STORYBOARD, scenes: [scene], on: { logo: true, end: { on: true, items: ["logo", "storeAddress"] } } }} />);
    expect(screen.getByText("On the video:").parentElement).toHaveTextContent("On the video: Your logo · An end card with:");
    expect(await screen.findByText("aroma.example.test")).toBeInTheDocument();
    second.unmount();
    await show(<StoryboardView workspaceId="w1" board={{ ...EMPTY_STORYBOARD, loop: true, scenes: [scene], on: undefined }} />);
    expect(screen.getByText("On the video:").parentElement).toHaveTextContent("On the video: No logo · No end card");
  });

  it("a picture with nothing decided says nothing of it, and asks the API nothing", async () => {
    const requests = mockApi({});
    await show(<BriefView workspaceId="w1" brief={{ pictures: [{ shows: "The set on a table", products: [], format: null, on: null }] }} />);
    expect(screen.queryByText(/Put on it/)).not.toBeInTheDocument();
    expect(requests.filter((request) => request.url.includes("put-on"))).toHaveLength(0);
  });
});

describe("what was left off a draft", () => {
  it("says each item and why, with the picture when it is a set; nothing when nothing was", async () => {
    const first = await show(<LeftOffNote several leftOff={[{ picture: 2, item: "whatsapp", why: "no_number" }, { picture: 1, item: "offer", why: "discount_over" }]} />);
    const note = screen.getByRole("status");
    expect(note).toHaveTextContent("Left off this draft");
    expect(within(note).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Picture 2: WhatsApp number. Your store has no WhatsApp number for orders, and your business details have none.", "Picture 1: Offer. The discount chosen has ended."]);
    first.unmount();
    const second = await show(<LeftOffNote leftOff={[{ picture: null, item: "logo", why: "no_logo" }]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Logo. Your brand kit has no logo yet.");
    second.unmount();
    await show(<LeftOffNote leftOff={[]} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("reads in Egyptian Arabic", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await show(<LeftOffNote leftOff={[{ picture: null, item: "logo", why: "no_logo" }]} />);
    expect(screen.getByRole("status")).toHaveTextContent("ما اتحطش على النسخة دي");
    expect(screen.getByRole("listitem")).toHaveTextContent("اللوجو. لسه مفيش لوجو في علامتك.");
  });
});

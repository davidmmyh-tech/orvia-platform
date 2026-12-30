import sharp from "sharp";
import { LOGO_MARK, postSpace, UnreadableImage } from "./image-processing";
import { balanced, logoSideOf, POST_LAYOUT_DEFAULT, type PostLayout, withHeadline } from "./picture-headline";
import { marksPalette } from "./picture-marks";

/** docs/features/ai-media.md, The headline */
const plain = (shade: number, width: number, height: number) => sharp({ create: { width, height, channels: 3, background: { r: shade, g: shade, b: shade } } }).png().toBuffer();
const palette = marksPalette({ main: "#0B5D3B", accent: "#F2B705", background: null, text: null });
const base = { palette, fonts: { heading: "Cairo", body: "Cairo" }, language: "en" as const, layout: POST_LAYOUT_DEFAULT, logo: false };
const top: PostLayout = { headline: "top", align: "centre", size: 0.09, bold: true, caps: false };

/** The box of what differs between two pictures. */
async function changed(before: Buffer, after: Buffer): Promise<{ left: number; top: number; right: number; bottom: number }> {
  const raw = (bytes: Buffer) => sharp(bytes).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const [a, b] = [await raw(before), await raw(after)];
  const box = { left: Infinity, top: Infinity, right: -1, bottom: -1 };
  for (let at = 0; at < a.data.length; at += 3) {
    if (Math.abs(a.data[at]! - b.data[at]!) < 60) continue;
    const [x, y] = [(at / 3) % a.info.width, Math.floor(at / 3 / a.info.width)];
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
}

describe("withHeadline", () => {
  it("keeps the margin and the edge its layout and its language say", async () => {
    const ground = await plain(250, 1000, 1000);
    const { edge } = postSpace(1000, 1000);
    const english = await changed(ground, (await withHeadline(ground, { ...base, values: { text: "Order today" } }))!);
    const arabic = await changed(ground, (await withHeadline(ground, { ...base, language: "ar", values: { text: "اطلب النهارده" } }))!);
    const centred = await changed(ground, (await withHeadline(ground, { ...base, layout: top, values: { text: "Order today" } }))!);
    expect(Math.abs(english.left - edge)).toBeLessThan(12);
    expect(Math.abs(1000 - edge - arabic.right)).toBeLessThan(12);
    expect(Math.abs((centred.left + centred.right) / 2 - 500)).toBeLessThan(12);
    expect(english.top).toBeGreaterThan(600);
    expect(centred.bottom).toBeLessThan(400);
    for (const box of [english, arabic, centred]) expect([box.left >= edge - 2, box.right <= 1000 - edge + 2, box.bottom <= 1000 - edge + 2]).toEqual([true, true, true]);
  });

  it("leaves the logo's place clear, and on a tall picture what the app's own buttons cover", async () => {
    const ground = await plain(20, 720, 1280);
    const space = postSpace(720, 1280);
    const box = await changed(ground, (await withHeadline(ground, { ...base, layout: top, logo: true, values: { text: "Order today", storeAddress: "a.example" } }))!);
    expect(box.top).toBeGreaterThanOrEqual(space.top + Math.round(1280 * LOGO_MARK.height));
    expect(box.bottom).toBeLessThanOrEqual(1280 - space.bottom);
    expect(space.top).toBeGreaterThan(space.edge);
  });

  it("never writes over the subject: takes the calm end, and is not drawn when neither is", async () => {
    const thing = (height: number) => sharp({ create: { width: 700, height, channels: 3, background: { r: 200, g: 30, b: 30 } } }).png().toBuffer();
    const put = async (at: number, height: number) => sharp(await plain(250, 1000, 1000)).composite([{ input: await thing(height), left: 150, top: at }]).png().toBuffer();
    // The layout's own end, the top, has the subject's edge in it: the words go to the bottom.
    const high = await put(100, 550);
    expect((await changed(high, (await withHeadline(high, { ...base, layout: top, values: { text: "Order today" } }))!)).top).toBeGreaterThan(650);
    const full = await put(100, 820);
    expect(await withHeadline(full, { ...base, layout: top, values: { text: "Order today" } })).toBeNull();
  });

  it("keeps the picture's size, and refuses what is no picture", async () => {
    const made = await withHeadline(await plain(120, 1024, 576), { ...base, values: { text: "A longer line that has to break over lines" } });
    expect(await sharp(made!).metadata()).toMatchObject({ format: "png", width: 1024, height: 576 });
    await expect(withHeadline(Buffer.from("no"), { ...base, values: { text: "x" } })).rejects.toBeInstanceOf(UnreadableImage);
  });
});

it("a line breaks as evenly as its words allow", () => {
  expect(balanced("New season out now", 2)).toEqual(["New season", "out now"]);
  expect(balanced("One", 2)).toBeNull();
});

it("the logo keeps the headline's edge", () => {
  expect([logoSideOf(top, "ar"), logoSideOf(POST_LAYOUT_DEFAULT, "en"), logoSideOf(POST_LAYOUT_DEFAULT, "ar")]).toEqual(["centre", "left", "right"]);
});

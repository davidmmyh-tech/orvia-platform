import sharp from "sharp";
import { prepareAiImage, UnreadableAiImage, withoutRepeats } from "./ai-images";

const picture = (width: number, height: number, alpha = false) =>
  sharp({ create: { width, height, channels: alpha ? 4 : 3, background: alpha ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: 200, g: 60, b: 20 } } });

describe("the copy of a picture sent to a text model", () => {
  it("is a JPEG brought down to the standard size, held for by its pixels", async () => {
    const source = await picture(3_136, 1_568).png().toBuffer();
    const prepared = await prepareAiImage(source);
    expect(prepared.image.mimeType).toBe("image/jpeg");
    expect(await sharp(prepared.image.data).metadata()).toMatchObject({ format: "jpeg", width: 1_024, height: 512 });
    expect(prepared.tokens).toBe(Math.ceil((1_024 * 512) / 750));
  });

  it("is larger, and held for more, when the action asks for high detail", async () => {
    const source = await picture(3_136, 1_568).png().toBuffer();
    const high = await prepareAiImage(source, "high");
    expect(await sharp(high.image.data).metadata()).toMatchObject({ width: 1_568, height: 784 });
    expect(high.tokens).toBeGreaterThan((await prepareAiImage(source)).tokens * 2);
  });

  it("the same picture given twice is kept once, in order", async () => {
    const [a, b] = [await picture(10, 10).png().toBuffer(), await picture(12, 12).png().toBuffer()];
    expect(withoutRepeats([a, b, Buffer.from(a), b])).toEqual([a, b]);
  });

  it("keeps a small picture at its size", async () => {
    const prepared = await prepareAiImage(await picture(300, 200).webp().toBuffer());
    expect(await sharp(prepared.image.data).metadata()).toMatchObject({ width: 300, height: 200 });
    expect(prepared.tokens).toBe(80);
  });

  it("carries no metadata, and puts a see-through picture on white", async () => {
    const withExif = await picture(40, 40).withExif({ IFD0: { Copyright: "Test Business 1" } }).jpeg().toBuffer();
    expect((await sharp((await prepareAiImage(withExif)).image.data).metadata()).exif).toBeUndefined();

    const flat = await prepareAiImage(await picture(8, 8, true).png().toBuffer());
    const { data, info } = await sharp(flat.image.data).raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(3);
    expect(data[0]).toBeGreaterThan(250);
  });

  it("refuses bytes that are not a picture", async () => {
    await expect(prepareAiImage(Buffer.from("not a picture"))).rejects.toBeInstanceOf(UnreadableAiImage);
  });
});

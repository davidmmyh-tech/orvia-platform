import sharp from "sharp";
import { sniffImageType } from "./file-rules";
import { LOGO_MARK, processImage, UnreadableImage, withLogo } from "./image-processing";

const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } });

describe("withLogo", () => {
  const plain = (r: number, g: number, b: number, width = 400, height = 500) => sharp({ create: { width, height, channels: 3, background: { r, g, b } } }).png().toBuffer();
  const at = async (bytes: Buffer, left: number, top: number) => [...(await sharp(bytes).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];

  it("puts the logo whole in the top left corner, the same place and size on every picture, and leaves the rest alone", async () => {
    const logo = { main: await plain(200, 0, 0, 300, 100), dark: null };
    for (const [width, height] of [[400, 500], [1000, 1000]] as const) {
      const made = await withLogo(await plain(255, 255, 255, width, height), logo);
      expect(sniffImageType(made)).toBe("image/png");
      expect(await sharp(made).metadata()).toMatchObject({ width, height });
      const margin = Math.round(Math.min(width, height) * LOGO_MARK.margin);
      // 3:1, as wide as its box: the logo keeps its shape.
      const wide = Math.round(width * LOGO_MARK.width);
      expect(await at(made, margin + 1, margin + 1)).toEqual([200, 0, 0]);
      expect(await at(made, margin + wide - 2, margin + Math.round(wide / 3) - 2)).toEqual([200, 0, 0]);
      expect(await at(made, margin - 2, margin - 2)).toEqual([255, 255, 255]);
      expect(await at(made, margin + wide + 2, margin + 1)).toEqual([255, 255, 255]);
      expect(await at(made, width - 5, height - 5)).toEqual([255, 255, 255]);
    }
  });

  it("uses the logo for dark backgrounds where the corner is dark, when there is one", async () => {
    const logo = { main: await plain(200, 0, 0, 300, 100), dark: await plain(0, 200, 0, 300, 100) };
    const margin = Math.round(400 * LOGO_MARK.margin);
    expect(await at(await withLogo(await plain(10, 10, 30), logo), margin + 2, margin + 2)).toEqual([0, 200, 0]);
    expect(await at(await withLogo(await plain(240, 240, 220), logo), margin + 2, margin + 2)).toEqual([200, 0, 0]);
    expect(await at(await withLogo(await plain(10, 10, 30), { ...logo, dark: null }), margin + 2, margin + 2)).toEqual([200, 0, 0]);
  });

  it("refuses bytes that are no picture", async () => {
    await expect(withLogo(Buffer.from("no picture"), { main: await plain(0, 0, 0, 10, 10), dark: null })).rejects.toBeInstanceOf(UnreadableImage);
    await expect(withLogo(await plain(255, 255, 255), { main: Buffer.from("no logo"), dark: null })).rejects.toBeInstanceOf(UnreadableImage);
  });
});

describe("processImage", () => {
  it("removes the camera's metadata, the location included", async () => {
    const input = await picture(64, 48)
      .jpeg()
      .withExif({ IFD0: { Make: "TestCamera", Artist: "Someone Private" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "30/1 2/1 3/1" } })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    expect(input.includes("Someone Private")).toBe(true);

    const { original, thumbnail } = await processImage(input, "image/jpeg");
    for (const image of [original, thumbnail]) {
      const meta = await sharp(image.bytes).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(image.bytes.includes("Someone Private")).toBe(false);
      expect(image.bytes.includes("TestCamera")).toBe(false);
    }
  });

  it("keeps the type and the size, and reports what it stored", async () => {
    const { original } = await processImage(await picture(64, 48).png().toBuffer(), "image/png");
    expect(original).toMatchObject({ type: "image/png", width: 64, height: 48 });
    expect(sniffImageType(original.bytes)).toBe("image/png");
    expect(original.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("keeps a logo's transparency", async () => {
    const { original, thumbnail } = await processImage(await picture(32, 32).webp({ lossless: true }).toBuffer(), "image/webp");
    expect((await sharp(original.bytes).metadata()).hasAlpha).toBe(true);
    expect((await sharp(thumbnail.bytes).metadata()).hasAlpha).toBe(true);
  });

  it("makes a WebP thumbnail no longer than 480 on its longest side, and never enlarges", async () => {
    const large = await processImage(await picture(1200, 600).jpeg().toBuffer(), "image/jpeg");
    expect(large.thumbnail).toMatchObject({ type: "image/webp", width: 480, height: 240 });
    const small = await processImage(await picture(100, 50).png().toBuffer(), "image/png");
    expect(small.thumbnail).toMatchObject({ width: 100, height: 50 });
  });

  it("turns the picture the way its metadata said, since the metadata goes", async () => {
    // Orientation 6: stored on its side, shown turned a quarter.
    const input = await picture(80, 40).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const { original } = await processImage(input, "image/jpeg");
    expect(original).toMatchObject({ width: 40, height: 80 });
  });

  it("refuses bytes that only start like an image", async () => {
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("<script>alert(1)</script>")]);
    await expect(processImage(fake, "image/png")).rejects.toBeInstanceOf(UnreadableImage);
  });
});

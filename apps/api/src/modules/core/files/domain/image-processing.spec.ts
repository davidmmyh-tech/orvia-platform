import sharp from "sharp";
import { sniffImageType } from "./file-rules";
import { processImage, UnreadableImage } from "./image-processing";

const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } });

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

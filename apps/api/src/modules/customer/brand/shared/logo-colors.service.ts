import { HttpStatus, Injectable } from "@nestjs/common";
import sharp from "sharp";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { BrandKits, LOGO_SAMPLE_SIZE, logoPalette } from "@/modules/core/brand/brand.module";
import { Files, logoToRead } from "@/modules/core/files/files.module";

const missing = () => new AppException(ErrorCode.brand_logo_missing, HttpStatus.CONFLICT, "The workspace has no main logo");
const unreadable = () => new AppException(ErrorCode.brand_logo_unreadable, HttpStatus.CONFLICT, "No colour could be read from the main logo");

/**
 * "Take the colours from the logo" in one click (docs/features/brand-assets.md): the main logo is
 * read small, on this server, and its colours become the brand's main and accent. No model.
 */
@Injectable()
export class LogoColors {
  constructor(
    private readonly files: Files,
    private readonly kits: BrandKits,
  ) {}

  async take(workspaceId: string, userId: string): Promise<void> {
    const logo = logoToRead(await this.files.logos(workspaceId));
    if (!logo) throw missing();
    const opened = await this.files.open(workspaceId, logo.id);
    const chunks: Buffer[] = [];
    for await (const chunk of opened.stream) chunks.push(Buffer.from(chunk as Buffer));
    let pixels: Buffer;
    try {
      pixels = await sharp(Buffer.concat(chunks), { failOn: "error" })
        .resize(LOGO_SAMPLE_SIZE, LOGO_SAMPLE_SIZE, { fit: "inside" })
        .ensureAlpha()
        .raw()
        .toBuffer();
    } catch {
      throw unreadable();
    }
    const { main, accent } = logoPalette(pixels);
    if (!main) throw unreadable();
    await this.kits.setRoleColors(workspaceId, userId, accent ? { main, accent } : { main });
  }
}

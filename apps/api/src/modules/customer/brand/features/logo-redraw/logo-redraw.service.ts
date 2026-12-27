import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import sharp from "sharp";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { MediaRunner } from "@/modules/core/ai/ai.module";
import { BrandEvent } from "@/modules/core/brand/brand.module";
import { Files, LOGO_VARIANTS, logoToRead, type WorkspaceFileDto } from "@/modules/core/files/files.module";
import { RedrawAvailability } from "../../shared/redraw-availability";
import type { LogoRedrawDto } from "./logo-redraw.dto";
import { groundToAlpha, LOGO_GROUND, LOGO_MIN_SEEN, LOGO_PROMPTS, LOGO_REDRAW_ACTION, LOGO_REDRAW_ROLE, LOGO_SIDE } from "./logo-redraw-rules";

const missing = () => new AppException(ErrorCode.brand_logo_missing, HttpStatus.CONFLICT, "The workspace has no logo to draw from");
const unavailable = () => new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "No picture model that redraws a picture is set up");
const failed = () => new AppException(ErrorCode.brand_logo_redraw_failed, HttpStatus.UNPROCESSABLE_ENTITY, "No version of the logo could be made");

type Variant = (typeof LOGO_VARIANTS)[number];
type Missing = NonNullable<LogoRedrawDto["mainMissing"]>;
type Version = { file: WorkspaceFileDto | null; credits: number; missing: Missing | null; refusal: AppException | null };
const isNoMoney = (error: AppException) => error.errorCode === ErrorCode.credits_exhausted || error.errorCode === ErrorCode.plan_required;

/**
 * The Designer draws the brand's two logos from the one the person uploaded
 * (docs/features/brand-assets.md): the main one, sharp, and the one for dark backgrounds, each a
 * transparent PNG. The uploaded logo is sent to the picture model as the picture to change. The
 * three are different files in different places: the upload is only the source and is never
 * replaced, and each version that comes out fills its own place, taking the place of the version
 * drawn before. A logo's bytes and the prompts are never logged.
 */
@Injectable()
export class LogoRedraws {
  constructor(
    private readonly files: Files,
    private readonly media: MediaRunner,
    private readonly availability: RedrawAvailability,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LogoRedraws.name);
  }

  /**
   * Draws both versions, one after the other. Refused before anything is drawn with `brand_logo_missing`,
   * `ai_unavailable`, `ai_media_closed`, `plan_required` or `credits_exhausted`; `brand_logo_redraw_failed`
   * when neither version came out, which still uses the credits of what was drawn.
   */
  async draw(caller: Membership, userId: string, signal: AbortSignal): Promise<LogoRedrawDto> {
    const workspaceId = caller.workspaceId!;
    const logo = logoToRead(await this.files.logos(workspaceId));
    const source = logo ? await this.files.pictureBytes(workspaceId, logo.id) : null;
    if (!source) throw missing();
    if (!(await this.availability.now())) throw unavailable();
    const input = { bytes: source.bytes, mimeType: source.mimeType as "image/png" | "image/webp" };
    // A brand whose only logo sits in the main place (it was uploaded there): that file becomes the
    // uploaded one first, so the main version takes the place of nothing a person gave.
    if (logo!.logoSlot === "main") await this.files.moveLogo(workspaceId, "main", "uploaded");

    // One after the other, the main one first: each holds credits while it is drawn, and two holds
    // at once would refuse an account that can pay for both.
    const main = await this.version(caller, userId, "main", input, signal);
    const dark = await this.version(caller, userId, "dark", input, signal);
    const credits = main.credits + dark.credits;
    const base = { accountId: caller.accountId, workspaceId, userId, credits };
    if (!main.file && !dark.file) {
      // Refused before anything was drawn (no credits, pictures off): the person hears that reason.
      const refusal = main.refusal ?? dark.refusal;
      if (refusal && credits === 0) throw refusal;
      this.logger.warn({ event: BrandEvent.logoRedrawFailed, ...base }, "Logo redraw failed");
      throw failed();
    }
    this.logger.info({ event: BrandEvent.logoRedrawn, ...base, versions: LOGO_VARIANTS.filter((slot) => (slot === "main" ? main : dark).file !== null) }, "Logo redrawn");
    return { main: main.file, dark: dark.file, mainMissing: main.missing, darkMissing: dark.missing, credits };
  }

  /** One version: drawn on its plain ground as a working file, the ground taken out, stored as the logo in its place. Never throws. */
  private async version(caller: Membership, userId: string, slot: Variant, input: { bytes: Buffer; mimeType: "image/png" | "image/webp" }, signal: AbortSignal): Promise<Version> {
    const workspaceId = caller.workspaceId!;
    const none = (why: Missing, credits: number, refusal: AppException | null = null): Version => ({ file: null, credits, missing: why, refusal });
    let credits = 0;
    let cut: Buffer | null;
    try {
      const started = await this.media.start({
        kind: "image",
        accountId: caller.accountId,
        workspaceId,
        userId,
        action: LOGO_REDRAW_ACTION,
        use: "logo",
        role: LOGO_REDRAW_ROLE,
        working: true,
        prompt: LOGO_PROMPTS[slot],
        lettering: true,
        width: LOGO_SIDE,
        height: LOGO_SIDE,
        format: "png",
        inputs: [input],
      });
      const outcome = await started.run(signal);
      credits = outcome.credits;
      if (!outcome.file) return none("failed", credits);
      cut = await this.cutOut(await this.read(workspaceId, outcome.file.id), LOGO_GROUND[slot]);
      if (!cut) return none("failed", credits);
    } catch (error) {
      if (error instanceof AppException) return none(isNoMoney(error) && credits === 0 ? "no_credits" : "failed", credits, error);
      this.logger.warn({ event: BrandEvent.logoRedrawFailed, workspaceId, userId, slot, err: error }, "A version of the logo failed");
      return none("failed", credits);
    }
    try {
      // Stored like an upload: counted in storage, and the version drawn before goes.
      const file = await this.files.upload({ workspaceId, accountId: caller.accountId, userId, kind: "logo", slot, bytes: cut, originalName: slot === "dark" ? "logo-dark.png" : "logo.png" });
      return { file, credits, missing: null, refusal: null };
    } catch (error) {
      if (error instanceof AppException && (error.errorCode === ErrorCode.storage_full || error.errorCode === ErrorCode.plan_required)) return none("no_space", credits);
      this.logger.warn({ event: BrandEvent.logoRedrawFailed, workspaceId, userId, slot, err: error }, "A version of the logo was not stored");
      return none("failed", credits);
    }
  }

  private async read(workspaceId: string, fileId: string): Promise<Buffer> {
    const opened = await this.files.open(workspaceId, fileId);
    const chunks: Buffer[] = [];
    for await (const chunk of opened.stream) chunks.push(Buffer.from(chunk as Buffer));
    return Buffer.concat(chunks);
  }

  /** The drawing with its ground taken out and its empty margins trimmed, as a PNG. Null: nothing but ground was drawn. */
  private async cutOut(bytes: Buffer, ground: "white" | "black"): Promise<Buffer | null> {
    const { data, info } = await sharp(bytes, { failOn: "error" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (groundToAlpha(data, ground) < LOGO_MIN_SEEN) return null;
    const raw = { raw: { width: info.width, height: info.height, channels: 4 as const } };
    try {
      return await sharp(data, raw).trim().png().toBuffer();
    } catch {
      // Nothing to trim against: the whole square is kept.
      return sharp(data, raw).png().toBuffer();
    }
  }
}

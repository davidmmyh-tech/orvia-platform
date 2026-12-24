import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { Files, logoToRead } from "@/modules/core/files/files.module";
import { FontSuggestionAvailability } from "../../shared/font-suggestion-availability";
import { LogoColors } from "../../shared/logo-colors.service";
import { LogoFonts } from "./logo-fonts.service";
import type { LogoIdentityDto } from "./logo-identity.dto";

const missing = () => new AppException(ErrorCode.brand_logo_missing, HttpStatus.CONFLICT, "The workspace has no main logo");
type Fonts = Pick<LogoIdentityDto, "fonts" | "suggestion" | "credits">;

/**
 * "Set my identity from the logo" (docs/features/brand-assets.md): one reading of the main logo
 * gives the brand its colours (read from the pixels: no model, no credits, always) and its fonts
 * (the Designer's guess: credits, and only when AI can look at a picture). The two are apart on
 * purpose: whatever happens to the fonts, the colours are set. Fonts are saved only where the
 * brand had none; fonts a person chose are never replaced, the suggestion waits for them instead.
 */
@Injectable()
export class LogoIdentity {
  constructor(
    private readonly files: Files,
    private readonly kits: BrandKits,
    private readonly logoColors: LogoColors,
    private readonly logoFonts: LogoFonts,
    private readonly fontsAvailable: FontSuggestionAvailability,
  ) {}

  async fill(caller: Membership, userId: string, signal: AbortSignal): Promise<LogoIdentityDto> {
    const workspaceId = caller.workspaceId!;
    const logo = logoToRead(await this.files.logos(workspaceId));
    const picture = logo ? await this.files.pictureBytes(workspaceId, logo.id) : null;
    if (!picture) throw missing();
    const [colors, fonts] = await Promise.all([this.colors(workspaceId, userId), this.fonts(caller, userId, picture.bytes, signal)]);
    return { colors, ...fonts };
  }

  private async colors(workspaceId: string, userId: string): Promise<LogoIdentityDto["colors"]> {
    try {
      await this.logoColors.take(workspaceId, userId);
      return "set";
    } catch (error) {
      if (error instanceof AppException && error.errorCode === ErrorCode.brand_logo_unreadable) return "unreadable";
      if (error instanceof AppException && error.errorCode === ErrorCode.brand_colors_full) return "full";
      throw error;
    }
  }

  private async fonts(caller: Membership, userId: string, logo: Buffer, signal: AbortSignal): Promise<Fonts> {
    const none = (fonts: LogoIdentityDto["fonts"], credits = 0): Fonts => ({ fonts, suggestion: null, credits });
    if (!(await this.fontsAvailable.now())) return none("unavailable");
    let suggested: Awaited<ReturnType<LogoFonts["suggest"]>>;
    try {
      suggested = await this.logoFonts.suggest(caller, userId, logo, signal);
    } catch (error) {
      // Refused before anything was sent: the colours are still the person's.
      if (!(error instanceof AppException)) throw error;
      return none(error.errorCode === ErrorCode.plan_required || error.errorCode === ErrorCode.credits_exhausted ? "no_credits" : "unavailable");
    }
    const { fonts, credits } = suggested;
    if (!fonts) return none("not_found", credits);
    const current = (await this.kits.get(caller.workspaceId!)).fonts;
    if (current.heading !== null || current.body !== null) return { fonts: "suggested", suggestion: fonts, credits };
    await this.kits.saveFonts(caller.workspaceId!, userId, fonts);
    return { fonts: "saved", suggestion: fonts, credits };
  }
}

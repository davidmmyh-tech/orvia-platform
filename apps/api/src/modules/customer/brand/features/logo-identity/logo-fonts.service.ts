import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import { AiRunner } from "@/modules/core/ai/ai.module";
import { BrandEvent } from "@/modules/core/brand/brand.module";
import { type FontSuggestion, fontsFrom, LOGO_FONTS_ACTION, LOGO_FONTS_ASK, LOGO_FONTS_MAX_TOKENS, LOGO_FONTS_ROLE, LOGO_FONTS_SYSTEM } from "./logo-fonts-rules";

/**
 * The fonts that suit a logo (docs/features/brand-assets.md): the Designer looks at the picture
 * and names two fonts of the brand's list. It is a guess, since a logo's lettering is often drawn
 * by hand or in a font the list does not have. Saves nothing. The logo and the answer are never logged.
 */
@Injectable()
export class LogoFonts {
  constructor(
    private readonly runner: AiRunner,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(LogoFonts.name);
  }

  /**
   * `fonts` null: no font of the list came back, which still used the credits. Refused before
   * anything is sent with `ai_unavailable`, `plan_required` or `credits_exhausted`.
   */
  async suggest(caller: Membership, userId: string, logo: Buffer, signal: AbortSignal): Promise<{ fonts: FontSuggestion | null; credits: number }> {
    const started = await this.runner.start({
      accountId: caller.accountId,
      workspaceId: caller.workspaceId!,
      action: LOGO_FONTS_ACTION,
      role: LOGO_FONTS_ROLE,
      turns: [
        { role: "system", content: LOGO_FONTS_SYSTEM },
        { role: "user", content: LOGO_FONTS_ASK },
      ],
      maxOutputTokens: LOGO_FONTS_MAX_TOKENS,
      images: [logo],
    });
    const outcome = await started.run(signal, () => undefined);
    const fonts = outcome.status === "complete" ? fontsFrom(outcome.text) : null;
    const base = { accountId: caller.accountId, workspaceId: caller.workspaceId, userId, credits: outcome.credits };
    if (fonts) this.logger.info({ event: BrandEvent.fontsFromLogo, ...base }, "Fonts suggested from the logo");
    else this.logger.warn({ event: BrandEvent.fontsFromLogoFailed, ...base, status: outcome.status }, "No fonts suggested from the logo");
    return { fonts, credits: outcome.credits };
  }
}

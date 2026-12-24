import { Injectable } from "@nestjs/common";
import { MediaRunner } from "@/modules/core/ai/ai.module";

/**
 * Whether the Designer can redraw a logo now (docs/features/brand-assets.md): pictures are on, and
 * the picture model in use takes a picture to change. The one answer, for the brand's read (so the
 * page says it beforehand) and for the redraw itself.
 */
@Injectable()
export class RedrawAvailability {
  constructor(private readonly media: MediaRunner) {}

  async now(): Promise<boolean> {
    const limits = await this.media.limits("image");
    return limits !== null && limits.maxInputs >= 1 && limits.takesPrompt;
  }
}

import { Injectable } from "@nestjs/common";
import { AiRunner } from "@/modules/core/ai/ai.module";

/**
 * Whether fonts can be suggested from a logo now (docs/features/brand-assets.md): AI is open and
 * the model in use reads pictures. The one answer, for the brand's read and for the action.
 */
@Injectable()
export class FontSuggestionAvailability {
  constructor(private readonly runner: AiRunner) {}

  async now(): Promise<boolean> {
    return (await this.runner.available()) && (await this.runner.readsImages()) === true;
  }
}

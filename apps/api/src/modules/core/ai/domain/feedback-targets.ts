import { Injectable } from "@nestjs/common";
import type { OutputKind } from "@/generated/prisma/enums";

/** What a rating copies from the output it is about, when it is first given. */
export interface RatedOutput {
  /** The AI action behind it, for staff's numbers. */
  action: string;
  role: string | null;
  credits: number | null;
  model: string | null;
  provider: string | null;
}

/** An output as staff read it next to a rating: plain words (a draft's text, a picture's prompt, a proposal as JSON). */
export interface ShownOutput {
  content: string;
  status: string;
  createdAt: Date;
}

/**
 * How one kind of output is found for a rating (docs/features/output-feedback.md). Registered by
 * the module that owns that kind, so the AI module knows no store, catalog or team.
 */
export interface FeedbackTarget {
  /** The output, if it is the workspace's and has something to rate; else null. */
  find(workspaceId: string, outputId: string): Promise<RatedOutput | null>;
  /** For staff: the output. Null once it is deleted. */
  show(outputId: string): Promise<ShownOutput | null>;
  /** For staff, on request and audited: what the person asked for. */
  asked(outputId: string): Promise<string | null>;
}

/** Every kind of output that can be rated, by its kind. */
@Injectable()
export class FeedbackTargets {
  private readonly targets = new Map<OutputKind, FeedbackTarget>();

  register(kind: OutputKind, target: FeedbackTarget): void {
    this.targets.set(kind, target);
  }

  of(kind: OutputKind): FeedbackTarget | null {
    return this.targets.get(kind) ?? null;
  }
}

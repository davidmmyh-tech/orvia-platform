import { Injectable } from "@nestjs/common";
import type { MadeBy } from "@/modules/core/ai/ai.module";
import type { PageKind } from "./page-kinds";

/** What a campaign's task asks of the store's pages. */
export interface LandingPageAsk {
  accountId: string;
  workspaceId: string;
  campaignId: string;
  /** The campaign's name: the page's title until a person changes it. */
  title: string;
  /** What the task says to make, and the approved draft it starts from. */
  what: string;
  startFrom: string | null;
  /** The kind decided for the page, and whether its own sections were: those stand in place of a kind's. */
  kind: PageKind | null;
  sectioned: boolean;
  /** The page this task made before, and the changes asked for on it. */
  pageId: string | null;
  note: string | null;
  userId: string | null;
}
/** The page made, a draft of the store, and its words as text. */
export interface LandingPageMade {
  pageId: string;
  text: string;
  /** The model that wrote it. */
  by: MadeBy;
}
export interface LandingPageMaker {
  offered(workspaceId: string): Promise<boolean>;
  /** `charge` is told what each call cost, whatever comes of it. Null: nothing usable came back. */
  make(ask: LandingPageAsk, charge: (credits: number) => Promise<void>): Promise<LandingPageMade | null>;
}

/**
 * A campaign's landing page, asked for by a plan's task (docs/features/sites/custom-pages.md).
 * The team knows no store: the pages module, which builds on this one, registers itself at start.
 */
@Injectable()
export class LandingPages implements LandingPageMaker {
  private maker: LandingPageMaker | null = null;

  use(maker: LandingPageMaker): void {
    this.maker = maker;
  }

  async offered(workspaceId: string): Promise<boolean> {
    return this.maker ? this.maker.offered(workspaceId) : false;
  }

  make(ask: LandingPageAsk, charge: (credits: number) => Promise<void>): Promise<LandingPageMade | null> {
    // None is a module left out at start, never a state to work around.
    if (!this.maker) throw new Error("No maker of landing pages: PagesModule is not loaded");
    return this.maker.make(ask, charge);
  }
}

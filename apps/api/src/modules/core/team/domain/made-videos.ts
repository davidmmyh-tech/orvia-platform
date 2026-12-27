import { Injectable } from "@nestjs/common";

/** A video whose draft was just made, for the module that asked for it. */
export interface MadeVideo {
  taskId: string;
  workspaceId: string;
  accountId: string;
  fileId: string;
}

/**
 * Tells the module that asked for a video that its draft is made (docs/features/videos.md, On the
 * store). Stores are core/sites', which builds on this module, so it registers here at start; a
 * video nobody takes stays in review for a person.
 */
@Injectable()
export class MadeVideos {
  private taker: ((video: MadeVideo) => Promise<void>) | null = null;

  register(taker: (video: MadeVideo) => Promise<void>): void {
    this.taker = taker;
  }

  async tell(video: MadeVideo): Promise<void> {
    await this.taker?.(video);
  }
}

import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { manages, type Membership } from "@/modules/core/accounts/accounts.module";
import { ChatEvent } from "./ai.events";
import { inOrder, type WaitingItem, type WaitingKind, waitingNote } from "./waiting-rules";

/** The most things of one kind that are listed. */
export const WAITING_LISTED = 50;

/**
 * One kind of thing that waits for a person (docs/features/ai-and-chat.md, What's waiting for me).
 * Registered by the module that made it, which alone knows when it waits; the AI module knows no
 * other module's work.
 */
export interface WaitingSource {
  kind: WaitingKind;
  /** Only the account's owner and admins can answer it, so it waits for nobody else. */
  managersOnly?: boolean;
  /** What waits now, at most WAITING_LISTED. A refusal (`AppException`: a flag off, no store yet) is nothing waiting. */
  waiting(workspaceId: string): Promise<WaitingItem[]>;
}

/** Everything in a workspace that waits for the caller's answer, whichever chat or page it was asked from. */
@Injectable()
export class WaitingWork {
  private readonly sources = new Map<WaitingKind, WaitingSource>();

  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(WaitingWork.name);
  }

  register(source: WaitingSource): void {
    this.sources.set(source.kind, source);
  }

  async list(caller: Membership): Promise<WaitingItem[]> {
    const mine = [...this.sources.values()].filter((source) => !source.managersOnly || manages(caller.role));
    const found = await Promise.all(
      mine.map(async (source) => {
        try {
          return await source.waiting(caller.workspaceId!);
        } catch (error) {
          if (error instanceof AppException) return [];
          throw error;
        }
      }),
    );
    return inOrder(found.flat());
  }

  /** What the Team chat is told of it (`waitingNote`). A reply is never refused for it: what cannot be read now is not said. */
  async told(caller: Membership): Promise<string> {
    try {
      return waitingNote(await this.list(caller));
    } catch (error) {
      this.logger.warn({ event: ChatEvent.waitingUnread, workspaceId: caller.workspaceId, err: error }, "What waits for the person could not be read for a reply");
      return "";
    }
  }
}

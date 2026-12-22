import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { type ReadAsk, type ReaderInfo } from "./reading-rules";

/** Who is asking: the workspace, and what the person may see in it. */
export interface Asker {
  workspaceId: string;
  accountId: string;
  /** The account's owner and admins see money; members do not. */
  managesMoney: boolean;
}

/**
 * One thing the Team lead can read (docs/features/ai-and-chat.md, Reading). Registered by the
 * module that owns the data, built on that module's own services: what it gives is what that
 * person could see in the dashboard, never more, and it changes nothing.
 */
export interface WorkspaceReader extends ReaderInfo {
  /** Only for the account's owner and admins. */
  moneyOnly?: boolean;
  read(asker: Asker, query: string): Promise<unknown>;
}

/** Keys never handed to a model, wherever they are in what a reader gives: a shopper's details, an address, the cost of making a product, a secret. */
const NEVER = /shopper|phone|email|address|street|cost|token|secret|password/i;

/** What a reader gives, as short text: no nulls or empty lists, and never a key above. */
export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  const keep = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(keep);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).filter(([key, entry]) => !NEVER.test(key) && entry !== null && entry !== undefined && !(Array.isArray(entry) && entry.length === 0)).map(([key, entry]) => [key, keep(entry)]));
    return item;
  };
  return JSON.stringify(keep(value));
}

/** Everything the Team lead can read, by name. */
@Injectable()
export class WorkspaceReaders {
  private readonly readers = new Map<string, WorkspaceReader>();

  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(WorkspaceReaders.name);
  }

  register(reader: WorkspaceReader): void {
    this.readers.set(reader.name, reader);
  }

  /** The readers this person may use, in the order they were registered. */
  for(asker: Pick<Asker, "managesMoney">): WorkspaceReader[] {
    return [...this.readers.values()].filter((reader) => !reader.moneyOnly || asker.managesMoney);
  }

  /** Each ask answered as text. A reader that fails, or is refused (a flag off, no store), says so in words: the answer goes on. */
  async read(asker: Asker, asks: readonly ReadAsk[]): Promise<Array<ReadAsk & { text: string }>> {
    const allowed = new Map(this.for(asker).map((reader) => [reader.name, reader]));
    return Promise.all(
      asks.map(async (ask) => {
        const reader = allowed.get(ask.name);
        if (!reader) return { ...ask, text: "(not available)" };
        try {
          return { ...ask, text: asText(await reader.read(asker, ask.query)) };
        } catch (error) {
          if (!(error instanceof AppException)) this.logger.warn({ event: "ai.read_failed", workspaceId: asker.workspaceId, reader: ask.name, err: error }, "A reader failed");
          return { ...ask, text: `(could not be read${error instanceof AppException ? `: ${error.errorCode}` : ""})` };
        }
      }),
    );
  }
}

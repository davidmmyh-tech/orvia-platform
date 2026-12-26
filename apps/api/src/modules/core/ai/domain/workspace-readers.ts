import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { type ReadAsk, type ReaderInfo, readLine } from "./reading-rules";

/** Who is asking: the workspace, and what the person may see in it. */
export interface Asker {
  workspaceId: string;
  accountId: string;
  /** The account's owner and admins see money; members do not. */
  managesMoney: boolean;
}

/**
 * One thing the Team chat can read (docs/features/ai-and-chat.md, Reading). Registered by the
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

/** What a reader gives, as short text: no nulls or empty lists, and never a key above. A reader that has the business's own number or address to give names the key otherwise (`putOn`). */
export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  const keep = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(keep);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).filter(([key, entry]) => !NEVER.test(key) && entry !== null && entry !== undefined && !(Array.isArray(entry) && entry.length === 0)).map(([key, entry]) => [key, keep(entry)]));
    return item;
  };
  return JSON.stringify(keep(value));
}

/** Everything the Team chat can read, by name. */
@Injectable()
export class WorkspaceReaders {
  /** By name in small letters: the model does not always keep a name's capitals. */
  private readonly readers = new Map<string, WorkspaceReader>();

  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(WorkspaceReaders.name);
  }

  /** Throws at start for a name a read line cannot ask for (`readLine`), or one that is taken: a reader nobody can reach is a mistake in the code, never a silence. */
  register(reader: WorkspaceReader): void {
    if (reader.name === "" || readLine(`READ ${reader.name}`)?.name !== reader.name) throw new Error(`A read line cannot ask for a reader named "${reader.name}"`);
    if (this.readers.has(reader.name.toLowerCase())) throw new Error(`Two readers are named "${reader.name}"`);
    this.readers.set(reader.name.toLowerCase(), reader);
  }

  /** The readers this person may use, in the order they were registered. */
  for(asker: Pick<Asker, "managesMoney">): WorkspaceReader[] {
    return [...this.readers.values()].filter((reader) => !reader.moneyOnly || asker.managesMoney);
  }

  /** Each ask answered as text. A reader that fails, or is refused (a flag off, no store), says so in words: the answer goes on. */
  async read(asker: Asker, asks: readonly ReadAsk[]): Promise<Array<ReadAsk & { text: string }>> {
    const allowed = new Map(this.for(asker).map((reader) => [reader.name.toLowerCase(), reader]));
    return Promise.all(
      asks.map(async (ask) => {
        const reader = allowed.get(ask.name.toLowerCase());
        if (!reader) return { ...ask, text: `(not available; what you can read: ${[...allowed.values()].map((each) => each.name).join(", ")})` };
        try {
          return { ...ask, text: asText(await reader.read(asker, ask.query)) };
        } catch (error) {
          if (!(error instanceof AppException)) this.logger.warn({ event: "ai.read_failed", workspaceId: asker.workspaceId, reader: reader.name, err: error }, "A reader failed");
          return { ...ask, text: `(could not be read${error instanceof AppException ? `: ${error.errorCode}` : ""})` };
        }
      }),
    );
  }
}

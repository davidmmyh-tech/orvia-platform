import { randomUUID } from "node:crypto";
import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { REDIS } from "@/infra/redis/redis.module";
import { aiUnavailable } from "./ai-runner";
import { ChatEvent } from "./ai.events";

/**
 * How long a chat stays taken after the last sign of life of the reply being written in it. The
 * process that writes it gives one every BEAT_MS, so a chat whose process died can be answered
 * again this much later, and not after the longest a reply may take.
 */
const LOCK_MS = 30_000;
/** Also how long a stop asked of another copy of the API takes to be heard, at most. */
const BEAT_MS = 1_000;
/** How long a process that is going away waits for what it stopped to be saved: under the 10 seconds a container is given to end. */
const LEAVE_MS = 8_000;

const lockOf = (conversationId: string) => `chat-reply:${conversationId}`;
const stopOf = (replyId: string) => `chat-reply-stop:${replyId}`;

/** Renews the lock while it is still this reply's, and answers whether the reply was asked to stop. */
const BEAT = "if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('pexpire', KEYS[1], ARGV[2]) end return redis.call('exists', KEYS[2])";
/** Lets the chat go while the lock is still this reply's. */
const RELEASE = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0";

/** A chat taken for one reply. */
export interface RunningReply {
  /** Aborted when a person stops the reply, on whichever copy of the API they reached, or when this process is going away. */
  readonly signal: AbortSignal;
  /** The reply is saved, or never will be: the chat can be answered again. */
  end(): Promise<void>;
}

/**
 * The replies being written now (docs/features/ai-and-chat.md, A reply goes on): one at a time per
 * chat, on every copy of the API. A reply belongs to its chat and not to the page that asked for
 * it, so it goes on when the page is closed, and stopping it is an action of its own. When this
 * process goes away, the replies it is writing are stopped and saved first, and what follows them
 * (`track`) is waited for.
 */
@Injectable()
export class RunningReplies implements OnModuleDestroy {
  /** The replies this process writes, by conversation. */
  private readonly here = new Map<string, AbortController>();
  private readonly going = new Set<Promise<void>>();
  private leaving = false;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RunningReplies.name);
  }

  /** Takes the chat for a reply. Null while another is being written in it; refused with `ai_unavailable` while this process is going away. */
  async begin(conversationId: string): Promise<RunningReply | null> {
    if (this.leaving) throw aiUnavailable("This process is going away");
    const replyId = randomUUID();
    if ((await this.redis.set(lockOf(conversationId), replyId, "PX", LOCK_MS, "NX")) !== "OK") return null;
    const stop = new AbortController();
    this.here.set(conversationId, stop);
    if (this.leaving) stop.abort();
    // A failed beat is the next one's to make up: the lock outlives many of them.
    const beat = setInterval(() => {
      void this.redis.eval(BEAT, 2, lockOf(conversationId), stopOf(replyId), replyId, LOCK_MS).then(
        (asked) => {
          if (asked === 1) stop.abort();
        },
        () => undefined,
      );
    }, BEAT_MS);
    beat.unref();
    let over!: () => void;
    void this.track(new Promise<void>((resolve) => (over = resolve)));
    return {
      signal: stop.signal,
      end: async () => {
        clearInterval(beat);
        if (this.here.get(conversationId) === stop) this.here.delete(conversationId);
        // What was written is saved already: a lock that cannot be let go of now goes by itself.
        await this.redis.eval(RELEASE, 1, lockOf(conversationId), replyId).catch((err: unknown) => this.logger.warn({ event: ChatEvent.replyNotReleased, conversationId, err }, "A chat stays taken until its lock ends"));
        over();
      },
    };
  }

  /** Whether a reply is being written in the chat now, on any copy of the API. */
  async isRunning(conversationId: string): Promise<boolean> {
    return (await this.redis.exists(lockOf(conversationId))) === 1;
  }

  /** Stops the reply being written in the chat: what was written so far is saved. False when none is. */
  async stop(conversationId: string): Promise<boolean> {
    const here = this.here.get(conversationId);
    if (here) {
      here.abort();
      return true;
    }
    const replyId = await this.redis.get(lockOf(conversationId));
    if (!replyId) return false;
    await this.redis.set(stopOf(replyId), "1", "PX", LOCK_MS);
    return true;
  }

  /** Work that no request waits for (a summary written after its reply): this process waits for it before it ends. Answers the same work. */
  track<T>(work: Promise<T>): Promise<T> {
    const over = work.then(
      () => undefined,
      () => undefined,
    );
    this.going.add(over);
    void over.then(() => this.going.delete(over));
    return work;
  }

  /** Once no reply is being written here, and nothing tracked is going on. */
  async idle(): Promise<void> {
    while (this.going.size > 0) await Promise.all(this.going);
  }

  /** Runs before the database and Redis are closed: the replies are stopped, and each saves what it has. */
  async onModuleDestroy(): Promise<void> {
    this.leaving = true;
    for (const stop of this.here.values()) stop.abort();
    if (this.going.size === 0) return;
    this.logger.info({ event: ChatEvent.repliesStopped, replies: this.here.size }, "Replies stopped: this process is going away");
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([this.idle(), new Promise((resolve) => (timer = setTimeout(resolve, LEAVE_MS)))]);
    clearTimeout(timer);
  }
}

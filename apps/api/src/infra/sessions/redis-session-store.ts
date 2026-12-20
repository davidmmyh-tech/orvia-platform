import { createHash, randomBytes } from "node:crypto";
import type { Redis } from "ioredis";
import type { Clock } from "@/infra/clock/clock";

/** Idle sessions end after 12 hours; every session ends 7 days after sign-in. Staff and customers alike. */
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
export const SESSION_MAX_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type StoredSession = {
  ownerId: string;
  createdAt: number;
  expiresAt: number;
  /** When the owner last typed their password in this session (sign-in, or a re-check). */
  confirmedAt: number;
};

/** A live session, as the guard sees it. `id` is the hash of the token, never the token. */
export type LiveSession = { id: string; ownerId: string; confirmedAt: Date };

const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/**
 * Sessions in Redis, so they can be ended at once, everywhere. Staff, customers and shoppers each have
 * their own store (`kind`), so their keys, and their cookies, never mix (plans/01, isolation).
 * Redis keys hold a hash of the token, never the token itself.
 */
export abstract class RedisSessionStore {
  protected constructor(
    private readonly redis: Redis,
    private readonly clock: Clock,
    private readonly kind: "staff" | "user" | "shopper",
  ) {}

  private sessionKey(id: string): string {
    return `session:${this.kind}:${id}`;
  }

  private ownerKey(ownerId: string): string {
    return `sessions:${this.kind}:${ownerId}`;
  }

  /** Starts a session and returns the token for the cookie. Signing in counts as typing the password. */
  async create(ownerId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const id = hashToken(token);
    const now = this.clock.now().getTime();
    const session: StoredSession = { ownerId, createdAt: now, expiresAt: now + SESSION_MAX_MS, confirmedAt: now };

    await this.redis
      .multi()
      .set(this.sessionKey(id), JSON.stringify(session), "PX", SESSION_IDLE_MS)
      .sadd(this.ownerKey(ownerId), id)
      .pexpire(this.ownerKey(ownerId), SESSION_MAX_MS)
      .exec();
    return token;
  }

  /** The live session for a token, extending its idle time; null if there is none. */
  async touch(token: string): Promise<LiveSession | null> {
    if (!TOKEN_PATTERN.test(token)) return null;
    const id = hashToken(token);
    const session = await this.read(id);
    if (!session) return null;

    const remaining = session.expiresAt - this.clock.now().getTime();
    if (remaining <= 0) {
      await this.end(id, session.ownerId);
      return null;
    }
    await this.redis.pexpire(this.sessionKey(id), Math.min(SESSION_IDLE_MS, remaining));
    return { id, ownerId: session.ownerId, confirmedAt: new Date(session.confirmedAt ?? session.createdAt) };
  }

  /** Records that the owner typed their password again in this session. */
  async confirm(sessionId: string): Promise<void> {
    const session = await this.read(sessionId);
    if (!session) return;
    session.confirmedAt = this.clock.now().getTime();
    await this.redis.set(this.sessionKey(sessionId), JSON.stringify(session), "KEEPTTL");
  }

  /** Ends one session (sign out). */
  async revoke(token: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) return;
    const id = hashToken(token);
    const session = await this.read(id);
    if (session) await this.end(id, session.ownerId);
  }

  /** Ends every session of one owner, except `keepSessionId` when given (password change keeps the current one). */
  async revokeAll(ownerId: string, keepSessionId?: string): Promise<void> {
    const ids = (await this.redis.smembers(this.ownerKey(ownerId))).filter((id) => id !== keepSessionId);
    if (ids.length === 0) return;
    await this.redis
      .multi()
      .del(...ids.map((id) => this.sessionKey(id)))
      .srem(this.ownerKey(ownerId), ...ids)
      .exec();
  }

  private async read(id: string): Promise<StoredSession | null> {
    const raw = await this.redis.get(this.sessionKey(id));
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  }

  private async end(id: string, ownerId: string): Promise<void> {
    await this.redis.multi().del(this.sessionKey(id)).srem(this.ownerKey(ownerId), id).exec();
  }
}

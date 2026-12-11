import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "../../../../infra/clock/clock";
import { REDIS } from "../../../../infra/redis/redis.module";

/** Idle sessions end after 12 hours; every session ends 7 days after sign-in. */
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
export const SESSION_MAX_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type StoredSession = { staffId: string; createdAt: number; expiresAt: number };

/** Redis keys hold a hash of the token, never the token itself. */
const sessionKey = (id: string) => `session:staff:${id}`;
const staffSessionsKey = (staffId: string) => `sessions:staff:${staffId}`;
const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** Staff sessions in Redis, so they can be ended at once, everywhere. */
@Injectable()
export class SessionStore {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  /** Starts a session and returns the token for the cookie. */
  async create(staffId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const id = hashToken(token);
    const now = this.clock.now().getTime();
    const session: StoredSession = { staffId, createdAt: now, expiresAt: now + SESSION_MAX_MS };

    await this.redis
      .multi()
      .set(sessionKey(id), JSON.stringify(session), "PX", SESSION_IDLE_MS)
      .sadd(staffSessionsKey(staffId), id)
      .pexpire(staffSessionsKey(staffId), SESSION_MAX_MS)
      .exec();
    return token;
  }

  /** The staff id of a live session, extending its idle time; null if there is none. */
  async touch(token: string): Promise<string | null> {
    if (!TOKEN_PATTERN.test(token)) return null;
    const id = hashToken(token);
    const raw = await this.redis.get(sessionKey(id));
    if (!raw) return null;

    const session = JSON.parse(raw) as StoredSession;
    const remaining = session.expiresAt - this.clock.now().getTime();
    if (remaining <= 0) {
      await this.end(id, session.staffId);
      return null;
    }
    await this.redis.pexpire(sessionKey(id), Math.min(SESSION_IDLE_MS, remaining));
    return session.staffId;
  }

  /** Ends one session (sign out). */
  async revoke(token: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) return;
    const id = hashToken(token);
    const raw = await this.redis.get(sessionKey(id));
    if (!raw) return;
    await this.end(id, (JSON.parse(raw) as StoredSession).staffId);
  }

  /** Ends every session of one staff member (password reset, disabled account). */
  async revokeAll(staffId: string): Promise<void> {
    const ids = await this.redis.smembers(staffSessionsKey(staffId));
    await this.redis.del(...ids.map(sessionKey), staffSessionsKey(staffId));
  }

  private async end(id: string, staffId: string): Promise<void> {
    await this.redis.multi().del(sessionKey(id)).srem(staffSessionsKey(staffId), id).exec();
  }
}

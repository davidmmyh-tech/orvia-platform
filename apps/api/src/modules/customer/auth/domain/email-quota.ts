import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { REDIS } from "../../../../infra/redis/redis.module";

/** Per email address: at most this many emails of one kind an hour (resends, resets, notices). */
export const EMAILS_PER_HOUR = 3;
const WINDOW_MS = 60 * 60 * 1000;

export type QuotaKind = "verify" | "reset" | "notice" | "email_change" | "invite" | "recovery";

/**
 * Caps the emails one address gets, so nobody can flood an inbox through Orvia. A refused
 * request answers the same as a sent one, so it reveals nothing.
 */
@Injectable()
export class EmailQuota {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** True when one more email of this kind may go to this address now. */
  async take(kind: QuotaKind, email: string): Promise<boolean> {
    const key = `email-quota:${kind}:${createHash("sha256").update(email).digest("base64url")}`;
    const [[, count]] = (await this.redis.multi().incr(key).pexpire(key, WINDOW_MS, "NX").exec()) as [[unknown, number], unknown];
    return count <= EMAILS_PER_HOUR;
  }
}

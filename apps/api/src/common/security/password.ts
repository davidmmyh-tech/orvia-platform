import { randomBytes, randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { hash, verify } from "@node-rs/argon2";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** argon2id (the library default) with OWASP's minimum: 19 MiB, 2 passes, 1 lane. */
const ARGON2 = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

/** Letters and digits without look-alikes (0/O, 1/l/I), so a handed-over password is easy to type. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random password an admin can pass on to a staff member. Shown once, never stored. */
export function generatePassword(length = 16): string {
  let password = "";
  for (let i = 0; i < length; i += 1) password += ALPHABET[randomInt(ALPHABET.length)];
  return password;
}

@Injectable()
export class PasswordHasher {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password, ARGON2);
  }

  /**
   * Checks a password. With no stored hash (unknown username) it still runs a full
   * verification against a dummy hash, so both cases take the same time.
   */
  async verify(storedHash: string | null, password: string): Promise<boolean> {
    const target = storedHash ?? (await this.dummy());
    const matches = await verify(target, password).catch(() => false);
    return storedHash !== null && matches;
  }

  private dummy(): Promise<string> {
    this.dummyHash ??= hash(randomBytes(32).toString("hex"), ARGON2);
    return this.dummyHash;
  }
}

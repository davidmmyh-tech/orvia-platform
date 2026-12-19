import { execFileSync } from "node:child_process";
import { createConnection } from "node:net";

/**
 * Store helpers for Playwright global setups (Node only; import from `@orvistra/testing/e2e`).
 * Each app's e2e run owns its own database and Redis db, so runs never share data.
 */

export type E2eStores = {
  /** Postgres URL; its database name must end with `_e2e`. */
  databaseUrl: string;
  /** Redis URL; must not be db 0 (the dev db). */
  redisUrl: string;
  /** apps/api, where the Prisma schema and the built scripts live. */
  apiDir: string;
};

/** Refuses anything that is not clearly an e2e store, so a run can never wipe your dev data. */
export function assertE2eStores({ databaseUrl, redisUrl }: E2eStores): void {
  const database = new URL(databaseUrl).pathname.slice(1);
  if (!database.endsWith("_e2e")) throw new Error(`E2E database must end with _e2e, got "${database}"`);
  const redisDb = Number(new URL(redisUrl).pathname.slice(1) || 0);
  if (redisDb === 0) throw new Error("E2E Redis must not be db 0 (the dev db)");
}

/** FLUSHDB on the e2e Redis db (sessions, rate limits, queues), over a raw socket: no Redis client needed. */
export function flushRedis(redisUrl: string): Promise<void> {
  const url = new URL(redisUrl);
  const db = url.pathname.slice(1);
  return new Promise((resolvePromise, reject) => {
    const socket = createConnection({ host: url.hostname, port: Number(url.port || 6379) });
    let reply = "";
    socket.on("connect", () => socket.write(`SELECT ${db}\r\nFLUSHDB\r\n`));
    socket.on("data", (chunk) => {
      reply += chunk.toString();
      if (reply.split("\r\n").filter(Boolean).length >= 2) {
        socket.end();
        if (reply.includes("-ERR")) reject(new Error(`Redis refused: ${reply.trim()}`));
        else resolvePromise();
      }
    });
    socket.on("error", reject);
  });
}

/** Empties every table except Prisma's migration history: a fresh install, without dropping the database. */
const TRUNCATE_ALL = `DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('TRUNCATE TABLE %I CASCADE', t);
  END LOOP;
END $$;`;

/** Runs SQL on the e2e database through the Prisma CLI. */
export function runSql({ apiDir, databaseUrl }: E2eStores, sql: string): void {
  prisma(apiDir, databaseUrl, ["db", "execute", "--stdin"], sql);
}

function prisma(apiDir: string, databaseUrl: string, args: string[], input?: string): void {
  execFileSync("pnpm", ["exec", "prisma", ...args], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    input,
    stdio: "pipe",
    shell: process.platform === "win32",
  });
}

/**
 * A fresh install: the database is migrated (created if missing) and emptied, and its Redis db
 * flushed. Needs local services up (`pnpm services:up`).
 */
export async function resetE2eStores(stores: E2eStores): Promise<void> {
  assertE2eStores(stores);
  prisma(stores.apiDir, stores.databaseUrl, ["migrate", "deploy"]);
  runSql(stores, TRUNCATE_ALL);
  await flushRedis(stores.redisUrl);
}

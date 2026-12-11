import { execFileSync } from "node:child_process";
import { createConnection } from "node:net";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

/** Refuses anything that is not clearly an e2e store, so a run can never wipe your dev data. */
function assertE2eStores(): void {
  const database = new URL(E2E_DATABASE_URL).pathname.slice(1);
  if (!database.endsWith("_e2e")) throw new Error(`E2E database must end with _e2e, got "${database}"`);
  const redisDb = Number(new URL(E2E_REDIS_URL).pathname.slice(1) || 0);
  if (redisDb === 0) throw new Error("E2E Redis must not be db 0 (the dev db)");
}

/** FLUSHDB on the e2e Redis db (sessions, rate limits), over a raw socket: no Redis client needed. */
function flushRedis(): Promise<void> {
  const url = new URL(E2E_REDIS_URL);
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

function prisma(args: string[], input?: string): void {
  execFileSync("pnpm", ["exec", "prisma", ...args], {
    cwd: API_DIR,
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
    input,
    stdio: "pipe",
    shell: process.platform === "win32",
  });
}

/** Stores the repo's landing content as version 1 of every CMS entry, as on a new server (content:seed). */
function seedContent(): void {
  execFileSync("node", ["dist/scripts/content-seed.js"], {
    cwd: API_DIR,
    env: { ...process.env, APP_ENV: "local", DATABASE_URL: E2E_DATABASE_URL, REDIS_URL: E2E_REDIS_URL, LOG_LEVEL: "warn" },
    stdio: "pipe",
  });
}

/**
 * Every run starts from a fresh install: the e2e database is migrated (created if missing)
 * and emptied, its Redis db flushed, and the CMS content seeded. The first test then runs
 * first-time setup to create the admin.
 * Needs local services up (`pnpm services:up`) and the API built (`pnpm --filter @orvia/api build`).
 */
export default async function globalSetup(): Promise<void> {
  assertE2eStores();
  prisma(["migrate", "deploy"]);
  prisma(["db", "execute", "--stdin"], TRUNCATE_ALL);
  await flushRedis();
  seedContent();
}

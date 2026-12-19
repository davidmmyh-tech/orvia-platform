import { exec } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { Client } from "pg";
import { BASE_DATABASE_URL, workerDatabaseUrl } from "../worker-stores";

const run = promisify(exec);
const API_DIR = resolve(__dirname, "../..");

const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

async function withClient<T>(url: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/**
 * Makes a worker's database when it is missing (the local user owns its databases, so it may), and
 * tells it not to wait for each commit to reach the disk: test data is thrown away, and the wait
 * was over a third of a suite's time. Only test databases get this; nothing can be corrupted by it.
 */
async function ensureDatabase(url: string): Promise<void> {
  const name = new URL(url).pathname.slice(1);
  const maintenance = new URL(url);
  maintenance.pathname = "/postgres";
  await withClient(maintenance.toString(), async (client) => {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (!rowCount) await client.query(`CREATE DATABASE ${quoted(name)}`);
    await client.query(`ALTER DATABASE ${quoted(name)} SET synchronous_commit = off`);
  });
}

/** True when every migration in the folder is applied: the migration command, seconds of start-up, can be skipped. */
async function upToDate(url: string, migrations: string[]): Promise<boolean> {
  try {
    const applied = await withClient(url, async (client) => (await client.query<{ migration_name: string }>("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL")).rows.map((row) => row.migration_name));
    return applied.length === migrations.length && migrations.every((name) => applied.includes(name));
  } catch {
    // A new database has no migrations table yet.
    return false;
  }
}

/** Brings every worker's test database up to the latest migration before the integration suite, all at once. */
export default async function globalSetup(globalConfig: { maxWorkers: number }): Promise<void> {
  const base = process.env.DATABASE_URL ?? BASE_DATABASE_URL;
  const urls = Array.from({ length: Math.max(1, globalConfig.maxWorkers) }, (_, i) => workerDatabaseUrl(base, i + 1));
  const migrations = readdirSync(resolve(API_DIR, "prisma/migrations"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  await Promise.all(
    urls.map(async (url) => {
      await ensureDatabase(url);
      if (await upToDate(url, migrations)) return;
      await run("pnpm exec prisma migrate deploy", { cwd: API_DIR, env: { ...process.env, DATABASE_URL: url } });
    }),
  );
}

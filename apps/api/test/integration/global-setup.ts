import { execSync } from "node:child_process";
import { resolve } from "node:path";

/** Brings the test database up to the latest migration before the integration suite. */
export default function globalSetup(): void {
  const databaseUrl = process.env.DATABASE_URL ?? "postgresql://orvia:orvia@localhost:5432/orvia_test";
  execSync("pnpm exec prisma migrate deploy", {
    cwd: resolve(__dirname, "../.."),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "pipe",
  });
}

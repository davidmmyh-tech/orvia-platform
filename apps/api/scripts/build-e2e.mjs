// Compiles the API for one e2e suite into its own folder (dist-e2e-<suite>), never dist/: the
// dev watcher runs from dist/, and the admin and dashboard suites build at the same time.
// Run by each app's playwright.config.ts before it starts this API; usage: node scripts/build-e2e.mjs dist-e2e-admin
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = process.argv[2];
if (!outDir || !/^dist-e2e-[a-z]+$/.test(outDir)) {
  throw new Error("Usage: node scripts/build-e2e.mjs dist-e2e-<suite>");
}

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// tsc never deletes output, so start empty: a file removed from src must not linger.
rmSync(resolve(apiDir, outDir), { recursive: true, force: true });
const tsc = resolve(apiDir, "node_modules/typescript/bin/tsc");
execFileSync(process.execPath, [tsc, "-p", "tsconfig.build.json", "--outDir", outDir], { cwd: apiDir, stdio: "inherit" });

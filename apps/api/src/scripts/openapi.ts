import "./openapi-env";
import "reflect-metadata";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "../app.module";
import { buildOpenApiDocument, configureApp } from "../bootstrap/configure-app";

/**
 * Writes apps/api/openapi.json without starting a server or needing a database
 * or Redis (both connect lazily). Run with `pnpm api:generate` from the root.
 */
async function main(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false, abortOnError: false });
  configureApp(app);
  const document = buildOpenApiDocument(app);
  const target = resolve(__dirname, "../../openapi.json");
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  process.stdout.write(`Wrote ${target}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});

import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { InfraModule } from "../infra/infra.module";
import { ContentModule, SeedContentService } from "../modules/admin/content/content.module";

@Module({ imports: [InfraModule, ContentModule] })
class ContentSeedModule {}

/**
 * Stores the repo's landing content as version 1 of every CMS entry that does not exist
 * yet (docs/features/landing-cms.md). Run once per server; running it again changes nothing.
 *   node dist/scripts/content-seed.js
 */
async function main(): Promise<void> {
  process.env.LOG_LEVEL ??= "warn";
  const app = await NestFactory.createApplicationContext(ContentSeedModule, { logger: ["error", "warn"] });
  try {
    const seeded = await app.get(SeedContentService).seed();
    process.stdout.write(seeded.length ? `Seeded: ${seeded.join(", ")}\n` : "Nothing to seed: every entry exists.\n");
  } catch (error) {
    process.stderr.write(`${(error as { errorCode?: string }).errorCode ?? String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main();

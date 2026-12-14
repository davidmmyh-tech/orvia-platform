import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { InfraModule } from "@/infra/infra.module";
import { Retention, RetentionModule } from "@/modules/core/retention/retention.module";
import { AccountsJobsModule } from "@/modules/core/accounts/accounts.jobs.module";
import { RetentionRulesModule } from "@/bootstrap/retention.rules";

@Module({ imports: [InfraModule, RetentionRulesModule, RetentionModule, AccountsJobsModule] })
class RetentionRunModule {}

/**
 * Applies every retention rule now, repeating until none has rows left
 * (docs/features/data-retention.md). Run it after restoring a backup, before the api and worker
 * start: the backup holds rows deleted since it was taken. Running it again changes nothing.
 *   node dist/scripts/retention-run.js          apply
 *   node dist/scripts/retention-run.js --dry    count only, change nothing
 * Prints counts, never row content. Exits 1 when it could not finish.
 */
async function main(): Promise<void> {
  process.env.LOG_LEVEL ??= "warn";
  const dry = process.argv.includes("--dry");
  const app = await NestFactory.createApplicationContext(RetentionRunModule, { logger: ["error", "warn"] });
  try {
    const retention = app.get(Retention);
    if (dry) {
      const counts = await retention.countAll();
      for (const { ruleId, rows } of counts) process.stdout.write(`${ruleId}: ${rows ?? "could not count"}\n`);
      if (counts.some(({ rows }) => rows === null)) process.exitCode = 1;
      return;
    }
    const result = await retention.runUntilDone();
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.done) {
      process.stderr.write(result.paused ? "Not run: retention_paused is on.\n" : "Not finished: see the failed or unfinished rules on the admin's Data retention page.\n");
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write(`${(error as { errorCode?: string }).errorCode ?? String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main();

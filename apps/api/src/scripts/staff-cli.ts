import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { InfraModule } from "../infra/infra.module";
import { StaffModule } from "../modules/admin/staff/staff.module";

@Module({ imports: [InfraModule, StaffModule] })
class StaffCliModule {}

/** Runs a staff command with the app's config and database, without HTTP. */
export async function runStaffCommand(command: (app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>) => Promise<string>): Promise<void> {
  process.env.LOG_LEVEL ??= "warn";
  const app = await NestFactory.createApplicationContext(StaffCliModule, { logger: ["error", "warn"] });
  try {
    process.stdout.write(`${await command(app)}\n`);
  } catch (error) {
    const code = (error as { errorCode?: string }).errorCode;
    process.stderr.write(`${code ?? String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

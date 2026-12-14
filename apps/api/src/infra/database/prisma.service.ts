import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { AppConfig } from "@/config/app-config";
import { PrismaClient } from "@/generated/prisma/client";
import { processName } from "@/infra/process/process-name";

/** A request that cannot get a connection in this long fails (503) instead of waiting. */
export const CONNECTION_WAIT_MS = 10_000;
/** An idle connection is closed after this long, so a quiet process gives its connections back. */
const IDLE_CLOSE_MS = 30_000;

/**
 * The database client, on one pool per process (docs/architecture.md, Postgres). The pool's size
 * and the time limit of a statement are settings: every API copy and worker takes its share of
 * Postgres's connections. Connects on the first query, so the app starts without a database.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: AppConfig) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get("DATABASE_URL"),
        max: config.get("DATABASE_POOL_MAX"),
        connectionTimeoutMillis: CONNECTION_WAIT_MS,
        idleTimeoutMillis: IDLE_CLOSE_MS,
        statement_timeout: config.get("DATABASE_STATEMENT_TIMEOUT_MS"),
        application_name: processName(),
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

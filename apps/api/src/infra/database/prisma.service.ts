import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { AppConfig } from "../../config/app-config";
import { PrismaClient } from "../../generated/prisma/client";

/** The database client. Connects on the first query, so the app starts without a database. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: AppConfig) {
    super({ adapter: new PrismaPg({ connectionString: config.get("DATABASE_URL") }) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

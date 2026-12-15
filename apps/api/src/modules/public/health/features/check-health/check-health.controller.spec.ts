import { Test } from "@nestjs/testing";
import { TerminusModule } from "@nestjs/terminus";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { CheckHealthController } from "./check-health.controller";
import { ReadinessService } from "./readiness.service";

describe("CheckHealthController", () => {
  async function build(deps: { query: () => Promise<unknown>; ping: () => Promise<unknown> }) {
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule.forRoot({ logger: false })],
      controllers: [CheckHealthController],
      providers: [
        ReadinessService,
        { provide: PrismaService, useValue: { $queryRaw: deps.query } },
        { provide: REDIS, useValue: { ping: deps.ping } },
      ],
    }).compile();
    return moduleRef.get(CheckHealthController);
  }

  it("reports liveness without touching dependencies", async () => {
    const controller = await build({ query: jest.fn(), ping: jest.fn() });
    expect(controller.live()).toEqual({ status: "ok" });
  });

  it("is ready when the database and Redis answer", async () => {
    const controller = await build({ query: async () => [], ping: async () => "PONG" });
    await expect(controller.ready()).resolves.toEqual({
      services: [
        { name: "database", up: true },
        { name: "redis", up: true },
      ],
    });
  });

  it("is not ready when the database is down, and says which service", async () => {
    const controller = await build({
      query: async () => {
        throw new Error("connection refused");
      },
      ping: async () => "PONG",
    });
    await expect(controller.ready()).rejects.toMatchObject({
      status: 503,
      errorCode: "service_unavailable",
      details: [{ field: "database", rule: "down" }],
    });
  });
});

import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { Redis } from "ioredis";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/bootstrap/configure-app";
import type { StaffRole } from "../../src/generated/prisma/enums";
import { Clock } from "../../src/infra/clock/clock";
import { PrismaService } from "../../src/infra/database/prisma.service";
import { REDIS } from "../../src/infra/redis/redis.module";
import { PasswordHasher } from "../../src/modules/admin/auth/auth.module";

/** ADMIN_ORIGINS in tests (test/setup-env.ts). */
export const ADMIN_ORIGIN_FOR_TESTS = "http://admin.test";

/** A clock the test moves by hand (testing skill, rule 4). */
export class FakeClock extends Clock {
  private current = new Date("2026-01-05T09:00:00.000Z");

  override now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

/** The real app (guards, pipes, filter) on the test database and test Redis. */
export async function createTestApp() {
  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const redis = app.get<Redis>(REDIS);
  return {
    app,
    clock,
    prisma,
    http: () => request(app.getHttpServer()),
    /** Each test owns its data: empty tables and Redis (sessions, rate limits). */
    reset: async () => {
      await prisma.$executeRawUnsafe("TRUNCATE TABLE staff_users, content_entries, content_versions, landing_deploys CASCADE");
      await redis.flushdb();
    },
    createStaff: async (input: { username: string; role?: StaffRole; password?: string; active?: boolean }) =>
      prisma.staffUser.create({
        data: {
          username: input.username,
          displayName: `Test ${input.username}`,
          role: input.role ?? "editor",
          passwordHash: await app.get(PasswordHasher).hash(input.password ?? "test-password-123"),
          disabledAt: input.active === false ? new Date("2026-01-01T00:00:00.000Z") : null,
        },
      }),
  };
}

const cookieValue = (setCookie: string[] | string | undefined, name: string): string | undefined => {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return list.find((cookie) => cookie.startsWith(`${name}=`))?.split(";")[0];
};

/** A browser-like session: CSRF cookie and header on writes, session cookie after sign-in. */
export async function newBrowser(testApp: TestApp) {
  const csrfResponse = await testApp.http().get("/v1/csrf").expect(204);
  const csrfCookie = cookieValue(csrfResponse.headers["set-cookie"], "orvia_csrf")!;
  const csrfToken = csrfCookie.split("=")[1]!;
  let sessionCookie: string | undefined;

  const cookies = () => [csrfCookie, sessionCookie].filter(Boolean).join("; ");
  return {
    get: (path: string) => testApp.http().get(path).set("Cookie", cookies()),
    post: (path: string, body?: object) => testApp.http().post(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    patch: (path: string, body?: object) => testApp.http().patch(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    put: (path: string, body?: object) => testApp.http().put(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    signIn: async (username: string, password = "test-password-123") => {
      const res = await testApp.http().post("/v1/admin/auth/staff/login").set("Cookie", cookies()).set("x-csrf-token", csrfToken).send({ username, password });
      sessionCookie = cookieValue(res.headers["set-cookie"], "orvia_staff_session") ?? sessionCookie;
      return res;
    },
    sessionCookie: () => sessionCookie,
    /** Keeps the session cookie a response set (first-time setup signs in), like a browser. */
    keepSession: (res: { headers: Record<string, unknown> }) => {
      sessionCookie = cookieValue(res.headers["set-cookie"] as string[] | undefined, "orvia_staff_session") ?? sessionCookie;
    },
  };
}

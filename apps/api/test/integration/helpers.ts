import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { Redis } from "ioredis";
import request from "supertest";
import { AppModule } from "@/app.module";
import { configureApp } from "@/bootstrap/configure-app";
import type { StaffRole } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { PasswordHasher } from "@/modules/admin/auth/auth.module";
import { FLAG_CACHE_MS } from "@/modules/core/flags/flags.module";
import { type EmailMessage, SEND_EMAIL_QUEUE, type SendEmailJob } from "@/modules/core/notifications/notifications.module";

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
  // rawBody: webhook signatures cover the exact bytes (main.ts does the same).
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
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
      await prisma.$executeRawUnsafe(
        "TRUNCATE TABLE staff_users, content_entries, content_versions, landing_refreshes, feature_flags, audit_events, users, accounts, account_members, workspaces, workspace_access, pending_signups, user_tokens, invites, invite_workspaces, account_deletions, account_suspensions, account_recovery_requests, email_suppressions, packages, package_versions, package_prices, vat_notes, pricing_texts, subscriptions, subscription_periods, subscription_lines, payment_lines, payments, saved_cards, payment_events, refund_requests, receipt_counters, trial_settings, account_trials, trial_claims, account_limit_overrides, add_on_settings, account_add_ons, credit_balances, credit_entries, ai_settings, chat_conversations, chat_messages, chat_message_files, campaigns, campaign_plans, campaign_tasks, task_drafts, task_draft_pictures, role_chats, role_chat_messages, posts, social_accounts, retention_runs, ai_daily_spend, ai_account_balances, ai_model_rates, ai_media_models, account_gifts, account_gift_views, ai_calls, output_feedback, staff_alerts, workspace_briefs, brief_products, workspace_files, storage_deletions, workspace_brands, brand_colors, account_exports, storage_checks, storage_settings CASCADE",
      );
      await redis.flushdb();
    },
    /** Emails queued for the worker, oldest first. The worker does not run in these tests. */
    emails: async (): Promise<EmailMessage[]> => {
      const queue = app.get<Queue<SendEmailJob>>(getQueueToken(SEND_EMAIL_QUEUE));
      const jobs = await queue.getJobs(["waiting", "delayed", "prioritized"]);
      return jobs.sort((a, b) => a.timestamp - b.timestamp).map((job) => job.data.message);
    },
    /** The MB every account has, plan or not (100 unless set). Suites that count storage to the byte set 0. */
    setBaseStorage: async (baseStorageMb: number) => {
      await prisma.storageSetting.upsert({ where: { id: "storage" }, create: { id: "storage", baseStorageMb, madeFileKeepDays: 4, updatedAt: clock.now() }, update: { baseStorageMb } });
    },
    /** Turns a flag on (or off), past the flags cache. */
    setFlag: async (key: string, enabled: boolean) => {
      await prisma.featureFlag.upsert({ where: { key }, create: { key, enabled, updatedAt: clock.now() }, update: { enabled } });
      clock.advance(FLAG_CACHE_MS);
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
  let customerCookie: string | undefined;

  const cookies = () => [csrfCookie, sessionCookie, customerCookie].filter(Boolean).join("; ");
  /** Keeps the customer cookie a response set, or forgets it when the response cleared it. */
  const keepCustomer = (res: { headers: Record<string, unknown> }) => {
    const set = cookieValue(res.headers["set-cookie"] as string[] | undefined, "orvia_customer_session");
    if (set !== undefined) customerCookie = set === "orvia_customer_session=" ? undefined : set;
  };
  return {
    get: (path: string) => testApp.http().get(path).set("Cookie", cookies()),
    post: (path: string, body?: object) => testApp.http().post(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    patch: (path: string, body?: object) => testApp.http().patch(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    put: (path: string, body?: object) => testApp.http().put(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    delete: (path: string, body?: object) => testApp.http().delete(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken).send(body),
    /** A multipart upload: the fields, then one file under `file`. */
    upload: (path: string, fields: Record<string, string>, file?: { bytes: Buffer; name: string; type?: string }) => {
      const req = testApp.http().post(path).set("Cookie", cookies()).set("x-csrf-token", csrfToken);
      for (const [name, value] of Object.entries(fields)) void req.field(name, value);
      if (file) void req.attach("file", file.bytes, { filename: file.name, contentType: file.type ?? "application/octet-stream" });
      return req;
    },
    signIn: async (username: string, password = "test-password-123") => {
      const res = await testApp.http().post("/v1/admin/auth/staff/login").set("Cookie", cookies()).set("x-csrf-token", csrfToken).send({ username, password });
      sessionCookie = cookieValue(res.headers["set-cookie"], "orvia_staff_session") ?? sessionCookie;
      return res;
    },
    sessionCookie: () => sessionCookie,
    customerCookie: () => customerCookie,
    keepCustomerSession: keepCustomer,
    /** Customer sign-in; keeps the cookie on success. */
    signInCustomer: async (email: string, password = "test-password-123") => {
      const res = await testApp.http().post("/v1/auth/login").set("Cookie", cookies()).set("x-csrf-token", csrfToken).send({ email, password });
      keepCustomer(res);
      return res;
    },
    /** Keeps the session cookie a response set (first-time setup signs in), like a browser. */
    keepSession: (res: { headers: Record<string, unknown> }) => {
      sessionCookie = cookieValue(res.headers["set-cookie"] as string[] | undefined, "orvia_staff_session") ?? sessionCookie;
    },
  };
}

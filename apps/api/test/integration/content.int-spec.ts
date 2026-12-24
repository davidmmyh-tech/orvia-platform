import { getQueueToken } from "@nestjs/bullmq";
import { localContent } from "@orvistra/content";
import type { Job, Queue } from "bullmq";
import type { PinoLogger } from "nestjs-pino";
import { RefreshHookError, RefreshLandingProcessor, type LandingRefreshHook } from "@/modules/core/content/content.jobs.module";
import { type RefreshLandingJob, LANDING_REFRESH_QUEUE, SeedContentService } from "@/modules/core/content/content.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const ENTRY = "/v1/admin/content/entries/contact";

describe("Landing CMS (integration)", () => {
  let t: TestApp;
  let queue: Queue<RefreshLandingJob>;

  beforeAll(async () => {
    t = await createTestApp();
    queue = t.app.get(getQueueToken(LANDING_REFRESH_QUEUE));
  });
  beforeEach(async () => {
    await t.reset();
    await t.app.get(SeedContentService).seed();
  });
  afterAll(() => t.app.close());

  async function signedInEditor() {
    const editor = await t.createStaff({ username: "test-editor-1", role: "editor" });
    const browser = await newBrowser(t);
    await browser.signIn("test-editor-1");
    return { editor, browser };
  }

  const withTitle = (en: string, ar: string) => ({ ...localContent.contact, title: { en, ar } });

  describe("seed and public read", () => {
    it("seeds every entry as published version 1, once", async () => {
      expect(await t.app.get(SeedContentService).seed()).toEqual([]);
      const { browser } = await signedInEditor();
      const res = await browser.get("/v1/admin/content/entries").expect(200);
      expect(res.body.data.map((entry: { key: string }) => entry.key)).toEqual(["contact", "legal.privacy", "legal.terms", "legal.refund"]);
      expect(res.body.data[0]).toMatchObject({ draftVersion: 1, publishedVersion: 1, hasUnpublishedChanges: false, draftUpdatedByName: null });
    });

    it("lists only the entries that still exist", async () => {
      // The home page's words left the CMS (2026-12-20); a row from before stays stored, unlisted.
      await t.prisma.contentEntry.create({ data: { key: "landing", draft: {}, draftUpdatedAt: t.clock.now() } });
      const { browser } = await signedInEditor();
      const res = await browser.get("/v1/admin/content/entries").expect(200);
      expect(res.body.data.map((entry: { key: string }) => entry.key)).toEqual(["contact", "legal.privacy", "legal.terms", "legal.refund"]);
      await browser.get("/v1/admin/content/entries/landing").expect(404);
    });

    it("serves the published content without signing in", async () => {
      const res = await t.http().get("/v1/content/published").expect(200);
      expect(res.body.data).toEqual(localContent);
    });

    it("refuses the public read until every entry is published", async () => {
      await t.prisma.contentEntry.delete({ where: { key: "legal.terms" } });
      const res = await t.http().get("/v1/content/published").expect(404);
      expect(res.body.errorCode).toBe("not_found");
    });
  });

  describe("drafts", () => {
    it("saves a draft without changing what is published", async () => {
      const { browser } = await signedInEditor();
      const res = await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New headline", "") }).expect(200);
      expect(res.body.data).toMatchObject({ draftVersion: 2, publishedVersion: 1, hasUnpublishedChanges: true, draftUpdatedByName: "Test test-editor-1" });
      expect(res.body.data.draft.title).toEqual({ en: "New headline", ar: "" });

      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.contact.title).toEqual(localContent.contact.title);
    });

    it("refuses a save based on an older draft", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("First", "أول") }).expect(200);
      const stale = await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("Second", "ثانٍ") });
      expect(stale.status).toBe(409);
      expect(stale.body.errorCode).toBe("content_draft_conflict");
    });

    it("refuses content that does not match the schema, naming each field", async () => {
      const { browser } = await signedInEditor();
      const res = await browser.put(`${ENTRY}/draft`, {
        baseVersion: 1,
        content: { ...withTitle("x".repeat(121), "ok"), extra: 1, channels: [{ label: { en: "a", ar: "b" }, value: { en: "x".repeat(201), ar: "ب" } }] },
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe("validation_failed");
      expect(res.body.details).toEqual(
        expect.arrayContaining([
          { field: "title.en", rule: "tooLong" },
          { field: "extra", rule: "unknownField" },
          { field: "channels.0.value.en", rule: "tooLong" },
        ]),
      );
    });

    it("answers 404 for an unknown entry", async () => {
      const { browser } = await signedInEditor();
      await browser.get("/v1/admin/content/entries/blog").expect(404);
      await browser.put("/v1/admin/content/entries/blog/draft", { baseVersion: 1, content: {} }).expect(404);
    });
  });

  describe("publish", () => {
    it("refuses empty fields, naming them", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New headline", "") }).expect(200);
      const res = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 });
      expect(res.status).toBe(400);
      expect(res.body.details).toEqual([{ field: "title.ar", rule: "required" }]);
    });

    it("publishes a new version, shows it publicly and queues one landing refresh for publishes close together", async () => {
      const { editor, browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New headline", "عنوان جديد") }).expect(200);

      const res = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);
      expect(res.body.data.entry).toMatchObject({ publishedVersion: 2, hasUnpublishedChanges: false });
      expect(res.body.data.refresh).toMatchObject({ status: "queued", requestedByName: "Test test-editor-1" });

      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.contact.title).toEqual({ en: "New headline", ar: "عنوان جديد" });

      const version = await t.prisma.contentVersion.findUniqueOrThrow({ where: { entryKey_version: { entryKey: "contact", version: 2 } } });
      expect(version.publishedById).toBe(editor.id);

      const audit = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "content.published", targetId: "contact", actorId: editor.id } });
      expect(audit).toMatchObject({ actorType: "staff", before: { publishedVersion: 1 }, after: { publishedVersion: 2 }, requestId: res.headers["x-request-id"] });

      const job = await queue.getJob(res.body.data.refresh.id);
      expect(job?.data).toEqual({ refreshId: res.body.data.refresh.id, requestId: expect.any(String) });

      // A second publish while that refresh is still queued joins it.
      await browser.put("/v1/admin/content/entries/legal.privacy/draft", { baseVersion: 1, content: { ...localContent["legal.privacy"], intro: { en: "A new introduction.", ar: "مقدمة جديدة." } } }).expect(200);
      const second = await browser.post("/v1/admin/content/entries/legal.privacy/publish", { draftVersion: 2 }).expect(201);
      expect(second.body.data.refresh.id).toBe(res.body.data.refresh.id);
      expect(await t.prisma.landingRefresh.count()).toBe(1);
    });

    it("refuses a stale draft version and a draft with nothing new", async () => {
      const { browser } = await signedInEditor();
      const nothing = await browser.post(`${ENTRY}/publish`, { draftVersion: 1 });
      expect(nothing.status).toBe(409);
      expect(nothing.body.errorCode).toBe("content_no_changes");

      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New", "جديد") }).expect(200);
      const stale = await browser.post(`${ENTRY}/publish`, { draftVersion: 1 });
      expect(stale.status).toBe(409);
      expect(stale.body.errorCode).toBe("content_draft_conflict");
    });
  });

  describe("rollback", () => {
    it("publishes a copy of an older version as a new version and resets the draft", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New", "جديد") }).expect(200);
      await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);

      const res = await browser.post(`${ENTRY}/versions/1/rollback`).expect(201);
      expect(res.body.data.entry).toMatchObject({ publishedVersion: 3, draftVersion: 3, hasUnpublishedChanges: false });
      expect(res.body.data.entry.draft).toEqual(localContent.contact);

      const versions = await browser.get(`${ENTRY}/versions`).expect(200);
      expect(versions.body.data.map((v: { version: number; rolledBackFrom: number | null; live: boolean }) => [v.version, v.rolledBackFrom, v.live])).toEqual([
        [3, 1, true],
        [2, null, false],
        [1, null, false],
      ]);
      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.contact).toEqual(localContent.contact);
    });

    it("refuses the live version and unknown versions", async () => {
      const { browser } = await signedInEditor();
      const live = await browser.post(`${ENTRY}/versions/1/rollback`);
      expect(live.status).toBe(409);
      expect(live.body.errorCode).toBe("content_no_changes");
      await browser.post(`${ENTRY}/versions/9/rollback`).expect(404);
    });
  });

  describe("refreshes", () => {
    it("lists refreshes and retries only a failed one", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("New", "جديد") }).expect(200);
      const { body } = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);
      const refreshId = body.data.refresh.id;

      const notFailed = await browser.post(`/v1/admin/content/refreshes/${refreshId}/retry`);
      expect(notFailed.status).toBe(409);
      expect(notFailed.body.errorCode).toBe("content_refresh_not_failed");

      await t.prisma.landingRefresh.update({ where: { id: refreshId }, data: { status: "failed", attempts: 5, errorCode: "hook_timeout" } });
      const retried = await browser.post(`/v1/admin/content/refreshes/${refreshId}/retry`).expect(200);
      expect(retried.body.data).toMatchObject({ id: refreshId, status: "queued", attempts: 0, errorCode: null });
      expect((await queue.getJobs(["waiting"])).filter((job) => job.data.refreshId === refreshId)).toHaveLength(2);

      const list = await browser.get("/v1/admin/content/refreshes").expect(200);
      expect(list.body.data).toHaveLength(1);
      await browser.post("/v1/admin/content/refreshes/00000000-0000-4000-8000-000000000000/retry").expect(404);
    });
  });

  describe("permissions", () => {
    it("refuses every staff route when signed out, and writes without the CSRF token", async () => {
      const http = t.http();
      await http.get("/v1/admin/content/entries").expect(401);
      await t.http().get(ENTRY).expect(401);
      await t.http().get(`${ENTRY}/versions`).expect(401);
      await t.http().get("/v1/admin/content/refreshes").expect(401);

      const { browser } = await signedInEditor();
      // Signed in, but no CSRF cookie and header.
      const noCsrf = await t.http().put(`${ENTRY}/draft`).set("Cookie", browser.sessionCookie()!).send({ baseVersion: 1, content: {} });
      expect(noCsrf.status).toBe(403);
      expect(noCsrf.body.errorCode).toBe("csrf_invalid");
    });

    it("lets an admin edit too", async () => {
      await t.createStaff({ username: "test-admin-1", role: "admin" });
      const browser = await newBrowser(t);
      await browser.signIn("test-admin-1");
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withTitle("By admin", "من المسؤول") }).expect(200);
    });
  });
});

describe("Landing refresh job (integration)", () => {
  let t: TestApp;
  const HOOK_URL = "http://landing.test/api/revalidate?token=secret-token-1";
  const logs: unknown[] = [];
  const logger = Object.fromEntries(
    ["setContext", "info", "warn", "error", "debug"].map((level) => [level, (...args: unknown[]) => logs.push(args)]),
  ) as unknown as PinoLogger;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    logs.length = 0;
  });
  afterAll(() => t.app.close());

  function processorWith(hook: Partial<LandingRefreshHook>) {
    return new RefreshLandingProcessor(t.prisma, { configured: true, trigger: async () => {}, ...hook } as LandingRefreshHook, t.clock, logger);
  }
  const job = (refreshId: string, attemptsMade = 0) => ({ id: "job-1", data: { refreshId, requestId: "test-request-1" }, attemptsMade, opts: { attempts: 3 } }) as unknown as Job<RefreshLandingJob>;
  const newRefresh = () => t.prisma.landingRefresh.create({ data: { requestedAt: t.clock.now() } });

  it("calls the hook once and marks the refresh succeeded; running it again does nothing", async () => {
    const refresh = await newRefresh();
    let calls = 0;
    const processor = processorWith({ trigger: async () => void (calls += 1) });
    await processor.process(job(refresh.id));
    await processor.process(job(refresh.id));
    expect(calls).toBe(1);
    expect(await t.prisma.landingRefresh.findUniqueOrThrow({ where: { id: refresh.id } })).toMatchObject({ status: "succeeded", attempts: 1, errorCode: null });
  });

  it("marks the refresh skipped when no hook is configured", async () => {
    const refresh = await newRefresh();
    await processorWith({ configured: false }).process(job(refresh.id));
    expect((await t.prisma.landingRefresh.findUniqueOrThrow({ where: { id: refresh.id } })).status).toBe("skipped");
  });

  it("keeps it queued while retries remain, then marks it failed with the reason", async () => {
    const refresh = await newRefresh();
    const processor = processorWith({
      trigger: async () => {
        throw new RefreshHookError("hook_status_500");
      },
    });

    await expect(processor.process(job(refresh.id, 0))).rejects.toThrow(RefreshHookError);
    expect(await t.prisma.landingRefresh.findUniqueOrThrow({ where: { id: refresh.id } })).toMatchObject({ status: "queued", errorCode: "hook_status_500", attempts: 1 });

    await expect(processor.process(job(refresh.id, 2))).rejects.toThrow(RefreshHookError);
    expect(await t.prisma.landingRefresh.findUniqueOrThrow({ where: { id: refresh.id } })).toMatchObject({ status: "failed", errorCode: "hook_status_500", attempts: 2 });
  });

  it("never logs the hook URL, which is a secret", async () => {
    const refresh = await newRefresh();
    await processorWith({}).process(job(refresh.id));
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain(HOOK_URL);
    expect(JSON.stringify(logs)).not.toContain("secret-token");
  });
});

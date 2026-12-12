import { getQueueToken } from "@nestjs/bullmq";
import { localContent } from "@orvia/content";
import type { Job, Queue } from "bullmq";
import type { PinoLogger } from "nestjs-pino";
import { DeployHookError, DeployLandingProcessor, type LandingDeployHook } from "../../src/modules/admin/content/content.jobs.module";
import { type DeployLandingJob, LANDING_DEPLOY_QUEUE, SeedContentService } from "../../src/modules/admin/content/content.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const ENTRY = "/v1/admin/content/entries/landing";

describe("Landing CMS (integration)", () => {
  let t: TestApp;
  let queue: Queue<DeployLandingJob>;

  beforeAll(async () => {
    t = await createTestApp();
    queue = t.app.get(getQueueToken(LANDING_DEPLOY_QUEUE));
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

  const withHeadline = (en: string, ar: string) => ({
    ...localContent.landing,
    hero: { ...localContent.landing.hero, headline: { en, ar } },
  });

  describe("seed and public read", () => {
    it("seeds every entry as published version 1, once", async () => {
      expect(await t.app.get(SeedContentService).seed()).toEqual([]);
      const { browser } = await signedInEditor();
      const res = await browser.get("/v1/admin/content/entries").expect(200);
      expect(res.body.data.map((entry: { key: string }) => entry.key)).toEqual(["landing", "contact", "legal.privacy", "legal.terms"]);
      expect(res.body.data[0]).toMatchObject({ draftVersion: 1, publishedVersion: 1, hasUnpublishedChanges: false, draftUpdatedByName: null });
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
      const res = await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New headline", "") }).expect(200);
      expect(res.body.data).toMatchObject({ draftVersion: 2, publishedVersion: 1, hasUnpublishedChanges: true, draftUpdatedByName: "Test test-editor-1" });
      expect(res.body.data.draft.hero.headline).toEqual({ en: "New headline", ar: "" });

      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.landing.hero.headline).toEqual(localContent.landing.hero.headline);
    });

    it("refuses a save based on an older draft", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("First", "أول") }).expect(200);
      const stale = await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("Second", "ثانٍ") });
      expect(stale.status).toBe(409);
      expect(stale.body.errorCode).toBe("content_draft_conflict");
    });

    it("refuses content that does not match the schema, naming each field", async () => {
      const { browser } = await signedInEditor();
      const res = await browser.put(`${ENTRY}/draft`, {
        baseVersion: 1,
        content: { ...withHeadline("x".repeat(121), "ok"), extra: 1, nav: [{ label: { en: "a", ar: "b" }, href: "javascript:alert(1)" }] },
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe("validation_failed");
      expect(res.body.details).toEqual(
        expect.arrayContaining([
          { field: "hero.headline.en", rule: "tooLong" },
          { field: "extra", rule: "unknownField" },
          { field: "nav.0.href", rule: "invalid" },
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
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New headline", "") }).expect(200);
      const res = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 });
      expect(res.status).toBe(400);
      expect(res.body.details).toEqual([{ field: "hero.headline.ar", rule: "required" }]);
    });

    it("publishes a new version, shows it publicly and queues one landing refresh for publishes close together", async () => {
      const { editor, browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New headline", "عنوان جديد") }).expect(200);

      const res = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);
      expect(res.body.data.entry).toMatchObject({ publishedVersion: 2, hasUnpublishedChanges: false });
      expect(res.body.data.deploy).toMatchObject({ status: "queued", requestedByName: "Test test-editor-1" });

      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.landing.hero.headline).toEqual({ en: "New headline", ar: "عنوان جديد" });

      const version = await t.prisma.contentVersion.findUniqueOrThrow({ where: { entryKey_version: { entryKey: "landing", version: 2 } } });
      expect(version.publishedById).toBe(editor.id);

      const audit = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "content.published", targetId: "landing", actorId: editor.id } });
      expect(audit).toMatchObject({ actorType: "staff", before: { publishedVersion: 1 }, after: { publishedVersion: 2 }, requestId: res.headers["x-request-id"] });

      const job = await queue.getJob(res.body.data.deploy.id);
      expect(job?.data).toEqual({ deployId: res.body.data.deploy.id, requestId: expect.any(String) });

      // A second publish while that deploy is still queued joins it.
      await browser.put("/v1/admin/content/entries/contact/draft", { baseVersion: 1, content: { ...localContent.contact, note: { en: "A new note.", ar: "ملاحظة جديدة." } } }).expect(200);
      const second = await browser.post("/v1/admin/content/entries/contact/publish", { draftVersion: 2 }).expect(201);
      expect(second.body.data.deploy.id).toBe(res.body.data.deploy.id);
      expect(await t.prisma.landingDeploy.count()).toBe(1);
    });

    it("refuses a stale draft version and a draft with nothing new", async () => {
      const { browser } = await signedInEditor();
      const nothing = await browser.post(`${ENTRY}/publish`, { draftVersion: 1 });
      expect(nothing.status).toBe(409);
      expect(nothing.body.errorCode).toBe("content_no_changes");

      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New", "جديد") }).expect(200);
      const stale = await browser.post(`${ENTRY}/publish`, { draftVersion: 1 });
      expect(stale.status).toBe(409);
      expect(stale.body.errorCode).toBe("content_draft_conflict");
    });
  });

  describe("rollback", () => {
    it("publishes a copy of an older version as a new version and resets the draft", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New", "جديد") }).expect(200);
      await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);

      const res = await browser.post(`${ENTRY}/versions/1/rollback`).expect(201);
      expect(res.body.data.entry).toMatchObject({ publishedVersion: 3, draftVersion: 3, hasUnpublishedChanges: false });
      expect(res.body.data.entry.draft).toEqual(localContent.landing);

      const versions = await browser.get(`${ENTRY}/versions`).expect(200);
      expect(versions.body.data.map((v: { version: number; rolledBackFrom: number | null; live: boolean }) => [v.version, v.rolledBackFrom, v.live])).toEqual([
        [3, 1, true],
        [2, null, false],
        [1, null, false],
      ]);
      const published = await t.http().get("/v1/content/published").expect(200);
      expect(published.body.data.landing).toEqual(localContent.landing);
    });

    it("refuses the live version and unknown versions", async () => {
      const { browser } = await signedInEditor();
      const live = await browser.post(`${ENTRY}/versions/1/rollback`);
      expect(live.status).toBe(409);
      expect(live.body.errorCode).toBe("content_no_changes");
      await browser.post(`${ENTRY}/versions/9/rollback`).expect(404);
    });
  });

  describe("deploys", () => {
    it("lists deploys and retries only a failed one", async () => {
      const { browser } = await signedInEditor();
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("New", "جديد") }).expect(200);
      const { body } = await browser.post(`${ENTRY}/publish`, { draftVersion: 2 }).expect(201);
      const deployId = body.data.deploy.id;

      const notFailed = await browser.post(`/v1/admin/content/deploys/${deployId}/retry`);
      expect(notFailed.status).toBe(409);
      expect(notFailed.body.errorCode).toBe("content_deploy_not_failed");

      await t.prisma.landingDeploy.update({ where: { id: deployId }, data: { status: "failed", attempts: 5, errorCode: "hook_timeout" } });
      const retried = await browser.post(`/v1/admin/content/deploys/${deployId}/retry`).expect(200);
      expect(retried.body.data).toMatchObject({ id: deployId, status: "queued", attempts: 0, errorCode: null });
      expect((await queue.getJobs(["waiting"])).filter((job) => job.data.deployId === deployId)).toHaveLength(2);

      const list = await browser.get("/v1/admin/content/deploys").expect(200);
      expect(list.body.data).toHaveLength(1);
      await browser.post("/v1/admin/content/deploys/00000000-0000-4000-8000-000000000000/retry").expect(404);
    });
  });

  describe("permissions", () => {
    it("refuses every staff route when signed out, and writes without the CSRF token", async () => {
      const http = t.http();
      await http.get("/v1/admin/content/entries").expect(401);
      await t.http().get(ENTRY).expect(401);
      await t.http().get(`${ENTRY}/versions`).expect(401);
      await t.http().get("/v1/admin/content/deploys").expect(401);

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
      await browser.put(`${ENTRY}/draft`, { baseVersion: 1, content: withHeadline("By admin", "من المسؤول") }).expect(200);
    });
  });
});

describe("Landing deploy job (integration)", () => {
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

  function processorWith(hook: Partial<LandingDeployHook>) {
    return new DeployLandingProcessor(t.prisma, { configured: true, trigger: async () => {}, ...hook } as LandingDeployHook, t.clock, logger);
  }
  const job = (deployId: string, attemptsMade = 0) => ({ id: "job-1", data: { deployId, requestId: "test-request-1" }, attemptsMade, opts: { attempts: 3 } }) as unknown as Job<DeployLandingJob>;
  const newDeploy = () => t.prisma.landingDeploy.create({ data: { requestedAt: t.clock.now() } });

  it("calls the hook once and marks the deploy succeeded; running it again does nothing", async () => {
    const deploy = await newDeploy();
    let calls = 0;
    const processor = processorWith({ trigger: async () => void (calls += 1) });
    await processor.process(job(deploy.id));
    await processor.process(job(deploy.id));
    expect(calls).toBe(1);
    expect(await t.prisma.landingDeploy.findUniqueOrThrow({ where: { id: deploy.id } })).toMatchObject({ status: "succeeded", attempts: 1, errorCode: null });
  });

  it("marks the deploy skipped when no hook is configured", async () => {
    const deploy = await newDeploy();
    await processorWith({ configured: false }).process(job(deploy.id));
    expect((await t.prisma.landingDeploy.findUniqueOrThrow({ where: { id: deploy.id } })).status).toBe("skipped");
  });

  it("keeps it queued while retries remain, then marks it failed with the reason", async () => {
    const deploy = await newDeploy();
    const processor = processorWith({
      trigger: async () => {
        throw new DeployHookError("hook_status_500");
      },
    });

    await expect(processor.process(job(deploy.id, 0))).rejects.toThrow(DeployHookError);
    expect(await t.prisma.landingDeploy.findUniqueOrThrow({ where: { id: deploy.id } })).toMatchObject({ status: "queued", errorCode: "hook_status_500", attempts: 1 });

    await expect(processor.process(job(deploy.id, 2))).rejects.toThrow(DeployHookError);
    expect(await t.prisma.landingDeploy.findUniqueOrThrow({ where: { id: deploy.id } })).toMatchObject({ status: "failed", errorCode: "hook_status_500", attempts: 2 });
  });

  it("never logs the hook URL, which is a secret", async () => {
    const deploy = await newDeploy();
    await processorWith({}).process(job(deploy.id));
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toContain(HOOK_URL);
    expect(JSON.stringify(logs)).not.toContain("secret-token");
  });
});

import { Controller, HttpCode, Post } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { Public } from "../../src/common/security/public";
import { configureApp } from "../../src/bootstrap/configure-app";

/** A write route that exists only in this test, to reach the global guards. */
@Public()
@Controller("test-probe")
class ProbeController {
  @Post()
  @HttpCode(204)
  write(): void {}
}

/** Smoke test: the real app boots with its middleware, guards and filter. Needs Redis (`pnpm services:up`). */
describe("App (integration)", () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers: [ProbeController] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("serves liveness outside /v1, with security headers and a request id", async () => {
    const res = await request(app.getHttpServer()).get("/health").expect(200);
    expect(res.body).toEqual({ data: { status: "ok" } });
    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("is ready when Postgres and Redis answer", async () => {
    const res = await request(app.getHttpServer()).get("/health/ready").expect(200);
    expect(res.body.data.services).toEqual([
      { name: "database", up: true },
      { name: "redis", up: true },
    ]);
  });

  it("returns the ErrorResponse shape for unknown routes", async () => {
    const res = await request(app.getHttpServer()).get("/v1/nope").expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, errorCode: "not_found", requestId: expect.any(String) });
  });

  // These fail before routing (body parser, URL decoding): they must still get the full shape and a request id.
  it.each([
    ["malformed JSON", () => request(app.getHttpServer()).post("/v1/test-probe").set("content-type", "application/json").send("{bad")],
    ["a badly encoded URL", () => request(app.getHttpServer()).get("/v1/admin/staff/%E0%A4%A")],
  ])("returns a complete ErrorResponse with a request id for %s", async (_, send) => {
    const res = await send().expect(400);
    expect(Object.keys(res.body).sort()).toEqual(["errorCode", "message", "requestId", "statusCode"]);
    expect(res.body.errorCode).toBe("bad_request");
    expect(res.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers["x-request-id"]).toBe(res.body.requestId);
  });

  it("rejects a write without the CSRF header and accepts it with the header", async () => {
    const res = await request(app.getHttpServer()).get("/v1/csrf").expect(204);
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    const token = /^orvia_csrf=([^;]+)/.exec(cookie)?.[1];
    expect(token).toBeDefined();

    const refused = await request(app.getHttpServer()).post("/v1/test-probe").set("Cookie", cookie).expect(403);
    expect(refused.body.errorCode).toBe("csrf_invalid");

    await request(app.getHttpServer())
      .post("/v1/test-probe")
      .set("Cookie", cookie)
      .set("x-csrf-token", token ?? "")
      .expect(204);
  });
});

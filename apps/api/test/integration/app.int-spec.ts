import { Controller, HttpCode, Post } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/bootstrap/configure-app";

/** A write route that exists only in this test, to reach the global guards. */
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
    expect(res.body).toEqual({ status: "ok" });
    expect(res.headers["x-request-id"]).toBeDefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("is ready when Postgres and Redis answer", async () => {
    const res = await request(app.getHttpServer()).get("/health/ready").expect(200);
    expect(res.body.status).toBe("ok");
  });

  it("returns the ErrorResponse shape for unknown routes", async () => {
    const res = await request(app.getHttpServer()).get("/v1/nope").expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, errorCode: "not_found", requestId: expect.any(String) });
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

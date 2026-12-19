import { Writable } from "node:stream";
import pino from "pino";
import { redaction, serializers } from "./logger.module";

/** Redaction test required before auth ships (SETUP.md step 8.6, testing skill). */
describe("log redaction", () => {
  function capture() {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(String(chunk));
        done();
      },
    });
    return { logger: pino({ redact: redaction, serializers }, stream), output: () => lines.join("") };
  }

  it("never writes request headers, query strings, passwords or tokens", () => {
    const { logger, output } = capture();
    const req = {
      id: "req-1",
      method: "POST",
      url: "/v1/admin/auth/staff/login?token=secret-query-token",
      headers: { cookie: "orvistra_staff_session=secret-session", authorization: "Bearer secret-bearer", "x-csrf-token": "secret-csrf" },
    };

    logger.info({ req, body: { password: "secret-password" }, staff: { passwordHash: "secret-hash" } }, "login");
    logger.info({ result: { generatedPassword: "secret-generated", token: "secret-token" } }, "created");

    const text = output();
    expect(text).toContain('"path":"/v1/admin/auth/staff/login"');
    expect(text).not.toMatch(/secret-/);
  });
});

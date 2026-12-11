import type { ArgumentsHost } from "@nestjs/common";
import type { PinoLogger } from "nestjs-pino";
import { AllExceptionsFilter } from "./all-exceptions.filter";
import { ErrorEvents } from "./errors.events";

function run(exception: unknown) {
  const logger = { setContext: jest.fn(), error: jest.fn() };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn(), headersSent: false };
  const host = {
    switchToHttp: () => ({ getRequest: () => ({ id: "req-1", path: "/v1/admin/auth/staff/me", headers: {} }), getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter(logger as unknown as PinoLogger).catch(exception, host);
  return { logger, res };
}

describe("AllExceptionsFilter", () => {
  it("answers 503 service_unavailable when Redis is down, and logs which dependency", () => {
    const { logger, res } = run(Object.assign(new Error("max retries"), { name: "MaxRetriesPerRequestError" }));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 503,
      errorCode: "service_unavailable",
      message: "Service unavailable",
      requestId: "req-1",
    });
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ event: ErrorEvents.dependencyUnavailable, dependency: "redis" }),
      "Dependency unavailable",
    );
  });

  it("answers 503 when the database refuses the connection", () => {
    const { res } = run(Object.assign(new Error("refused"), { name: "PrismaClientKnownRequestError", code: "ECONNREFUSED" }));
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it("still answers 500 internal_error for a plain bug", () => {
    const { logger, res } = run(new TypeError("x is undefined"));
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ errorCode: "internal_error" }));
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ event: ErrorEvents.unhandledError }), "Unhandled error");
  });
});

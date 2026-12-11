import { type CallHandler, type ExecutionContext, StreamableFile } from "@nestjs/common";
import { lastValueFrom, of } from "rxjs";
import { DataEnvelopeInterceptor } from "./data-envelope.interceptor";

const http = { getType: () => "http" } as ExecutionContext;
const run = (body: unknown, context = http) =>
  lastValueFrom(new DataEnvelopeInterceptor().intercept(context, { handle: () => of(body) } as CallHandler));

describe("DataEnvelopeInterceptor", () => {
  it.each([
    ["an object", { id: "1" }],
    ["a list", [{ id: "1" }]],
    ["an empty list", []],
    ["null", null],
    ["a string", "ok"],
  ])("wraps %s as { data }", async (_, body) => {
    await expect(run(body)).resolves.toEqual({ data: body });
  });

  it("leaves a 204 (no return value) empty", async () => {
    await expect(run(undefined)).resolves.toBeUndefined();
  });

  it("passes files through", async () => {
    const file = new StreamableFile(Buffer.from("x"));
    await expect(run(file)).resolves.toBe(file);
  });

  it("ignores non-HTTP contexts", async () => {
    await expect(run({ id: "1" }, { getType: () => "rpc" } as ExecutionContext)).resolves.toEqual({ id: "1" });
  });
});

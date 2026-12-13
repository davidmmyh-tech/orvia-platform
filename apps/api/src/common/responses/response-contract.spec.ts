import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { OpenAPIObject } from "@nestjs/swagger";
import { AppModule } from "../../app.module";
import { buildOpenApiDocument, configureApp } from "../../bootstrap/configure-app";

type Schema = { $ref?: string; type?: string; format?: string; required?: string[]; properties?: Record<string, unknown> };
type Responses = Record<string, { content?: Record<string, { schema?: Schema }> }>;

/**
 * Guards the response contract for every endpoint, present and future:
 * - a 2xx has no body (204), is `{ data }` (ApiDataResponse / ApiDataListResponse), or is a file
 *   download (a binary body in a non-JSON type, sent as a StreamableFile, which is not wrapped), or
 *   a stream of server-sent events (`text/event-stream` only, written to the response);
 * - a 4xx or 5xx is ErrorResponse.
 * Runtime matches it: DataEnvelopeInterceptor wraps successes, AllExceptionsFilter shapes errors.
 * Builds the document the same way as openapi.json; no database or Redis is contacted.
 */
describe("Response contract", () => {
  let document: OpenAPIObject;

  beforeAll(async () => {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false, abortOnError: false });
    configureApp(app);
    document = buildOpenApiDocument(app);
    await app.close();
  });

  const operations = () =>
    Object.entries(document.paths).flatMap(([path, item]) =>
      (["get", "post", "put", "patch", "delete"] as const)
        .filter((method) => item[method])
        .map((method) => ({ name: `${method.toUpperCase()} ${path}`, responses: item[method]!.responses as Responses })),
    );

  const schemaOf = (response: Responses[string]) => response.content?.["application/json"]?.schema;

  it("finds the endpoints", () => {
    expect(operations().length).toBeGreaterThan(5);
  });

  it("documents a success response for every endpoint", () => {
    const missing = operations().filter(({ responses }) => !Object.keys(responses).some((status) => status.startsWith("2")));
    expect(missing.map((op) => op.name)).toEqual([]);
  });

  it("documents every 2xx as empty or { data }", () => {
    const wrong = operations().flatMap(({ name, responses }) =>
      Object.entries(responses)
        .filter(([status]) => status.startsWith("2"))
        .filter(([status, response]) => {
          const schema = schemaOf(response);
          if (status === "204") return schema !== undefined;
          const file = Object.entries(response.content ?? {}).some(([type, media]) => type !== "application/json" && media.schema?.format === "binary");
          if (file) return false;
          const stream = Object.keys(response.content ?? {}).join() === "text/event-stream";
          if (stream) return false;
          return !(schema?.type === "object" && schema.required?.includes("data") && schema.properties?.data);
        })
        .map(([status]) => `${name} ${status}`),
    );
    expect(wrong).toEqual([]);
  });

  it("documents every 4xx and 5xx as ErrorResponse", () => {
    const wrong = operations().flatMap(({ name, responses }) =>
      Object.entries(responses)
        .filter(([status]) => /^[45]/.test(status))
        .filter(([, response]) => schemaOf(response)?.$ref !== "#/components/schemas/ErrorResponse")
        .map(([status]) => `${name} ${status}`),
    );
    expect(wrong).toEqual([]);
  });
});

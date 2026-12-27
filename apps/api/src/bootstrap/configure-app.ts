import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import { json, type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { AppConfig } from "@/config/app-config";
import { RealtimeAdapter } from "@/infra/realtime/realtime-adapter";
import { ErrorResponse } from "@/common/errors/error-response";
import { createValidationPipe } from "@/common/errors/validation";
import { requestIdMiddleware } from "@/common/responses/request-id.middleware";
import { CSRF_HEADER, csrfCookieMiddleware } from "@/common/security/csrf";
import { INTERNAL_KEY_HEADER, INTERNAL_KEY_SCHEME } from "@/common/security/internal-key";
import { isAdminPath } from "@/common/security/route-groups";

/** Routes outside the /v1 prefix. */
const UNVERSIONED = ["health", "health/ready"];

const IMPORT_PATH = /^\/v1\/workspaces\/[^/]+\/catalog\/import(?:\/check)?$/;

/** Shared by main.ts, the OpenAPI script and e2e tests, so they all see the same app. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(AppConfig);

  app.set("trust proxy", config.get("TRUST_PROXY"));
  app.disable("x-powered-by");
  // First, so every response (even a malformed-JSON 400) carries a request id.
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cookieParser());
  app.use(csrfCookieMiddleware({ secure: !config.isLocal, domain: config.get("COOKIE_DOMAIN") }));
  // An import sends a file's rows: more than a body's usual 100 kB, on its own routes only.
  const importBody = json({ limit: "6mb" });
  app.use((req: Request, res: Response, next: NextFunction) => (IMPORT_PATH.test(req.path) ? importBody(req, res, next) : next()));
  // Each route group has its own origins: /v1/admin/* only the admin app (ADMIN_ORIGINS).
  // An empty list allows any origin, only possible locally (env.ts).
  const allOrigins = config.get("CORS_ORIGINS");
  const adminOrigins = config.get("ADMIN_ORIGINS");
  const originsFor = (path: string) => (path.startsWith("/v1/admin/") ? adminOrigins : allOrigins);
  app.enableCors((req: { url?: string }, callback) => {
    const origins = originsFor(req.url ?? "");
    callback(null, {
      origin: origins.length === 0 ? true : origins,
      credentials: true,
      allowedHeaders: ["content-type", CSRF_HEADER, "x-request-id"],
      exposedHeaders: ["x-request-id", "content-disposition"],
    });
  });
  // The live connection (realtime.md): its path and origins. main.ts adds Redis between the API's copies.
  app.useWebSocketAdapter(new RealtimeAdapter(app));
  app.setGlobalPrefix("v1", { exclude: UNVERSIONED });
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

/** Both apps call it before their first write. */
const SHARED_PATHS = new Set(["/v1/csrf", "/v1/flags"]);

/**
 * The full spec split by route group, for two Swagger UIs: /docs/admin (staff routes) and
 * /docs (everything else). openapi.json and @orvistra/api-client keep the full spec.
 */
export function splitOpenApiDocument(document: OpenAPIObject): { admin: OpenAPIObject; rest: OpenAPIObject } {
  const pick = (keep: (path: string) => boolean): OpenAPIObject => ({
    ...document,
    paths: Object.fromEntries(Object.entries(document.paths).filter(([path]) => keep(path) || SHARED_PATHS.has(path))),
  });
  return {
    admin: { ...pick(isAdminPath), info: { ...document.info, title: "Orvistra API: admin" } },
    rest: pick((path) => !isAdminPath(path)),
  };
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const document = new DocumentBuilder()
    .setTitle("Orvistra API")
    .setVersion("1")
    // Each scheme is named after its cookie, as @ApiCookieAuth(<cookie>) refers to it.
    .addCookieAuth("orvistra_staff_session", { type: "apiKey", in: "cookie" }, "orvistra_staff_session")
    .addCookieAuth("orvistra_customer_session", { type: "apiKey", in: "cookie" }, "orvistra_customer_session")
    // /v1/storefront/*: the sites app's key, never a browser's.
    .addApiKey({ type: "apiKey", in: "header", name: INTERNAL_KEY_HEADER }, INTERNAL_KEY_SCHEME)
    .build();
  return SwaggerModule.createDocument(app, document, {
    extraModels: [ErrorResponse],
    operationIdFactory: (controllerKey, methodKey) => `${controllerKey}_${methodKey}`,
  });
}

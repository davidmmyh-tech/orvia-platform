import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppConfig } from "../config/app-config";
import { ErrorResponse } from "../common/errors/error-response";
import { createValidationPipe } from "../common/errors/validation";
import { requestIdMiddleware } from "../common/responses/request-id.middleware";
import { CSRF_HEADER, csrfCookieMiddleware } from "../common/security/csrf";

/** Routes outside the /v1 prefix. */
const UNVERSIONED = ["health", "health/ready"];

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
  app.enableCors({
    origin: config.isLocal && config.get("CORS_ORIGINS").length === 0 ? true : config.get("CORS_ORIGINS"),
    credentials: true,
    allowedHeaders: ["content-type", CSRF_HEADER, "x-request-id"],
    exposedHeaders: ["x-request-id"],
  });
  app.setGlobalPrefix("v1", { exclude: UNVERSIONED });
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const document = new DocumentBuilder()
    .setTitle("Orvia API")
    .setVersion("1")
    .addCookieAuth("orvia_session")
    .build();
  return SwaggerModule.createDocument(app, document, {
    extraModels: [ErrorResponse],
    operationIdFactory: (controllerKey, methodKey) => `${controllerKey}_${methodKey}`,
  });
}

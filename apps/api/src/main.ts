// First: tracing must be on before the modules below load what it instruments.
import "./bootstrap/api-process";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { buildOpenApiDocument, configureApp, splitOpenApiDocument } from "./bootstrap/configure-app";
import type { Redis } from "ioredis";
import { AppConfig } from "./config/app-config";
import { RealtimeAdapter } from "./infra/realtime/realtime-adapter";
import { REDIS } from "./infra/redis/redis.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, rawBody: true });
  app.useLogger(app.get(Logger));
  configureApp(app);
  // The live connection's sockets reach each other across the API's copies through Redis (realtime.md).
  app.useWebSocketAdapter(new RealtimeAdapter(app, app.get<Redis>(REDIS)));

  const config = app.get(AppConfig);
  // Explicit flag, never NODE_ENV: staging may run with NODE_ENV=production (SETUP.md step 6c).
  if (config.get("SWAGGER_ENABLED")) {
    // Two UIs: staff routes at /docs/admin, everything else at /docs.
    const { admin, rest } = splitOpenApiDocument(buildOpenApiDocument(app));
    SwaggerModule.setup("docs/admin", app, admin);
    SwaggerModule.setup("docs", app, rest);
  }

  await app.listen(config.get("PORT"));
}

void bootstrap();

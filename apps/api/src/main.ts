import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { buildOpenApiDocument, configureApp } from "./bootstrap/configure-app";
import { AppConfig } from "./config/app-config";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);

  const config = app.get(AppConfig);
  // Explicit flag, never NODE_ENV: staging may run with NODE_ENV=production (SETUP.md step 6c).
  if (config.get("SWAGGER_ENABLED")) {
    SwaggerModule.setup("docs", app, buildOpenApiDocument(app));
  }

  await app.listen(config.get("PORT"));
}

void bootstrap();

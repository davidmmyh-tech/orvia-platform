// First: tracing must be on before the modules below load what it instruments.
import "./bootstrap/worker-process";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";
import { WorkerModule } from "./worker.module";

/** Separate process from the API, same code (SETUP.md step 0.7). */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  app.get(Logger).log("Worker started");
}

void bootstrap();

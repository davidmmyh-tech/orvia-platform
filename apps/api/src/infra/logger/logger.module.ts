import type { IncomingMessage } from "node:http";
import { Global, Module } from "@nestjs/common";
import pino from "pino";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";
import { requestIdOf, REQUEST_ID_HEADER } from "@/common/responses/request-id.middleware";
import { AppConfig } from "@/config/app-config";
import { traceLogFields } from "@/infra/telemetry/trace-context";
import { RecentLogBuffer } from "./recent-logs";

/** The lines of this process, for the admin's logs view. Read by the monitoring module. */
export const RECENT_LOGS = Symbol("RECENT_LOGS");
export const LOG_BUFFER_SIZE = 500;
export const recentLogs = new RecentLogBuffer(LOG_BUFFER_SIZE);

/** Exact paths only. "*.field" matches one level deep, so keep secrets out of logged objects. */
export const redaction = {
  paths: [
    "req.headers.authorization",
    "req.headers.cookie",
    'req.headers["x-csrf-token"]',
    'res.headers["set-cookie"]',
    "*.password",
    "*.passwordHash",
    "*.generatedPassword",
    "*.token",
    "*.accessToken",
    "*.refreshToken",
    "*.apiKey",
    "*.cardNumber",
    "*.cvv",
  ],
  censor: "[REDACTED]",
};

export const serializers = {
  // Log the path only. Query strings can carry tokens and emails. Headers are never logged.
  req: (req: IncomingMessage & { id?: string }) => ({
    id: req.id,
    method: req.method,
    path: req.url?.split("?")[0],
  }),
  res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
};

/** Setup from SETUP.md step 8.3. Rules for log calls: backend-logging skill. */
@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: async (config: AppConfig) => {
        // pino-pretty is a dev dependency: never ask for it in the production image (NODE_ENV=production).
        const pretty = config.isLocal && config.get("NODE_ENV") === "development";
        // Every line goes to stdout (or pino-pretty locally) and to the in-memory buffer, at every level the logger emits.
        const prettyStream = pretty ? (await import("pino-pretty")).build({ singleLine: true }) : process.stdout;
        const stream = pino.multistream([
          { level: "trace", stream: prettyStream },
          { level: "trace", stream: recentLogs },
        ]);
        return {
          pinoHttp: {
            level: config.get("LOG_LEVEL") ?? (config.isLocal ? "debug" : "info"),
            genReqId: (req, res) => {
              // Normally already set by requestIdMiddleware; this covers apps built without it.
              const id = requestIdOf(req);
              res.setHeader(REQUEST_ID_HEADER, id);
              return id;
            },
            redact: redaction,
            serializers,
            // Every line written inside a traced request or job carries its trace (docs/architecture.md, Telemetry).
            mixin: traceLogFields,
            autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false },
            stream,
          },
        };
      },
    }),
  ],
})
export class LoggerModule {}

/** Makes the recent-log buffer injectable (token RECENT_LOGS). Read by the monitoring module only. */
@Global()
@Module({ providers: [{ provide: RECENT_LOGS, useValue: recentLogs }], exports: [RECENT_LOGS] })
export class RecentLogsModule {}

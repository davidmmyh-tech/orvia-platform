import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { Module } from "@nestjs/common";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";
import { AppConfig } from "../../config/app-config";

/** A client-sent x-request-id is kept only if it is short and safe to log. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Setup from SETUP.md step 8.3. Rules for log calls: backend-logging skill. */
@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => {
        const pretty = config.isLocal && config.get("NODE_ENV") !== "test";
        return {
          pinoHttp: {
            level: config.get("LOG_LEVEL") ?? (config.isLocal ? "debug" : "info"),
            genReqId: (req, res) => {
              const sent = req.headers["x-request-id"];
              const id = typeof sent === "string" && SAFE_REQUEST_ID.test(sent) ? sent : randomUUID();
              res.setHeader("x-request-id", id);
              return id;
            },
            // Exact paths only. "*.field" matches one level deep, so keep secrets out of logged objects.
            redact: {
              paths: [
                "req.headers.authorization",
                "req.headers.cookie",
                'req.headers["x-csrf-token"]',
                'res.headers["set-cookie"]',
                "*.password",
                "*.token",
                "*.accessToken",
                "*.refreshToken",
                "*.apiKey",
                "*.cardNumber",
                "*.cvv",
              ],
              censor: "[REDACTED]",
            },
            serializers: {
              // Log the path only. Query strings can carry tokens and emails.
              req: (req: IncomingMessage & { id?: string }) => ({
                id: req.id,
                method: req.method,
                path: req.url?.split("?")[0],
              }),
              res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
            },
            autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false },
            transport: pretty ? { target: "pino-pretty", options: { singleLine: true } } : undefined,
          },
        };
      },
    }),
  ],
})
export class LoggerModule {}

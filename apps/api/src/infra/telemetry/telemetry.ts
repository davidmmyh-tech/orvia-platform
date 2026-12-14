import { context, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler, TracerProvider } from "@opentelemetry/sdk-trace";
import { config as loadEnvFile } from "dotenv";
import type { ProcessName } from "@/infra/process/process-name";
import { WorkOnlySampler } from "./sampler";
import { ScrubbingSpanProcessor } from "./scrub";
import { telemetrySettings } from "./settings";

let provider: TracerProvider | null = null;

/**
 * Starts tracing, when an endpoint is set (docs/architecture.md, Telemetry). Must run before any
 * other module loads: the instrumentations patch `http`, `fetch`, `pg` and `ioredis` as they are
 * first required. Traced without code in the modules: incoming requests, Postgres queries, Redis
 * commands and outgoing HTTP. A request's span is named after its route by TraceRouteInterceptor.
 * Spans leave as OTLP; who receives them is only the endpoint.
 */
export function startTelemetry(name: ProcessName): void {
  // The app's config reads the same .env later; tracing cannot wait for it.
  loadEnvFile({ quiet: true });
  const settings = telemetrySettings(process.env);
  if (!settings || provider) return;

  provider = new TracerProvider({
    resource: resourceFromAttributes({ "service.name": name, "deployment.environment.name": settings.environment }),
    // A request traced upstream stays traced; a new one is traced at the set ratio.
    sampler: new ParentBasedSampler({ root: new WorkOnlySampler(new TraceIdRatioBasedSampler(settings.sampleRatio)) }),
    spanProcessors: [new ScrubbingSpanProcessor(new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: settings.endpoint, headers: settings.headers }) }))],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);

  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      // Health checks are polled: tracing them would only bury the real requests.
      new HttpInstrumentation({ ignoreIncomingRequestHook: (request) => request.url?.startsWith("/health") ?? false }),
      // `fetch`, which the adapters of outside services use. Only inside a request or a job.
      new UndiciInstrumentation({ requireParentforSpans: true }),
      // Statements as Prisma sends them, with placeholders: values are never recorded.
      new PgInstrumentation({ enhancedDatabaseReporting: false, requireParentSpan: true }),
      // The command's name only: keys hold session ids and email hashes.
      new IORedisInstrumentation({ dbStatementSerializer: (command) => command, requireParentSpan: true }),
    ],
  });
}

/** Sends what is still buffered. Called on shutdown; spans are also sent every few seconds. */
export async function stopTelemetry(): Promise<void> {
  const current = provider;
  provider = null;
  await current?.shutdown().catch(() => undefined);
}

/** Whether tracing was started in this process. */
export function telemetryStarted(): boolean {
  return provider !== null;
}

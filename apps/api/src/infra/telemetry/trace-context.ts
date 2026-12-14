import { SpanStatusCode, trace } from "@opentelemetry/api";

/**
 * Helpers the rest of the code may call. They use only the OpenTelemetry API, which does nothing
 * when telemetry is off, so callers never check whether it is on.
 */

/** `{ traceId }` of the span this code runs in, for a log line; empty outside a trace. */
export function traceLogFields(): { traceId?: string } {
  const context = trace.getActiveSpan()?.spanContext();
  return context ? { traceId: context.traceId } : {};
}

/** Marks the current span as failed and attaches the error with its stack. */
export function recordSpanError(error: unknown): void {
  const span = trace.getActiveSpan();
  if (!span) return;
  span.recordException(error instanceof Error ? error : new Error(String(error)));
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/**
 * Names the current request's span after its route, `GET /v1/packages/:id`, so traces group by
 * route. The route pattern, never the address: ids and tokens stay out of span names.
 */
export function nameSpanForRoute(method: string, route: string | undefined): void {
  const span = trace.getActiveSpan();
  // A request no route matched arrives with a catch-all pattern: it keeps the plain method name.
  if (!span || !route?.startsWith("/")) return;
  span.updateName(`${method} ${route}`);
  span.setAttribute("http.route", route);
}

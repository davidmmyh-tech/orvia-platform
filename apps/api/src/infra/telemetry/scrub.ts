import type { Context } from "@opentelemetry/api";
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace";

/** Span attributes that hold an address. Query strings can carry tokens and emails, as in the logs. */
const ADDRESS_ATTRIBUTES = ["url.full", "http.url", "http.target", "url.path"];
/** Attributes dropped whole. */
const DROPPED_ATTRIBUTES = ["url.query"];

/** The address without its query string or fragment. */
export function withoutQuery(value: string): string {
  const cut = value.search(/[?#]/);
  return cut === -1 ? value : value.slice(0, cut);
}

/** Removes query strings from a finished span's attributes, in place. */
export function scrubAttributes(attributes: Record<string, unknown>): void {
  for (const key of ADDRESS_ATTRIBUTES) {
    const value = attributes[key];
    if (typeof value === "string") attributes[key] = withoutQuery(value);
  }
  for (const key of DROPPED_ATTRIBUTES) delete attributes[key];
}

/**
 * Sits in front of the exporting processor: every span is scrubbed before it can leave the process,
 * whichever instrumentation wrote it (the logging rules apply to traces: backend-logging skill).
 */
export class ScrubbingSpanProcessor implements SpanProcessor {
  constructor(private readonly next: SpanProcessor) {}

  onStart(span: Span, parentContext: Context): void {
    this.next.onStart(span, parentContext);
  }

  onEnd(span: ReadableSpan): void {
    scrubAttributes(span.attributes as Record<string, unknown>);
    this.next.onEnd(span);
  }

  forceFlush(): Promise<void> {
    return this.next.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.next.shutdown();
  }
}

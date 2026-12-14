import type { Attributes, Context, Link, SpanKind } from "@opentelemetry/api";
import { type Sampler, SamplingDecision, type SamplingResult } from "@opentelemetry/sdk-trace";

/**
 * The queue's own upkeep, which it does for every queue every few seconds whether or not there is
 * work: tracing it would bury the jobs. Matched on how the queue library names these spans.
 */
const QUEUE_UPKEEP = /^(startStalledCheckTimer|moveStalledJobsToWait|extendLocks|moveToActive|retryIfFailed)\b/;

export const isQueueUpkeep = (spanName: string): boolean => QUEUE_UPKEEP.test(spanName);

/**
 * Decides whether a new trace is recorded: never for the queue's upkeep, otherwise as the wrapped
 * sampler says. Used as the root sampler, so everything inside a dropped span is dropped with it.
 */
export class WorkOnlySampler implements Sampler {
  constructor(private readonly next: Sampler) {}

  shouldSample(context: Context, traceId: string, spanName: string, spanKind: SpanKind, attributes: Attributes, links: Link[]): SamplingResult {
    if (isQueueUpkeep(spanName)) return { decision: SamplingDecision.NOT_RECORD };
    return this.next.shouldSample(context, traceId, spanName, spanKind, attributes, links);
  }

  toString(): string {
    return `WorkOnly(${this.next.toString()})`;
  }
}

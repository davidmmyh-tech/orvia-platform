import { ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { AlwaysOnSampler, SamplingDecision } from "@opentelemetry/sdk-trace";
import { isQueueUpkeep, WorkOnlySampler } from "./sampler";
import { scrubAttributes, withoutQuery } from "./scrub";
import { parseHeaders, telemetrySettings } from "./settings";
import { telemetryStarted } from "./telemetry";
import { nameSpanForRoute, recordSpanError, traceLogFields } from "./trace-context";

describe("telemetry settings", () => {
  it("is off without an endpoint", () => {
    expect(telemetrySettings({})).toBeNull();
    expect(telemetrySettings({ TELEMETRY_OTLP_ENDPOINT: "  " })).toBeNull();
  });

  it("reads the endpoint, headers, ratio and environment", () => {
    expect(telemetrySettings({ TELEMETRY_OTLP_ENDPOINT: "https://collector.example.test/v1/traces", TELEMETRY_OTLP_HEADERS: "x-key=abc=123, team = web ,broken", TELEMETRY_SAMPLE_RATIO: "0.25", APP_ENV: "staging" })).toEqual({
      endpoint: "https://collector.example.test/v1/traces",
      headers: { "x-key": "abc=123", team: "web" },
      sampleRatio: 0.25,
      environment: "staging",
    });
  });

  it("traces everything when the ratio is not a number from 0 to 1", () => {
    expect(telemetrySettings({ TELEMETRY_OTLP_ENDPOINT: "http://localhost:4318/v1/traces", TELEMETRY_SAMPLE_RATIO: "lots" })?.sampleRatio).toBe(1);
    expect(parseHeaders("")).toEqual({});
  });

  it("is never started in tests", () => {
    expect(telemetryStarted()).toBe(false);
  });
});

describe("span scrubbing", () => {
  it("removes query strings and fragments from addresses", () => {
    expect(withoutQuery("https://api.example.test/v1/reset?token=secret#top")).toBe("https://api.example.test/v1/reset");
    expect(withoutQuery("/v1/packages")).toBe("/v1/packages");
    const attributes: Record<string, unknown> = { "url.full": "https://api.example.test/pay?card=4111", "http.target": "/v1/me?email=a@example.test", "url.query": "email=a@example.test", "http.response.status_code": 200 };
    scrubAttributes(attributes);
    expect(attributes).toEqual({ "url.full": "https://api.example.test/pay", "http.target": "/v1/me", "http.response.status_code": 200 });
  });
});

describe("the sampler", () => {
  const sampler = new WorkOnlySampler(new AlwaysOnSampler());
  const decide = (name: string) => sampler.shouldSample(ROOT_CONTEXT, "0af7651916cd43dd8448eb211c80319c", name, SpanKind.INTERNAL, {}, []).decision;

  it("drops the queue's upkeep and keeps the work", () => {
    expect(isQueueUpkeep("moveStalledJobsToWait billing.renewals")).toBe(true);
    expect(decide("startStalledCheckTimer notifications.send-email")).toBe(SamplingDecision.NOT_RECORD);
    expect(decide("process notifications.send-email")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide("add notifications.send-email.send")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide("GET /v1/packages")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
  });
});

describe("trace helpers while telemetry is off", () => {
  it("do nothing and never throw", () => {
    expect(traceLogFields()).toEqual({});
    expect(() => recordSpanError(new Error("boom"))).not.toThrow();
    expect(() => nameSpanForRoute("GET", "/v1/packages")).not.toThrow();
  });
});

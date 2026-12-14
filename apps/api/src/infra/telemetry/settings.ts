/** What tracing needs before the app's config exists. The env schema (config/env.ts) validates the same keys at boot. */
export interface TelemetrySettings {
  endpoint: string;
  headers: Record<string, string>;
  sampleRatio: number;
  environment: string;
}

/**
 * Reads the telemetry settings, or null when no endpoint is set (telemetry off).
 * The one place outside `config/` that reads the environment: tracing must start before any
 * other code loads, so it cannot wait for AppConfig (docs/architecture.md, Telemetry).
 */
export function telemetrySettings(env: Record<string, string | undefined>): TelemetrySettings | null {
  const endpoint = env.TELEMETRY_OTLP_ENDPOINT?.trim();
  if (!endpoint) return null;
  const ratio = Number(env.TELEMETRY_SAMPLE_RATIO ?? "1");
  return {
    endpoint,
    headers: parseHeaders(env.TELEMETRY_OTLP_HEADERS ?? ""),
    sampleRatio: Number.isFinite(ratio) && ratio >= 0 && ratio <= 1 ? ratio : 1,
    environment: env.APP_ENV ?? "local",
  };
}

/** `name=value,name=value`; a value may contain `=`. Pairs without a name or a value are dropped. */
export function parseHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const pair of raw.split(",")) {
    const at = pair.indexOf("=");
    if (at <= 0) continue;
    const name = pair.slice(0, at).trim();
    const value = pair.slice(at + 1).trim();
    if (name && value) headers[name] = value;
  }
  return headers;
}

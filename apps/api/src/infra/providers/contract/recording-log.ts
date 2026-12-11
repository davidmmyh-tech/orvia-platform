import type { ProviderLog } from "../call-provider";

export interface LogLine {
  level: "info" | "warn" | "error";
  fields: Record<string, unknown>;
  message: string;
}

/** A ProviderLog that keeps every line, so tests can check what was (and was not) logged. */
export function recordingLog(): ProviderLog & { lines: LogLine[]; text(): string } {
  const lines: LogLine[] = [];
  const record = (level: LogLine["level"]) => (fields: object, message: string) => {
    lines.push({ level, fields: fields as Record<string, unknown>, message });
  };
  return { lines, info: record("info"), warn: record("warn"), error: record("error"), text: () => JSON.stringify(lines) };
}

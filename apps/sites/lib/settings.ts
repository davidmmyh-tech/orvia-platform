import "server-only";
import { readSettings, type Settings } from "./settings-rules";

let cached: Settings | undefined;

/** The app's settings. Refuses to go on with any of them missing or wrong; `instrumentation.ts` asks at start, so a bad setting stops the server instead of the first visitor. */
export function settings(): Settings {
  if (cached) return cached;
  const result = readSettings(process.env);
  if ("problems" in result) throw new Error(`The sites app cannot start:\n- ${result.problems.join("\n- ")}`);
  cached = result.settings;
  return cached;
}

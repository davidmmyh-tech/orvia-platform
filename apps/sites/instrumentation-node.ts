import { settings } from "./lib/settings";

/** The start-up check, on the Node.js server only (see `instrumentation.ts`): a bad setting is said and the server stops. */
export function checkSettings(): void {
  try {
    settings();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

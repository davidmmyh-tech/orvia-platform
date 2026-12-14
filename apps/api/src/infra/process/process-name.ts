/** Which process this is. Set first thing in `main.ts` and `worker.ts`; scripts and tests keep the default. */
export type ProcessName = "orvia-api" | "orvia-worker" | "orvia-script";

let current: ProcessName = "orvia-script";

export function setProcessName(name: ProcessName): void {
  current = name;
}

/** Names this process to Postgres (`pg_stat_activity`) and on its traces. */
export function processName(): ProcessName {
  return current;
}

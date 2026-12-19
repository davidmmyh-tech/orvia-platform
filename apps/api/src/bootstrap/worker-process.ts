// Imported first by worker.ts, before anything else loads: names the process and starts tracing.
import { setProcessName } from "@/infra/process/process-name";
import { startTelemetry } from "@/infra/telemetry/telemetry";

setProcessName("orvistra-worker");
startTelemetry("orvistra-worker");

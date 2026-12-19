// Imported first by main.ts, before anything else loads: names the process and starts tracing.
import { setProcessName } from "@/infra/process/process-name";
import { startTelemetry } from "@/infra/telemetry/telemetry";

setProcessName("orvistra-api");
startTelemetry("orvistra-api");

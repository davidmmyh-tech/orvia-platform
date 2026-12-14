import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { stopTelemetry } from "./telemetry";

/** Flushes buffered spans when the process shuts down. Tracing itself starts before Nest (telemetry.ts). */
@Module({})
export class TelemetryModule implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await stopTelemetry();
  }
}

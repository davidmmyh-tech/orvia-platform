import { monitorEventLoopDelay } from "node:perf_hooks";
import v8 from "node:v8";

export type ProcessStats = {
  uptimeSeconds: number;
  /** Share of one core used since the previous sample. */
  cpuPercent: number;
  heapUsedMb: number;
  heapLimitMb: number;
  heapPercent: number;
  rssMb: number;
  eventLoopLagP50Ms: number;
  eventLoopLagP99Ms: number;
  nodeVersion: string;
};

const NS_PER_MS = 1e6;
const MB = 1024 * 1024;
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Reads this Node process. The event-loop delay recorder runs between samples and restarts on each. */
export class ProcessSampler {
  private readonly eventLoop = monitorEventLoopDelay({ resolution: 20 });
  private lastCpu = process.cpuUsage();
  private lastAt = performance.now();

  start(): void {
    this.eventLoop.enable();
  }

  stop(): void {
    this.eventLoop.disable();
  }

  sample(): ProcessStats {
    const now = performance.now();
    const cpu = process.cpuUsage();
    const elapsedMicros = Math.max(1, (now - this.lastAt) * 1000);
    const usedMicros = cpu.user - this.lastCpu.user + (cpu.system - this.lastCpu.system);
    this.lastCpu = cpu;
    this.lastAt = now;

    const memory = process.memoryUsage();
    const heapLimit = v8.getHeapStatistics().heap_size_limit;
    const hasLag = this.eventLoop.count > 0;
    const stats: ProcessStats = {
      uptimeSeconds: Math.round(process.uptime()),
      cpuPercent: round1((usedMicros / elapsedMicros) * 100),
      heapUsedMb: round1(memory.heapUsed / MB),
      heapLimitMb: round1(heapLimit / MB),
      heapPercent: round1((memory.heapUsed / heapLimit) * 100),
      rssMb: round1(memory.rss / MB),
      eventLoopLagP50Ms: hasLag ? round1(this.eventLoop.percentile(50) / NS_PER_MS) : 0,
      eventLoopLagP99Ms: hasLag ? round1(this.eventLoop.percentile(99) / NS_PER_MS) : 0,
      nodeVersion: process.version,
    };
    this.eventLoop.reset();
    return stats;
  }
}

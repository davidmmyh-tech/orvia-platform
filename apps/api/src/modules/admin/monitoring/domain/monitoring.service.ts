import { Injectable, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { ALERT_RULES, evaluateRules, type AlertRule, type RuleState, type RuleStatus } from "./alert-rules";
import { type HostStats, sampleHost } from "./host-stats";
import { LiveSeries } from "./live-series";
import { MonitoringEvent } from "./monitoring.events";
import { ProcessSampler, type ProcessStats } from "./process-stats";
import { type RequestOutcome, RequestStats, type RequestTotals, type RouteStat } from "./request-stats";
import type { MonitoringSample } from "./sample";

/** Every number of the monitoring module, in one place. */
export const SAMPLE_INTERVAL_MS = 5_000;
/** 30 minutes of live history at one sample every 5 s. */
export const SERIES_CAPACITY = 360;
export const DB_PING_TIMEOUT_MS = 1_500;
export const TOP_ROUTES = 10;

export type DatabaseStatus = { up: boolean; pingMs: number | null };

export type MonitoringOverview = {
  sampledAt: string | null;
  sampleIntervalSeconds: number;
  process: ProcessStats | null;
  host: HostStats | null;
  database: DatabaseStatus | null;
  requests: RequestTotals;
  routes: RouteStat[];
  rules: RuleStatus[];
  ruleSettings: Pick<AlertRule, "id" | "threshold" | "forSeconds">[];
  series: MonitoringSample[];
};

/**
 * Server monitoring of this API process (docs/features/server-monitoring.md). Samples the
 * process, the host and the database every 5 s and keeps 30 minutes in memory; counts
 * requests (RequestTimingInterceptor); evaluates the alert rules. A restart clears it all.
 */
@Injectable()
export class MonitoringService implements OnModuleInit, OnApplicationShutdown {
  private readonly requests = new RequestStats();
  private readonly processSampler = new ProcessSampler();
  private readonly series = new LiveSeries<MonitoringSample>(SERIES_CAPACITY);
  private latest: { at: string; process: ProcessStats; host: HostStats; database: DatabaseStatus } | null = null;
  private rules: RuleStatus[] = [];
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {}

  onModuleInit(): void {
    this.processSampler.start();
    // unref: the sampler never keeps the process alive on its own.
    this.timer = setInterval(() => void this.tick(), SAMPLE_INTERVAL_MS).unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.processSampler.stop();
  }

  requestStarted(): void {
    this.requests.requestStarted();
  }

  requestFinished(outcome: RequestOutcome): void {
    this.requests.requestFinished(outcome);
  }

  /** One sample. Public for tests; the timer calls it. A slow tick never overlaps the next. */
  async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const process = this.processSampler.sample();
      const [host, database] = await Promise.all([sampleHost(globalThis.process.cwd()), this.pingDatabase()]);
      const requests = this.requests.totals();
      this.requests.rotateWindow();
      const at = this.clock.now().toISOString();
      this.latest = { at, process, host, database };
      this.series.push({
        at,
        cpuPercent: process.cpuPercent,
        heapPercent: process.heapPercent,
        rssMb: process.rssMb,
        hostMemoryPercent: host.memoryUsedPercent,
        diskPercent: host.diskUsedPercent,
        eventLoopLagP99Ms: process.eventLoopLagP99Ms,
        dbPingMs: database.pingMs,
        requestsPerMinute: requests.requestsPerMinute,
        serverErrorRatePercent: requests.errorRatePercent,
      });
      this.updateRules(evaluateRules(this.series.toArray()));
    } catch (error) {
      this.logger.warn({ event: MonitoringEvent.sampleFailed, err: error }, "Monitoring sample failed");
    } finally {
      this.ticking = false;
    }
  }

  overview(): MonitoringOverview {
    return {
      sampledAt: this.latest?.at ?? null,
      sampleIntervalSeconds: SAMPLE_INTERVAL_MS / 1000,
      process: this.latest?.process ?? null,
      host: this.latest?.host ?? null,
      database: this.latest?.database ?? null,
      requests: this.requests.totals(),
      routes: this.requests.topRoutes(TOP_ROUTES),
      rules: this.rules,
      ruleSettings: ALERT_RULES.map(({ id, threshold, forSeconds }) => ({ id, threshold, forSeconds })),
      series: this.series.toArray(),
    };
  }

  private async pingDatabase(): Promise<DatabaseStatus> {
    const started = performance.now();
    let timeout: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error("timeout")), DB_PING_TIMEOUT_MS);
        }),
      ]);
      return { up: true, pingMs: Math.round(performance.now() - started) };
    } catch {
      return { up: false, pingMs: null };
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Logs a rule once when it starts firing and once when it resolves (backend-logging: state changes). */
  private updateRules(next: RuleStatus[]): void {
    const before = new Map<string, RuleState>(this.rules.map((rule) => [rule.id, rule.state]));
    for (const rule of next) {
      const was = before.get(rule.id) ?? "ok";
      if (rule.state === "firing" && was !== "firing") {
        this.logger.warn({ event: MonitoringEvent.ruleFiring, ruleId: rule.id, value: rule.value, since: rule.since }, "Monitoring rule firing");
      } else if (rule.state !== "firing" && was === "firing") {
        this.logger.info({ event: MonitoringEvent.ruleResolved, ruleId: rule.id, value: rule.value }, "Monitoring rule resolved");
      }
    }
    this.rules = next;
  }
}

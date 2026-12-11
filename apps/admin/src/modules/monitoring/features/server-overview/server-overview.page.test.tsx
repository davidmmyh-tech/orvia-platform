import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import type { MonitoringOverview, MonitoringSample } from "../../shared/monitoring.service";
import { ServerOverviewPage } from "./server-overview.page";

const sample = (minute: number, overrides: Partial<MonitoringSample> = {}): MonitoringSample => ({
  at: `2026-12-11T09:${String(minute).padStart(2, "0")}:00.000Z`,
  cpuPercent: 12.5,
  heapPercent: 40,
  rssMb: 210,
  hostMemoryPercent: 41.2,
  diskPercent: 37.5,
  eventLoopLagP99Ms: 21,
  dbPingMs: 3,
  requestsPerMinute: 84,
  serverErrorRatePercent: 0,
  ...overrides,
});

const RULES = ["eventLoop", "heap", "hostMemory", "disk", "cpu", "serverErrors", "database"] as const;

const overview = (overrides: Partial<MonitoringOverview> = {}): MonitoringOverview => ({
  sampledAt: "2026-12-11T09:02:00.000Z",
  sampleIntervalSeconds: 5,
  process: {
    uptimeSeconds: 3 * 86_400 + 4 * 3_600,
    cpuPercent: 12.5,
    heapUsedMb: 820,
    heapLimitMb: 2048,
    heapPercent: 40,
    rssMb: 210,
    eventLoopLagP50Ms: 10,
    eventLoopLagP99Ms: 21,
    nodeVersion: "v22.12.0",
  },
  host: { platform: "linux", cpuCount: 4, loadAverage: [0.4, 0.3, 0.2], memoryTotalMb: 8192, memoryUsedPercent: 41.2, diskTotalGb: 80, diskUsedPercent: 37.5 },
  database: { up: true, pingMs: 3 },
  requests: { requestsPerMinute: 84, errors4xx: 2, errors5xx: 0, errorRatePercent: 0, p50Ms: 25, p95Ms: 100, p99Ms: 250, inFlight: 1 },
  routes: [
    { method: "POST", route: "/v1/admin/content/entries/:key/publish", count: 12, errors5xx: 1, p95Ms: 500, maxMs: 900 },
    { method: "GET", route: "(unmatched)", count: 3, errors5xx: 0, p95Ms: 5, maxMs: 6 },
  ],
  rules: RULES.map((id) => ({ id, state: "ok" as const, value: 1, since: null })),
  ruleSettings: RULES.map((id) => ({ id, threshold: id === "heap" ? 85 : 90, forSeconds: 300 })),
  series: [sample(0), sample(1), sample(2)],
  ...overrides,
});

function mock(data: MonitoringOverview) {
  return mockApi({
    "GET /v1/admin/monitoring/overview": () => ok(data),
    "GET /health/ready": () => ok({ services: [{ name: "database", up: true }, { name: "redis", up: true }] }),
  });
}

describe("ServerOverviewPage", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("shows the tiles, the charts, the rules and the slowest routes", async () => {
    mock(overview());
    renderWithApp(<ServerOverviewPage />);

    expect(await screen.findByText("Everything is within its limits.")).toBeInTheDocument();
    expect(screen.getByText("3d 4h")).toBeInTheDocument();
    expect(screen.getByText("820 MB of 2 GB")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "CPU: now 12.5%" })).toBeInTheDocument();

    const heapRule = screen.getByRole("rowheader", { name: "Heap use" }).closest("tr")!;
    expect(within(heapRule).getByText("above 85% for 5 min")).toBeInTheDocument();
    expect(within(heapRule).getByText("OK")).toBeInTheDocument();

    const publish = screen.getByText("/v1/admin/content/entries/:key/publish").closest("tr")!;
    expect(within(publish).getByText("500 ms")).toBeInTheDocument();
    expect(screen.getByText("Unknown address")).toBeInTheDocument();
    expect(await screen.findByText("All services are up")).toBeInTheDocument();
  });

  it("says which values are above their limit, and since when", async () => {
    mock(
      overview({
        rules: RULES.map((id) =>
          id === "heap" ? { id, state: "firing" as const, value: 91, since: "2026-12-11T08:55:00.000Z" } : { id, state: "ok" as const, value: 1, since: null },
        ),
      }),
    );
    renderWithApp(<ServerOverviewPage />);

    expect(await screen.findByText("1 above a limit for too long. Look at the alerts below.")).toBeInTheDocument();
    const heapRule = screen.getByRole("rowheader", { name: "Heap use" }).closest("tr")!;
    expect(within(heapRule).getByText("Alert")).toBeInTheDocument();
    expect(within(heapRule).getByText(/^since /)).toBeInTheDocument();
    // The heap tile carries the alert too, as a word, not only a color.
    expect(screen.getAllByText("Alert")).toHaveLength(2);
  });

  it("waits for the first sample after a start", async () => {
    mock(overview({ sampledAt: null, process: null, host: null, database: null, series: [], routes: [] }));
    renderWithApp(<ServerOverviewPage />);

    expect(await screen.findByText("The first sample arrives within 5 seconds of a start.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("No requests yet.")).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mock(overview());
    renderWithApp(<ServerOverviewPage />);
    expect(await screen.findByText("كل القيم ضمن حدودها.")).toBeInTheDocument();
    expect(screen.getByText("أبطأ المسارات")).toBeInTheDocument();
  });
});

import { MAX_ROUTES, OTHER_ROUTE, RequestStats, WINDOW_BUCKETS } from "./request-stats";

const ok = { method: "GET", route: "/v1/admin/staff", status: 200, ms: 20 };

describe("RequestStats", () => {
  it("counts the last minute, with 4xx, 5xx and the 5xx rate", () => {
    const stats = new RequestStats();
    for (let i = 0; i < 8; i += 1) stats.requestFinished(ok);
    stats.requestFinished({ ...ok, status: 404 });
    stats.requestFinished({ ...ok, status: 503 });
    expect(stats.totals()).toMatchObject({ requestsPerMinute: 10, errors4xx: 1, errors5xx: 1, errorRatePercent: 10 });
  });

  it("drops requests older than the window", () => {
    const stats = new RequestStats();
    stats.requestFinished(ok);
    for (let i = 0; i < WINDOW_BUCKETS - 1; i += 1) stats.rotateWindow();
    expect(stats.totals().requestsPerMinute).toBe(1);
    stats.rotateWindow();
    expect(stats.totals().requestsPerMinute).toBe(0);
  });

  it("tracks requests in flight", () => {
    const stats = new RequestStats();
    stats.requestStarted();
    stats.requestStarted();
    stats.requestFinished(ok);
    expect(stats.totals().inFlight).toBe(1);
  });

  it("lists routes slowest first, and keeps per-route counts after the window moves", () => {
    const stats = new RequestStats();
    stats.requestFinished(ok);
    stats.requestFinished({ method: "POST", route: "/v1/admin/content/entries/:key/publish", status: 201, ms: 900 });
    for (let i = 0; i < WINDOW_BUCKETS; i += 1) stats.rotateWindow();
    expect(stats.topRoutes(10).map((route) => route.route)).toEqual(["/v1/admin/content/entries/:key/publish", "/v1/admin/staff"]);
  });

  it(`puts routes past ${MAX_ROUTES} in one shared bucket`, () => {
    const stats = new RequestStats();
    for (let i = 0; i < MAX_ROUTES + 5; i += 1) stats.requestFinished({ ...ok, route: `/r${i}` });
    const routes = stats.topRoutes(MAX_ROUTES + 10);
    expect(routes).toHaveLength(MAX_ROUTES + 1);
    expect(routes.find((route) => route.route === OTHER_ROUTE)?.count).toBe(5);
  });
});

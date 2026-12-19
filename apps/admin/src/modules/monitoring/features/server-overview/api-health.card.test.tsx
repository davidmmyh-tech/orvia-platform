import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnglishOnlyProvider } from "@orvistra/i18n/react";
import { ApiHealthCard } from "./api-health.card";

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <EnglishOnlyProvider>
      <QueryClientProvider client={client}>
        <ApiHealthCard />
      </QueryClientProvider>
    </EnglishOnlyProvider>,
  );
}

function mockReadiness(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        }),
    ),
  );
}

describe("ApiHealthCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows every service up", async () => {
    mockReadiness(200, {
      data: {
        services: [
          { name: "database", up: true },
          { name: "redis", up: true },
        ],
      },
    });
    renderPage();
    expect(await screen.findByText("All services are up")).toBeInTheDocument();
    expect(screen.getByText("Database")).toBeInTheDocument();
  });

  it("shows which service is down", async () => {
    mockReadiness(503, {
      statusCode: 503,
      errorCode: "service_unavailable",
      message: "A required service is down",
      requestId: "test-request-1",
      details: [{ field: "database", rule: "down" }],
    });
    renderPage();
    expect(await screen.findByText("At least one service is down")).toBeInTheDocument();
    expect(screen.getByText("Down")).toBeInTheDocument();
  });

  it("says when the API cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    renderPage();
    expect(await screen.findByText("The API cannot be reached")).toBeInTheDocument();
  });
});

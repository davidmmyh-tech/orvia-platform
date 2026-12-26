import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { queryClient } from "@/lib/api";
import { I18nProvider } from "@/lib/i18n";

/** Renders with the app's providers. The shared query client is emptied first. */
export function renderWithApp(ui: ReactNode) {
  queryClient.clear();
  return render(
    <I18nProvider>
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
    </I18nProvider>,
  );
}

/** `raw`: a body sent as is (server-sent events; a stream, to write them one by one), in place of JSON. */
type Reply = { status: number; body?: unknown; raw?: string | ReadableStream<Uint8Array> };
type Handler = (request: Request) => Reply | Promise<Reply>;

/** Stubs fetch with "METHOD /path" handlers; returns the requests made, for assertions. */
export function mockApi(handlers: Record<string, Handler>) {
  const requests: Request[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: Request | string, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      requests.push(request);
      const key = `${request.method} ${new URL(request.url).pathname}`;
      const handler: Handler | undefined =
        handlers[key] ?? (key === "GET /v1/csrf" ? () => ({ status: 204 }) : undefined);
      if (!handler) throw new Error(`No mock for ${key}`);
      const { status, body, raw } = await handler(request.clone());
      if (raw !== undefined)
        return new Response(raw, { status, headers: { "content-type": "text/event-stream" } });
      return new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return requests;
}

/** A body of server-sent events, as the API writes them: `raw` of a reply. */
export const sse = (...events: [string, object][]) => events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");

export const apiError = (status: number, errorCode: string): Reply => ({
  status,
  body: { errorCode, message: errorCode, requestId: "test-request-1" },
});

/** A success reply in the API's `{ data }` envelope. */
export const ok = (data: unknown, status = 200): Reply => ({ status, body: { data } });

/**
 * Renders with the app's providers inside a router at `path`, for components with links. Any
 * other path renders "page: <path>", so a test can follow a link.
 */
export async function renderWithRouter(ui: ReactNode, path = "/") {
  queryClient.clear();
  const root = createRootRoute({ component: Outlet });
  const here = createRoute({ getParentRoute: () => root, path, component: () => <>{ui}</> });
  const elsewhere = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: () => <p>page: {router.state.location.href}</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([here, elsewhere]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const result = render(
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>,
  );
  await router.load();
  return { ...result, router };
}

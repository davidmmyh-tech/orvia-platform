import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { StoreReport } from "../../shared/sites.service";
import { StoreReportsPage } from "./store-reports.page";

const REPORTS = "/v1/admin/store-reports";

const report = (extra: Partial<StoreReport> = {}): StoreReport => ({
  id: "r1",
  storeId: "s1",
  storeSlug: "test-store-1",
  storeSuspended: false,
  reason: "counterfeit",
  note: "Copies a known name",
  contactEmail: "visitor-1@example.test",
  createdAt: "2026-01-05T10:00:00.000Z",
  closedAt: null,
  ...extra,
});

function renderPage(props: Partial<ComponentProps<typeof StoreReportsPage>> = {}) {
  const onStatus = vi.fn();
  const view = renderWithApp(
    <StoreReportsPage
      status="open"
      onStatus={onStatus}
      storeLink={(item, children) => <a href={`/stores?q=${item.storeSlug ?? ""}`}>{children}</a>}
      storeActions={(item) => <button type="button">{`Suspend ${item.storeSlug ?? ""}`}</button>}
      {...props}
    />,
  );
  return { ...view, onStatus };
}

describe("StoreReportsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads, then lists each open report with its store, reason, details and reporter", async () => {
    const requests = mockApi({
      [`GET ${REPORTS}`]: () =>
        ok({
          items: [
            report(),
            report({ id: "r2", storeSlug: "test-store-2", storeSuspended: true, reason: "other", note: "", contactEmail: null }),
            report({ id: "r3", storeId: "s3", storeSlug: null, reason: "scam" }),
          ],
          nextCursor: null,
        }),
    });
    renderPage();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");

    const first = (await screen.findByRole("rowheader", { name: "test-store-1" })).closest("tr")!;
    expect(new URL(requests[0]!.url).searchParams.get("status")).toBe("open");
    expect(within(first).getByRole("link", { name: "test-store-1" })).toHaveAttribute("href", "/stores?q=test-store-1");
    expect(within(first).getByText("Counterfeit, or copies a brand")).toBeInTheDocument();
    expect(within(first).getByText("Copies a known name")).toBeInTheDocument();
    expect(within(first).getByText("visitor-1@example.test")).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Suspend test-store-1" })).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Close the report about test-store-1" })).toBeInTheDocument();

    // A store already suspended is not offered for suspension again.
    const second = screen.getByRole("rowheader", { name: /test-store-2/ }).closest("tr")!;
    expect(within(second).getByText("Suspended")).toBeInTheDocument();
    expect(within(second).getByText("Something else")).toBeInTheDocument();
    expect(within(second).getByText("No details given.")).toBeInTheDocument();
    expect(within(second).getByText("Not given")).toBeInTheDocument();
    expect(within(second).queryByRole("button", { name: /^Suspend/ })).not.toBeInTheDocument();

    // A store whose address was taken back since has none to show or to act on.
    const third = screen.getByRole("rowheader", { name: "No address" }).closest("tr")!;
    expect(within(third).queryByRole("button", { name: /^Suspend/ })).not.toBeInTheDocument();
    expect(within(third).getByRole("button", { name: "Close the report about a store" })).toBeInTheDocument();
  });

  it("closes a report: the button runs, then the report leaves the open list", async () => {
    let closed = false;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const requests = mockApi({
      [`GET ${REPORTS}`]: () => ok({ items: closed ? [] : [report(), report({ id: "r2", storeSlug: "test-store-2" })], nextCursor: null }),
      [`POST ${REPORTS}/r1/close`]: async () => {
        await held;
        closed = true;
        return ok(report({ closedAt: "2026-01-06T10:00:00.000Z" }));
      },
    });
    renderPage();
    const button = await screen.findByRole("button", { name: "Close the report about test-store-1" });
    fireEvent.click(button);
    // While it runs, its button is busy and no other report can be closed.
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByRole("button", { name: "Close the report about test-store-2" })).toBeDisabled();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);

    release();
    expect(await screen.findByText(/No open reports\./)).toBeInTheDocument();
  });

  it("says when a report could not be closed, and keeps it in the list", async () => {
    mockApi({ [`GET ${REPORTS}`]: () => ok({ items: [report()], nextCursor: null }), [`POST ${REPORTS}/r1/close`]: () => apiError(404, "not_found") });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Close the report about test-store-1" }));
    expect(await screen.findByText(/The report could not be closed\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close the report about test-store-1" })).toBeEnabled();
  });

  it("shows closed reports with when they were closed and nothing to close", async () => {
    const requests = mockApi({ [`GET ${REPORTS}`]: () => ok({ items: [report({ closedAt: "2026-01-06T10:00:00.000Z" })], nextCursor: null }) });
    renderPage({ status: "closed" });
    await screen.findByRole("rowheader", { name: "test-store-1" });
    expect(new URL(requests[0]!.url).searchParams.get("status")).toBe("closed");
    expect(screen.getByRole("columnheader", { name: "Closed" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Close the report/ })).not.toBeInTheDocument();
  });

  it("says when there is nothing, when the list cannot be read, and loads the next page", async () => {
    let mode: "empty" | "fail" | "pages" = "empty";
    mockApi({
      [`GET ${REPORTS}`]: (request) => {
        if (mode === "fail") return apiError(403, "forbidden");
        if (mode === "empty") return ok({ items: [], nextCursor: null });
        return new URL(request.url).searchParams.get("cursor") ? ok({ items: [report({ id: "r2", storeSlug: "test-store-2" })], nextCursor: null }) : ok({ items: [report()], nextCursor: "next-1" });
      },
    });
    const empty = renderPage({ status: "closed" });
    expect(await screen.findByText("No report has been closed yet.")).toBeInTheDocument();
    empty.unmount();

    mode = "fail";
    renderPage();
    expect(await screen.findByText(/The reports could not be read\./)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    mode = "pages";
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("rowheader", { name: "test-store-1" });
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByRole("rowheader", { name: "test-store-2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });
});

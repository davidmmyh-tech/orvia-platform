import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { waitingKey } from "@/lib/review/waiting-key";
import { meQuery } from "@/lib/session";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { draftsQuery } from "../../shared/catalog-queries";
import { DraftToasts } from "./draft-toasts";

const draft = (id: string, status: string, words = "A linen shirt in three sizes") => ({ id, productId: null, words, status, error: status === "failed" ? "failed" : null, group: null, decision: status === "done" ? "open" : null, proposal: null, missing: [], credits: 0, createdAt: "2027-01-10T10:00:00.000Z", finishedAt: null });

/** The watcher with the place its toasts show, and the drafts the API answers with now. */
async function watch(first: object[]) {
  let now = first;
  mockApi({ "GET /v1/workspaces/w1/catalog/drafts": () => ok({ items: now }) });
  await renderWithRouter(
    <>
      <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
      <DraftToasts workspaceId="w1" />
    </>,
  );
  await vi.waitFor(() => expect(queryClient.getQueryState(draftsQuery("w1").queryKey)?.status).toBe("success"));
  await act(async () => {});
  return async (next: object[]) => {
    now = next;
    await act(() => queryClient.invalidateQueries({ queryKey: draftsQuery("w1").queryKey }));
  };
}
const toastOf = async (text: string) => within((await screen.findByText(text)).closest("li")!);

/** docs/features/commerce/store-manager.md, Notices */
describe("DraftToasts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    queryClient.clear();
    window.localStorage.clear();
  });

  it("says nothing about what was already there, then tells a draft that started and one that is ready, with the way to the products", async () => {
    const move = await watch([draft("a", "done")]);
    expect(screen.queryByText("A product is ready for your review")).not.toBeInTheDocument();

    await move([draft("a", "done"), draft("b", "queued")]);
    const started = await toastOf("Your Store manager is on it");
    expect(started.getByText("Store manager: A linen shirt in three sizes")).toBeInTheDocument();

    await move([draft("a", "done"), draft("b", "done")]);
    fireEvent.click((await toastOf("A product is ready for your review")).getByRole("button", { name: "Review" }));
    expect(await screen.findByText("page: /w/w1/products")).toBeInTheDocument();
  });

  it("a ready toast goes once its draft is answered, when it leaves the list", async () => {
    const move = await watch([draft("w1", "working", "A wool scarf")]);
    await move([draft("w1", "done", "A wool scarf")]);
    expect(await screen.findByText("Store manager: A wool scarf")).toBeInTheDocument();
    await move([]);
    await vi.waitFor(() => expect(screen.queryByText("Store manager: A wool scarf")).not.toBeInTheDocument());
  });

  it("tells several at once as one, and a failure with where to see why", async () => {
    const move = await watch([draft("a", "working"), draft("b", "working"), draft("c", "working")]);
    await move([draft("a", "done"), draft("b", "done"), draft("c", "failed")]);
    expect(await screen.findByText("2 products are ready for your review")).toBeInTheDocument();
    expect((await toastOf("This product didn't work")).getByRole("button", { name: "See why" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const move = await watch([draft("a", "working")]);
    await move([draft("a", "done")]);
    expect((await toastOf("فيه منتج جاهز لمراجعتك")).getByRole("button", { name: "راجع" })).toBeInTheDocument();
  });

  it("a draft that ended has used credits: those left, and what waits, are read again; one that starts changes neither", async () => {
    const move = await watch([]);
    queryClient.setQueryData(meQuery.queryKey, null);
    queryClient.setQueryData(waitingKey("w1"), []);
    const stale = () => [meQuery.queryKey, waitingKey("w1")].map((key) => queryClient.getQueryState(key)?.isInvalidated);
    await move([draft("e1", "working", "A silk tie")]);
    expect(await screen.findByText("Store manager: A silk tie")).toBeInTheDocument();
    expect(stale()).toEqual([false, false]);
    await move([draft("e1", "failed", "A silk tie")]);
    await vi.waitFor(() => expect(stale()).toEqual([true, true]));
  });
});

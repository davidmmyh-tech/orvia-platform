import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { designsQuery } from "../../shared/designs-queries";
import { DesignToasts } from "./design-toasts";

const request = (status: string, endedAt: string | null = null) => ({ id: "r1", status, statusSince: "2027-01-10T10:00:00.000Z", pages: ["home"], notes: "", price: null, paidWith: null, declineReason: null, templateKey: null, changes: null, changesAt: null, createdAt: "2027-01-10T10:00:00.000Z", endedAt, payBy: null, deliverBy: null, paymentId: null, checkoutUrl: null, canCancel: false, canAskChanges: false, references: [] });

/** The watcher with the place its toasts show, and the request as the API answers it now. */
async function watch(first: string) {
  let now = request(first);
  mockApi({ "GET /v1/workspaces/w1/design-requests": () => ok({ open: true, freeDesigns: 0, paymentsOpen: true, simulated: true, requests: [now] }) });
  await renderWithRouter(
    <>
      <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
      <DesignToasts workspaceId="w1" />
    </>,
  );
  await vi.waitFor(() => expect(queryClient.getQueryState(designsQuery("w1").queryKey)?.status).toBe("success"));
  await act(async () => {});
  return async (status: string, endedAt: string | null = null) => {
    now = request(status, endedAt);
    await act(() => queryClient.invalidateQueries({ queryKey: designsQuery("w1").queryKey }));
  };
}
const toastOf = async (text: string) => within((await screen.findByText(text)).closest("li")!);

/** docs/features/sites/custom-designs.md, Notices */
describe("DesignToasts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    queryClient.clear();
    window.localStorage.clear();
  });

  it("says nothing about how the request already stood, then tells its price and that it is ready, with the way to it", async () => {
    const move = await watch("in_review");
    await move("awaiting_payment");
    expect((await toastOf("Your design is accepted, and its price is ready")).getByRole("button", { name: "See the price" })).toBeInTheDocument();
    // Paid: the person's own doing.
    await move("in_progress");
    expect(screen.queryByText("Your design is accepted: our designers started")).not.toBeInTheDocument();

    await move("ready");
    fireEvent.click((await toastOf("Your design is ready")).getByRole("button", { name: "See it" }));
    expect(await screen.findByText("page: /w/w1/website/design")).toBeInTheDocument();
  });

  it("tells a request that was declined, in Arabic too", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const move = await watch("in_review");
    await move("declined", "2027-01-12T10:00:00.000Z");
    expect((await toastOf("ما قدرناش ناخد طلب التصميم")).getByRole("button", { name: "شوف ليه" })).toBeInTheDocument();
  });
});

import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { PreviewCard } from "./preview.card";

const PREVIEW = "/v1/workspaces/w1/store/preview";
const FIRST = `https://preview.stores.test/${"a".repeat(43)}`;
const SECOND = `https://preview.stores.test/${"b".repeat(43)}`;

/** A clipboard that takes the text, or refuses it. */
function clipboard(works = true) {
  const writeText = vi.fn(async () => (works ? undefined : Promise.reject(new Error("refused"))));
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

describe("PreviewCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("offers the preview as a link that opens in a new tab, once the link is read", async () => {
    mockApi({ [`GET ${PREVIEW}`]: () => ok({ url: FIRST }) });
    renderWithApp(<PreviewCard workspaceId="w1" canReset={false} />);
    // While the link is read the button is there, and cannot be pressed.
    expect(screen.getByRole("button", { name: "Open the preview" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy the link" })).toBeDisabled();

    const open = await screen.findByRole("link", { name: "Open the preview" });
    expect(open).toHaveAttribute("href", FIRST);
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(
      screen.getByText(
        "Anyone with the link can look at it, without signing in. Nobody can order or change anything through it.",
      ),
    ).toBeInTheDocument();
    // A member shares the link and cannot end it.
    expect(screen.queryByRole("button", { name: "Reset the link" })).not.toBeInTheDocument();
  });

  it("copies the link, and says so; when the browser refuses, it says what to do", async () => {
    mockApi({ [`GET ${PREVIEW}`]: () => ok({ url: FIRST }) });
    const writeText = clipboard();
    const { unmount } = renderWithApp(<PreviewCard workspaceId="w1" canReset={false} />);
    await screen.findByRole("link", { name: "Open the preview" });
    fireEvent.click(screen.getByRole("button", { name: "Copy the link" }));
    expect(await screen.findByText("Link copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(FIRST);
    unmount();

    clipboard(false);
    renderWithApp(<PreviewCard workspaceId="w1" canReset={false} />);
    await screen.findByRole("link", { name: "Open the preview" });
    fireEvent.click(screen.getByRole("button", { name: "Copy the link" }));
    expect(
      await screen.findByText("We couldn't copy the link. Open the preview and copy its address."),
    ).toBeInTheDocument();
  });

  it("says why there is no link, with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${PREVIEW}`]: () => (fail ? apiError(503, "preview_unavailable") : ok({ url: FIRST })),
    });
    renderWithApp(<PreviewCard workspaceId="w1" canReset />);
    expect(
      await screen.findByText(
        /We couldn't get the preview link\. The preview isn't available right now\./,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the preview" })).not.toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Open the preview" })).toHaveAttribute(
      "href",
      FIRST,
    );
  });

  it("resets the link after a confirmation: the new link shows when the dialog closes", async () => {
    let url = FIRST;
    const requests = mockApi({
      [`GET ${PREVIEW}`]: () => ok({ url }),
      [`DELETE ${PREVIEW}`]: () => {
        url = SECOND;
        return { status: 204 };
      },
    });
    renderWithApp(<PreviewCard workspaceId="w1" canReset />);
    await screen.findByRole("link", { name: "Open the preview" });
    fireEvent.click(screen.getByRole("button", { name: "Reset the link" }));
    const dialog = await screen.findByRole("dialog", { name: "Reset the preview link?" });
    expect(
      within(dialog).getByText(
        "The link you shared stops working at once, for everyone who has it. You get a new link.",
      ),
    ).toBeInTheDocument();
    // Nothing is sent by opening the dialog.
    expect(requests.some((request) => request.method === "DELETE")).toBe(false);

    fireEvent.click(within(dialog).getByRole("button", { name: "Reset the link" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "The old link no longer works. Your new link is ready.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Open the preview" })).toHaveAttribute(
        "href",
        SECOND,
      ),
    );
  });

  it("keeps the dialog and says why when the reset is refused", async () => {
    mockApi({
      [`GET ${PREVIEW}`]: () => ok({ url: FIRST }),
      [`DELETE ${PREVIEW}`]: () => apiError(403, "workspace_locked"),
    });
    renderWithApp(<PreviewCard workspaceId="w1" canReset />);
    await screen.findByRole("link", { name: "Open the preview" });
    fireEvent.click(screen.getByRole("button", { name: "Reset the link" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset the link" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("link", { name: "Open the preview" })).toHaveAttribute("href", FIRST);
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${PREVIEW}`]: () => ok({ url: FIRST }) });
    renderWithApp(<PreviewCard workspaceId="w1" canReset />);
    expect(await screen.findByRole("link", { name: "افتح المعاينة" })).toHaveAttribute(
      "href",
      FIRST,
    );
    expect(screen.getByRole("region", { name: "المعاينة" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "انسخ الرابط" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "غيّر الرابط" })).toBeInTheDocument();
  });
});

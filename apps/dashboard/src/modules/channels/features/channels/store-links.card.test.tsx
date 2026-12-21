import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { StoreLinksCard } from "./store-links.card";

const LINKS = "GET /v1/workspaces/w1/store-links";
const CAMPAIGNS = "GET /v1/workspaces/w1/campaigns";
const url = (channel: string, code: string) => ({ channel, url: `https://test-store-1.example.test/?via=${code}` });
const links = ok({ public: true, links: [url("instagram", "aaaaaaaaaa"), url("facebook", "bbbbbbbbbb"), url("tiktok", "cccccccccc"), url("linkedin", "dddddddddd")] });
const none = () => ok({ campaigns: [] });
const show = () => renderWithRouter(<StoreLinksCard workspaceId="w1" />, "/w/w1/channels");

describe("StoreLinksCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives a link per channel and copies one", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText } });
    mockApi({ [LINKS]: () => links, [CAMPAIGNS]: none });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "Copy the TikTok link" }));
    expect(await screen.findByText("The TikTok link is copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("https://test-store-1.example.test/?via=cccccccccc");
  });

  it("says when copying did not work", async () => {
    vi.stubGlobal("navigator", { ...window.navigator, clipboard: undefined });
    mockApi({ [LINKS]: () => links, [CAMPAIGNS]: none });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "Copy the Instagram link" }));
    expect(await screen.findByText(/Copying did not work/)).toBeInTheDocument();
  });

  it("says a store that is not public has nothing to link to, with the way there", async () => {
    mockApi({ [LINKS]: () => ok({ public: false, links: [] }), [CAMPAIGNS]: none });
    await show();
    expect(await screen.findByText(/Your store isn't public yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your store" })).toHaveAttribute("href", "/w/w1/website");
    expect(screen.queryByRole("button", { name: /Copy/ })).not.toBeInTheDocument();
  });

  it("says when the links did not load, and reads them again; campaigns that did not load do not hide them", async () => {
    let fail = true;
    mockApi({ [LINKS]: () => (fail ? apiError(403, "forbidden") : links), [CAMPAIGNS]: () => apiError(403, "forbidden") });
    await show();
    expect(await screen.findByText("The links did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Copy the/ })).toHaveLength(4));
    expect(screen.getByText(/Your campaigns did not load/)).toBeInTheDocument();
  });
});

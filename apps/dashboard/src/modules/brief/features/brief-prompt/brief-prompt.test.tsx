import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { BriefPrompt } from "./brief-prompt";

const BRIEF = "/v1/workspaces/w1/brief";
const none = { business: false, products: false, audience: false, voice: false, goals: false, channels: false, rules: false };
const empty = {
  business: null,
  products: [],
  audience: null,
  voice: null,
  goals: null,
  channels: null,
  rules: null,
  done: none,
  ready: false,
  canEdit: true,
  draft: "open",
  updatedAt: null,
};
const prepared = { ...empty, done: { ...none, business: true, products: true, audience: true, voice: true }, ready: true };

describe("BriefPrompt", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("sends the owner to prepare a workspace that is not ready", async () => {
    mockApi({ [`GET ${BRIEF}`]: () => ok({ ...empty, done: { ...none, business: true } }) });
    await renderWithRouter(<BriefPrompt workspaceId="w1" />);
    expect(await screen.findByText(/1 of 4 required sections are done/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Prepare your workspace" }));
    expect(await screen.findByText("page: /w/w1/brief")).toBeInTheDocument();
  });

  it("tells a member who can prepare it, and shows nothing once it is ready", async () => {
    let state: object = { ...empty, canEdit: false };
    mockApi({ [`GET ${BRIEF}`]: () => ok(state) });
    const first = await renderWithRouter(<BriefPrompt workspaceId="w1" />);
    expect(await screen.findByText(/The account's owner or an admin can do it/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the brief" })).toBeInTheDocument();
    first.unmount();

    state = prepared;
    const requests = mockApi({ [`GET ${BRIEF}`]: () => ok(state) });
    await renderWithRouter(<BriefPrompt workspaceId="w1" />);
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByText("Prepare this workspace")).not.toBeInTheDocument());
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

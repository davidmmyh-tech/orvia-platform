import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { useDraftsWaiting } from "./use-drafts-waiting";

function Shown({ enabled }: { enabled: boolean }) {
  return <p>{`waiting ${useDraftsWaiting("w1", enabled)}`}</p>;
}

/** workspace-home.md, Waiting for you */
describe("the Store manager's drafts that wait for the person", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("are the ones that are done, not those being made or failed; nothing is asked while off", async () => {
    mockApi({ "GET /v1/workspaces/w1/catalog/drafts": () => ok({ items: [{ id: "d1", status: "done" }, { id: "d2", status: "working" }, { id: "d3", status: "failed" }, { id: "d4", status: "done" }] }) });
    const on = renderWithApp(<Shown enabled />);
    expect(await screen.findByText("waiting 2")).toBeInTheDocument();
    on.unmount();
    const requests = mockApi({});
    renderWithApp(<Shown enabled={false} />);
    expect(screen.getByText("waiting 0")).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });
});

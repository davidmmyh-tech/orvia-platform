import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { useSiteWaiting } from "./use-site-waiting";

const FILL = "GET /v1/workspaces/w1/store/site/fill";
const PAGES = "GET /v1/workspaces/w1/store/pages";
function Shown({ enabled, manages }: { enabled: boolean; manages: boolean }) {
  const { proposal, pages } = useSiteWaiting("w1", enabled, manages);
  return <p>{`proposal ${proposal}, pages ${pages}`}</p>;
}

/** workspace-home.md, Waiting for you */
describe("what of the store's site waits for the person", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is an open proposal for the owner and admins, and the team's draft pages for who may change pages", async () => {
    mockApi({ [FILL]: () => ok({ latest: { status: "done", proposal: "open", videos: [] } }), [PAGES]: () => ok({ items: [], canEdit: true, teamDrafts: 2 }) });
    renderWithApp(<Shown enabled manages />);
    expect(await screen.findByText("proposal 1, pages 2")).toBeInTheDocument();
  });

  it("asks nothing about the proposal for a member, and counts no page for who may not change them", async () => {
    const requests = mockApi({ [PAGES]: () => ok({ items: [], canEdit: false, teamDrafts: 2 }) });
    renderWithApp(<Shown enabled manages={false} />);
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    expect(await screen.findByText("proposal 0, pages 0")).toBeInTheDocument();
  });

  it("is nothing when it did not load, and asks nothing while it is off", async () => {
    mockApi({ [FILL]: () => apiError(500, "internal_error"), [PAGES]: () => apiError(403, "feature_disabled") });
    const failed = renderWithApp(<Shown enabled manages />);
    expect(screen.getByText("proposal 0, pages 0")).toBeInTheDocument();
    failed.unmount();
    const requests = mockApi({});
    renderWithApp(<Shown enabled={false} manages />);
    expect(screen.getByText("proposal 0, pages 0")).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });
});

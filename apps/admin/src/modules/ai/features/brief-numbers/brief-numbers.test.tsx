import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { BriefNumbers } from "./brief-numbers";

const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;

describe("BriefNumbers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the workspaces prepared, started and not started, and how the shortcut did", async () => {
    mockApi({
      "GET /v1/admin/brief-numbers": () =>
        ok({ workspaces: 40, started: 31, prepared: 24, draftsUsed: 18, draftsFailed: 2, days: 30 }),
    });
    renderWithApp(<BriefNumbers />);
    expect(await screen.findByText("Workspaces prepared")).toBeInTheDocument();
    expect(within(stat("Workspaces prepared")).getByText("24")).toBeInTheDocument();
    expect(within(stat("Started, not finished")).getByText("7")).toBeInTheDocument();
    expect(within(stat("Not started")).getByText("9")).toBeInTheDocument();
    expect(within(stat("Drafts used, 30 days")).getByText("18")).toBeInTheDocument();
    expect(within(stat("Drafts with nothing usable, 30 days")).getByText("2")).toBeInTheDocument();
  });

  it("says when the numbers could not be read", async () => {
    mockApi({ "GET /v1/admin/brief-numbers": () => apiError(403, "forbidden") });
    renderWithApp(<BriefNumbers />);
    expect(await screen.findByText("The preparation numbers could not be read. Reload to try again.")).toBeInTheDocument();
  });
});

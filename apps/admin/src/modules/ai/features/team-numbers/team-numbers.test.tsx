import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { TeamNumbers } from "./team-numbers";

const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;
const numbers = () =>
  ok({
    workspaces: 40,
    withTeam: 22,
    byRole: [
      { role: "strategist", workspaces: 20 },
      { role: "copywriter", workspaces: 14 },
      { role: "social", workspaces: 9 },
      { role: "designer", workspaces: 17 },
    ],
  });

describe("TeamNumbers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows how many workspaces hired a team, and each role", async () => {
    mockApi({ "GET /v1/admin/team-numbers": numbers });
    renderWithApp(<TeamNumbers />);
    expect(await screen.findByText("Workspaces with a team, of 40")).toBeInTheDocument();
    expect(within(stat("Workspaces with a team, of 40")).getByText("22")).toBeInTheDocument();
    expect(within(stat("Hired the Strategist")).getByText("20")).toBeInTheDocument();
    expect(within(stat("Hired the Social manager")).getByText("9")).toBeInTheDocument();
    expect(within(stat("Hired the Designer")).getByText("17")).toBeInTheDocument();
  });

  it("says when the numbers could not be read, and reads them again on request", async () => {
    let fail = true;
    mockApi({ "GET /v1/admin/team-numbers": () => (fail ? apiError(403, "forbidden") : numbers()) });
    renderWithApp(<TeamNumbers />);
    expect(await screen.findByText("The team numbers could not be read.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Hired the Copywriter")).toBeInTheDocument();
  });
});

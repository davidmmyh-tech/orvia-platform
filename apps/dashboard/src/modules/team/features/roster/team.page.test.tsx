import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { TeamPage } from "./team.page";

const base = "/v1/workspaces/w1/team";
const IDS = ["strategist", "copywriter", "social", "designer"] as const;
const team = (hired: string[] = [], canHire = true) =>
  ok({
    canHire,
    roles: IDS.map((id) =>
      hired.includes(id)
        ? { id, hired: true, hiredAt: "2026-01-12T09:00:00.000Z", hiredByName: "Test Owner" }
        : { id, hired: false, hiredAt: null, hiredByName: null },
    ),
  });

const page = () => renderWithRouter(<TeamPage workspaceId="w1" />, "/w/w1/team");
const card = async (name: string) =>
  (await screen.findByRole("heading", { level: 2, name })).closest("li")!;

describe("TeamPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the four roles, what each does, and which are hired", async () => {
    mockApi({ [`GET ${base}`]: () => team(["copywriter"]) });
    await page();
    const roles = await screen.findByRole("list", { name: "Roles" });
    expect(within(roles).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Strategist",
      "Copywriter",
      "Social manager",
      "Designer",
    ]);
    const copywriter = await card("Copywriter");
    expect(within(copywriter).getByText("Hired")).toBeInTheDocument();
    expect(within(copywriter).getByText("Hired by Test Owner on Jan 12, 2026")).toBeInTheDocument();
    expect(within(copywriter).getByText(/Writes the long copy/)).toBeInTheDocument();
    expect(within(await card("Designer")).getByText("Not hired")).toBeInTheDocument();
    // Neither role that does not exist is shown.
    expect(screen.queryByText("Web builder")).not.toBeInTheDocument();
    expect(screen.queryByText("Analyst")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open campaigns" })).toHaveAttribute(
      "href",
      "/w/w1/campaigns",
    );
  });

  it("hires a role and lets one go, showing what the API saved", async () => {
    const requests = mockApi({
      [`GET ${base}`]: () => team(["copywriter"]),
      [`PUT ${base}/roles/designer`]: () => team(["copywriter", "designer"]),
      [`DELETE ${base}/roles/copywriter`]: () => team(["designer"]),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Hire the Designer" }));
    expect(await screen.findByRole("button", { name: "Let the Designer go" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Let the Copywriter go" }));
    expect(await screen.findByRole("button", { name: "Hire the Copywriter" })).toBeInTheDocument();
    expect(requests.map((r) => r.method)).toEqual(expect.arrayContaining(["PUT", "DELETE"]));
  });

  it("says why a change was refused, and leaves the team as it was", async () => {
    mockApi({
      [`GET ${base}`]: () => team(),
      [`PUT ${base}/roles/designer`]: () => apiError(403, "team_closed"),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Hire the Designer" }));
    expect(await screen.findByText("Your team isn't open yet.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Hire the Designer" })).toBeEnabled(),
    );
  });

  it("a member reads the team and gets no hiring buttons", async () => {
    mockApi({ [`GET ${base}`]: () => team(["social"], false) });
    await page();
    expect(await screen.findByText(/The account's owner and admins hire/)).toBeInTheDocument();
    expect(within(await card("Social manager")).getByText("Hired")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hire|Let/ })).not.toBeInTheDocument();
  });

  it("says when the team did not load, and reads it again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : team()) });
    await page();
    expect(await screen.findByText("Your team did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Strategist" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => team(["designer"]) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "فريقك" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "المصمم" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "توظيف كاتب المحتوى" })).toBeInTheDocument();
  });
});

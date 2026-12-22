import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { FreeAccountPage } from "./free-account.page";
import { freeAccountSchema } from "./free-account.schema";

const setting = { aiCredits: 200, revision: 3, updatedAt: "2026-01-05T09:00:00.000Z", updatedBy: "Test Admin" };
const state = (s: object | null = setting) => ({
  setting: s,
  baseStorageMb: 100,
  freeAccounts: 40,
  givenLast30Days: 12,
  days: ["2026-01-04", "2026-01-05"],
  refusals: { limit_refused_users: [2, 1], limit_refused_workspaces: [0, 0], plan_required_refused: [1, 4] },
});
const page = () => <FreeAccountPage back={null} storageLink={(children) => <a href="/storage">{children}</a>} />;

describe("FreeAccountPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the setting, the free storage and the numbers; saves the credits with the revision read", async () => {
    const requests = mockApi({
      "GET /v1/admin/free-account": () => ok(state()),
      "PUT /v1/admin/free-account": () => ok(state({ ...setting, aiCredits: 500, revision: 4 })),
    });
    renderWithApp(page());
    expect(await screen.findByText("200")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Free accounts now" })).toHaveTextContent("40");
    expect(screen.getByRole("group", { name: "Given free credits, 30 days" })).toHaveTextContent("12");
    expect(screen.getByRole("group", { name: "Refused at the users limit, 30 days" })).toHaveTextContent("3");
    expect(screen.getByRole("group", { name: "Refused for having no plan, 30 days" })).toHaveTextContent("5");
    expect(screen.getByText(/Free storage: 100 MB/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Storage" })).toHaveAttribute("href", "/storage");

    fireEvent.click(screen.getByRole("button", { name: "Edit Free AI credits" }));
    fireEvent.change(screen.getByLabelText("AI credits a new account gets"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ revision: 3, aiCredits: 500 });
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(screen.getByText("500")).toBeInTheDocument();
  });

  it("never saved: starts from 0 with revision 0, and refuses what the API would", async () => {
    const requests = mockApi({
      "GET /v1/admin/free-account": () => ok(state(null)),
      "PUT /v1/admin/free-account": () => ok(state()),
    });
    renderWithApp(page());
    expect(await screen.findByText(/not set yet, so new accounts get none/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Free AI credits" }));
    const input = screen.getByLabelText("AI credits a new account gets");
    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Set a whole number from 0 to 1,000,000.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
    fireEvent.change(input, { target: { value: "200" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ revision: 0, aiCredits: 200 });
  });

  it("saved by someone else: says so and shows their value", async () => {
    let reads = 0;
    mockApi({
      "GET /v1/admin/free-account": () => ok(state(reads++ === 0 ? setting : { ...setting, aiCredits: 300, revision: 4 })),
      "PUT /v1/admin/free-account": () => apiError(409, "conflict"),
    });
    renderWithApp(page());
    fireEvent.click(await screen.findByRole("button", { name: "Edit Free AI credits" }));
    fireEvent.change(screen.getByLabelText("AI credits a new account gets"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Someone else saved this setting/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("AI credits a new account gets")).toHaveValue("300"));
  });

  it("a failed read says what happened and tries again", async () => {
    let reads = 0;
    mockApi({ "GET /v1/admin/free-account": () => (reads++ === 0 ? apiError(403, "forbidden") : ok(state())) });
    renderWithApp(page());
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("200")).toBeInTheDocument();
  });

  it("knows the API's bound", () => {
    for (const aiCredits of ["0", "200", "1000000"]) expect(freeAccountSchema.safeParse({ aiCredits }).success).toBe(true);
    for (const aiCredits of ["", "-1", "1.5", "1000001", "abc"]) expect(freeAccountSchema.safeParse({ aiCredits }).success).toBe(false);
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { TrialSettingsPage } from "./trial-settings.page";

const t = (en: string, ar: string) => ({ en, ar });
const card = {
  name: t("Free trial", "تجربة مجانية"),
  description: t("Try it.", "جرّبها."),
  headline: t("{days} days free", "{days} يومًا مجانًا"),
  features: [t("No card", "بلا بطاقة")],
  cta: t("Start", "ابدأ"),
};
const limits = {
  users: { unlimited: false, max: 2 },
  workspaces: { unlimited: false, max: 1 },
  aiCredits: { unlimited: true, max: null },
  storageMb: { unlimited: false, max: 500 },
};
const setting = {
  enabled: true,
  days: 14,
  limits,
  card,
  showOnLanding: false,
  includesMarketing: true,
  revision: 3,
  updatedAt: "2026-01-05T09:00:00.000Z",
  updatedBy: "Test Admin",
};
const numbers = {
  running: 4,
  endedWithoutPlan: 1,
  days: ["2026-01-05"],
  refusals: { limit_refused_users: [2], limit_refused_workspaces: [0], plan_required_refused: [1] },
};
const state = (s: object | null = setting, onLanding = false) => ({
  setting: s,
  onLanding,
  ...numbers,
});

describe("TrialSettingsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the setting and the numbers; edits one section and sends the whole setting with its revision", async () => {
    const requests = mockApi({
      "GET /v1/admin/trial-settings": () => ok(state()),
      "PUT /v1/admin/trial-settings": () => ok(state()),
    });
    renderWithApp(<TrialSettingsPage back={null} />);
    expect(await screen.findByText("14 days")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Trials running" })).toHaveTextContent("4");
    fireEvent.click(screen.getByRole("button", { name: "Edit Trial" }));
    expect(screen.getByRole("button", { name: "Edit Limits" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Length in days"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      revision: 3,
      enabled: true,
      days: 30,
      limits,
      card,
      showOnLanding: false,
      includesMarketing: true,
    });
  });

  it("a card shown on the landing must be complete", async () => {
    const requests = mockApi({
      "GET /v1/admin/trial-settings": () =>
        ok(state({ ...setting, card: { ...card, cta: t("", "") } })),
    });
    renderWithApp(<TrialSettingsPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Landing card" }));
    fireEvent.click(screen.getByLabelText("Show on the landing while the trial is on"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findAllByText("Fill this in.")).length).toBe(2);
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
  });

  it("never saved: sets up the trial and its limits together", async () => {
    const requests = mockApi({
      "GET /v1/admin/trial-settings": () => ok(state(null)),
      "PUT /v1/admin/trial-settings": () => ok(state()),
    });
    renderWithApp(<TrialSettingsPage back={null} />);
    expect(
      await screen.findByText(/Not set up yet, so no account gets a trial/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("New accounts get a free trial"));
    fireEvent.change(screen.getByLabelText("Length in days"), { target: { value: "14" } });
    fireEvent.change(screen.getByLabelText("Users: most allowed"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Workspaces: most allowed"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText("AI credits a month: unlimited"));
    fireEvent.change(screen.getByLabelText("Storage (MB): most allowed"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({
      revision: 0,
      enabled: true,
      days: 14,
      limits,
      showOnLanding: false,
    });
  });
});

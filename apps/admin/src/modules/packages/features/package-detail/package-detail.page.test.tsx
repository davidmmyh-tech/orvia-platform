import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { activePackage, draftPackage } from "../../shared/test-data";
import { PackageDetailPage } from "./package-detail.page";

const render = (id: string) =>
  renderWithApp(<PackageDetailPage packageId={id} back={null} statusActions={() => null} />);

describe("PackageDetailPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows what a draft still needs before it can be published", async () => {
    mockApi({ "GET /v1/admin/packages/p2": () => ok(draftPackage) });
    render("p2");
    expect(
      await screen.findByText(/Description in English, Description in Arabic, Users limit/),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Not set")).toHaveLength(4);
    expect(screen.getAllByText("Not sold")).toHaveLength(4);
  });

  it("saves limits and rollover from their section, with the revision it loaded", async () => {
    const requests = mockApi({
      "GET /v1/admin/packages/p1": () => ok(activePackage),
      "PATCH /v1/admin/packages/p1": () => ok({ ...activePackage, revision: 5 }),
      "GET /v1/admin/packages": () => ok([activePackage]),
    });
    render("p1");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Limits and AI credits" }));
    expect(screen.getByRole("button", { name: "Edit Details" })).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: "Users: unlimited" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Storage (MB): most allowed" }), {
      target: { value: "2048" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Roll over unused credits" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Most credits rolled over" }), {
      target: { value: "250" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Websites covered" }), {
      target: { value: "x" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Use a whole number from 0 to/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Websites covered" }), {
      target: { value: "2" },
    });
    // A website package: marketing off, websites covered.
    fireEvent.click(screen.getByRole("switch", { name: "Includes the marketing team" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(requests.some((r) => r.method === "PATCH")).toBe(true));
    expect(await requests.find((r) => r.method === "PATCH")!.json()).toEqual({
      revision: 4,
      limits: {
        users: { unlimited: true, max: null },
        workspaces: { unlimited: true, max: null },
        aiCredits: { unlimited: false, max: 500 },
        storageMb: { unlimited: false, max: 2048 },
      },
      rollover: { enabled: true, cap: 250 },
      websitesCovered: 2,
      includesMarketing: false,
      includesOwnDomain: false,
      // Sent with the section it is edited in, unchanged here.
      customDesigns: 0,
    });
  });

  it("asks an active package to stay complete, and refuses rollover with unlimited credits", async () => {
    const requests = mockApi({ "GET /v1/admin/packages/p1": () => ok(activePackage) });
    render("p1");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Limits and AI credits" }));
    fireEvent.click(screen.getByRole("switch", { name: "AI credits a month: unlimited" }));
    fireEvent.click(screen.getByRole("switch", { name: "Roll over unused credits" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Users: most allowed" }), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Set a number, or choose unlimited.")).toBeInTheDocument();
    expect(screen.getByText("Unlimited credits have nothing to roll over.")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PATCH")).toHaveLength(0);
  });

  it("edits the landing card one feature at a time, then saves the whole card", async () => {
    const requests = mockApi({
      "GET /v1/admin/packages/p1": () => ok(activePackage),
      "PUT /v1/admin/packages/p1/card": () => ok({ ...activePackage, revision: 5 }),
      "GET /v1/admin/packages": () => ok([activePackage]),
    });
    render("p1");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Landing card" }));
    fireEvent.click(screen.getByRole("button", { name: "Add feature" }));
    expect(screen.getByRole("button", { name: "Edit feature 1" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findAllByText("Fill this in.")).not.toHaveLength(0);

    fireEvent.change(screen.getByRole("textbox", { name: "Feature 2 in English" }), {
      target: { value: "Shared brief" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Feature 2 in Arabic" }), {
      target: { value: "موجز مشترك" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(await screen.findByRole("button", { name: "Move feature 2 up" }));
    fireEvent.click(
      screen.getByRole("switch", { name: "Most popular (shows the section's badge)" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      revision: 4,
      card: {
        features: [
          { en: "Shared brief", ar: "موجز مشترك" },
          { en: "One agent", ar: "وكيل واحد" },
        ],
        cta: { en: "Start", ar: "ابدأ" },
        highlighted: true,
      },
    });
  });

  it("keeps an active package's button text; its extra lines may all be removed", async () => {
    const requests = mockApi({ "GET /v1/admin/packages/p1": () => ok(activePackage) });
    render("p1");
    fireEvent.click(await screen.findByRole("button", { name: "Edit Landing card" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit feature 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Button in Arabic" }), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/No extra lines/)).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
  });
});

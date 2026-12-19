import { localPackages } from "@orvistra/content";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { PricingTextPage } from "./pricing-text.page";

const saved = {
  text: localPackages.text,
  updatedAt: "2026-01-05T09:00:00.000Z",
  updatedBy: "Test Admin",
};

describe("PricingTextPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("edits one section and saves the whole text", async () => {
    const requests = mockApi({
      "GET /v1/admin/pricing-text": () => ok(saved),
      "PUT /v1/admin/pricing-text": () => ok(saved),
    });
    renderWithApp(<PricingTextPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Heading" }));
    expect(screen.getByRole("button", { name: "Edit Saving" })).toBeDisabled();
    const badge = screen.getAllByRole("textbox", { name: "English" })[2]!;
    fireEvent.change(badge, { target: { value: "Popular" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    const body = (await requests.find((r) => r.method === "PUT")!.json()) as {
      text: typeof localPackages.text;
    };
    expect(body.text).toEqual({
      ...localPackages.text,
      badge: { ...localPackages.text!.badge, en: "Popular" },
    });
  });

  it("refuses an empty field: the landing shows the text at once", async () => {
    const requests = mockApi({ "GET /v1/admin/pricing-text": () => ok(saved) });
    renderWithApp(<PricingTextPage back={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Saving" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Arabic" }), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
  });

  it("says how to start when there is no text yet", async () => {
    mockApi({
      "GET /v1/admin/pricing-text": () => ok({ text: null, updatedAt: null, updatedBy: null }),
    });
    renderWithApp(<PricingTextPage back={null} />);
    expect(await screen.findByText(/has no text yet/)).toBeInTheDocument();
  });
});

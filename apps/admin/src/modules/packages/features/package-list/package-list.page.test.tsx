import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { activePackage, draftPackage } from "../../shared/test-data";
import { PackageListPage } from "./package-list.page";

const render = () =>
  renderWithApp(<PackageListPage packageLink={(_pkg, children) => children} actions={null} />);
const keys = () =>
  screen.getAllByRole("rowheader").map((cell) => within(cell).getByText(/^test-/).textContent);

describe("PackageListPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists packages in order with their status and lowest price per region", async () => {
    mockApi({ "GET /v1/admin/packages": () => ok([activePackage, draftPackage]) });
    render();
    expect(await screen.findByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByText("EGP 1,500")).toBeInTheDocument();
    expect(screen.getByText("$49")).toBeInTheDocument();
  });

  it("moves a package at once, before the API answers, and sends the new order", async () => {
    const requests = mockApi({
      "GET /v1/admin/packages": () => ok([activePackage, draftPackage]),
      "PUT /v1/admin/packages/order": () => new Promise(() => {}),
    });
    render();
    fireEvent.click(await screen.findByRole("button", { name: "Move test-draft up" }));
    await waitFor(() => expect(keys()).toEqual(["test-draft", "test-starter"]));
    expect(requests.some((r) => r.method === "PUT")).toBe(true);
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      packageIds: ["p2", "p1"],
    });
  });

  it("puts the order back when the API refuses it", async () => {
    mockApi({
      "GET /v1/admin/packages": () => ok([activePackage, draftPackage]),
      "PUT /v1/admin/packages/order": () => apiError(409, "conflict"),
    });
    render();
    fireEvent.click(await screen.findByRole("button", { name: "Move test-draft up" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(keys()).toEqual(["test-starter", "test-draft"]);
  });
});

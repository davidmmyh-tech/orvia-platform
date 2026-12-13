import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { draftPackage } from "../../shared/test-data";
import { CreatePackageDialog } from "./create-package.dialog";

const fill = (key: string) => {
  fireEvent.click(screen.getByRole("button", { name: "New package" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Key" }), { target: { value: key } });
  fireEvent.change(screen.getByRole("textbox", { name: "Name in English" }), {
    target: { value: "Test draft" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Name in Arabic" }), {
    target: { value: "مسودة" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
};

describe("CreatePackageDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates a draft and opens it", async () => {
    const onCreated = vi.fn();
    const requests = mockApi({
      "POST /v1/admin/packages": () => ok(draftPackage, 201),
      "GET /v1/admin/packages": () => ok([draftPackage]),
    });
    renderWithApp(<CreatePackageDialog onCreated={onCreated} />);
    fill("test-draft");
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(draftPackage));
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      key: "test-draft",
      name: { en: "Test draft", ar: "مسودة" },
    });
  });

  it("checks the key's shape, and shows a key in use under the field", async () => {
    mockApi({ "POST /v1/admin/packages": () => apiError(409, "package_key_taken") });
    renderWithApp(<CreatePackageDialog onCreated={vi.fn()} />);
    fill("Test Draft");
    expect(
      await screen.findByText("Use 1 to 40 characters: a-z, 0-9 or dash."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Key" }), {
      target: { value: "test-draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create draft" }));
    expect(
      await screen.findByText("Another package already uses this key. Choose a different one."),
    ).toBeInTheDocument();
  });
});

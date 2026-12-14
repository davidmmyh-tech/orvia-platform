import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { FilesPage } from "./files.page";

const FILES = "/v1/workspaces/w1/files";
const file = (id: string, extra: object = {}) => ({
  id,
  kind: "photo",
  name: `${id}.jpg`,
  mimeType: "image/jpeg",
  sizeBytes: 2 * 1024 * 1024,
  width: 800,
  height: 800,
  hasThumbnail: true,
  uploadedByName: "Test Owner",
  createdAt: "2026-01-05T09:00:00.000Z",
  logoSlot: null,
  photoLabel: null,
  productId: null,
  ...extra,
});
const page = (items: object[], extra: object = {}) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 24,
  workspaceBytes: items.length * 2 * 1024 * 1024,
  canManage: true,
  ...extra,
});

describe("FilesPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists every file with its size, and removes one after asking", async () => {
    let items = [file("tote"), file("logo", { kind: "logo", name: null, logoSlot: "main" })];
    let fail = true;
    const requests = mockApi({
      [`GET ${FILES}`]: () => ok(page(items)),
      [`DELETE ${FILES}/tote`]: () => {
        if (fail) return apiError(503, "storage_unavailable");
        items = items.slice(1);
        return { status: 204 };
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByRole("heading", { name: "Files" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("This workspace uses 4 MB.");
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("tote.jpg");
    expect(rows[0]).toHaveTextContent("2 MB");
    expect(rows[0]).toHaveTextContent("Added by Test Owner");
    expect(within(rows[1]!).getByText("Unnamed file")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Logo")).toBeInTheDocument();
    // The file itself, as a download.
    expect(screen.getByRole("link", { name: "Download tote.jpg" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/v1\/workspaces\/w1\/files\/tote\/content\?download=1$/),
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove tote.jpg" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove this file?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    // It could not be removed: the dialog stays and says so.
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    expect(await screen.findByRole("status")).toHaveTextContent("This workspace uses 2 MB.");
    expect(screen.queryByText("tote.jpg")).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(2);
  });

  it("a member sees the files and cannot remove them", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([file("tote")], { canManage: false })) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("tote.jpg")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download tote.jpg" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
  });

  it("with no files, points to the brand page", async () => {
    mockApi({ [`GET ${FILES}`]: () => ok(page([])) });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("No files yet. Add your logos and photos on Your brand.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Your brand" })).toHaveAttribute("href", "/w/w1/brand");
  });

  it("moves through the pages", async () => {
    const requests = mockApi({
      [`GET ${FILES}`]: (request) => {
        const number = Number(new URL(request.url).searchParams.get("page") ?? 1);
        return ok(page([file(`photo-${number}`)], { total: 50, page: number }));
      },
    });
    await renderWithRouter(<FilesPage workspaceId="w1" />);
    expect(await screen.findByText("photo-1.jpg")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("photo-2.jpg")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(new URL(requests.at(-1)!.url).searchParams.get("page")).toBe("2");
  });
});

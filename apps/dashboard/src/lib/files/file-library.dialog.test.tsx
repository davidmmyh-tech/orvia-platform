import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { FileLibraryDialog } from "./file-library.dialog";

const files = "/v1/workspaces/w1/files";
const file = (id: string, extra: object = {}) => ({
  id,
  kind: "photo",
  name: `${id}.jpg`,
  mimeType: "image/jpeg",
  sizeBytes: 1000,
  width: 800,
  height: 600,
  hasThumbnail: true,
  uploadedByName: "Test Owner",
  createdAt: "2026-01-10T09:00:00.000Z",
  expiresAt: null,
  logoSlot: null,
  photoLabel: null,
  productId: null,
  ...extra,
});
const page = (items: object[], extra: object = {}) =>
  ok({ items, total: items.length, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true, ...extra });

const open = (props: Partial<Parameters<typeof FileLibraryDialog>[0]> = {}) => {
  const onAdd = vi.fn();
  const onOpenChange = vi.fn();
  renderWithApp(
    <FileLibraryDialog
      open
      onOpenChange={onOpenChange}
      workspaceId="w1"
      max={2}
      leftBytes={null}
      onAdd={onAdd}
      {...props}
    />,
  );
  return { onAdd, onOpenChange };
};
const tile = (name: string) => screen.findByRole("checkbox", { name });

describe("FileLibraryDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then the files; choosing two and confirming gives them back", async () => {
    let release: () => void = () => undefined;
    const waiting = new Promise<void>((resolve) => (release = resolve));
    mockApi({
      [`GET ${files}`]: async () => {
        await waiting;
        return page([file("tote"), file("mug"), file("cap")]);
      },
    });
    const { onAdd, onOpenChange } = open();
    expect(await screen.findByText("Loading your files")).toBeInTheDocument();
    release();

    fireEvent.click(await tile("tote.jpg"));
    expect(screen.getByRole("button", { name: "Add 1 picture" })).toBeEnabled();
    fireEvent.click(await tile("mug.jpg"));
    expect(screen.getByText("2 of 2 chosen")).toBeInTheDocument();
    expect(screen.getByText("That's the most you can add here.")).toBeInTheDocument();

    // At the limit the rest cannot be chosen, and a chosen one can still be taken out.
    expect(await tile("cap.jpg")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(await tile("cap.jpg"));
    expect(await tile("cap.jpg")).toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByRole("button", { name: "Add 2 pictures" }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ id: "tote" }),
      expect.objectContaining({ id: "mug" }),
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("nothing chosen: the confirm button waits, and Cancel adds nothing", async () => {
    mockApi({ [`GET ${files}`]: () => page([file("tote")]) });
    const { onAdd, onOpenChange } = open();
    await tile("tote.jpg");
    expect(screen.getByRole("button", { name: "Add pictures" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onAdd).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("a file that cannot be chosen is shown with its reason", async () => {
    mockApi({
      [`GET ${files}`]: () =>
        page([file("tote"), file("chair", { kind: "generated_model", name: null, hasThumbnail: false })]),
    });
    open({ alreadyAdded: ["tote"] });
    const added = await tile("tote.jpg");
    expect(added).toHaveAttribute("aria-disabled", "true");
    expect(added).toHaveAccessibleDescription("Already added.");
    const model = await tile("Unnamed file");
    expect(model).toHaveAccessibleDescription("3D models can't be added here.");
    fireEvent.click(model);
    expect(model).toHaveAttribute("aria-checked", "false");
  });

  it("a failed load says so and tries again", async () => {
    let calls = 0;
    mockApi({
      [`GET ${files}`]: () => (++calls === 1 ? apiError(403, "forbidden") : page([file("tote")])),
    });
    open();
    expect(await screen.findByText("Your files could not be loaded.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await tile("tote.jpg")).toBeInTheDocument();
  });

  it("an empty library says what to do: upload for who may, ask the owner for a member", async () => {
    mockApi({ [`GET ${files}`]: () => page([]) });
    open();
    expect(await screen.findByText("This workspace has no files yet.")).toBeInTheDocument();
    expect(screen.getByText("Upload your first picture above.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Upload new pictures" })).toBeInTheDocument();
  });

  it("a member chooses from the files and is not offered an upload", async () => {
    mockApi({ [`GET ${files}`]: () => page([], { canManage: false }) });
    open();
    expect(
      await screen.findByText("The account's owner or an admin can upload pictures."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Upload new pictures" })).not.toBeInTheDocument();
  });

  it("searches by name and filters by kind; no match offers to show everything again", async () => {
    const requests = mockApi({
      [`GET ${files}`]: (request) => {
        const query = new URL(request.url).searchParams;
        return page(query.get("q") || query.get("kind") ? [] : [file("tote")]);
      },
    });
    open();
    await tile("tote.jpg");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "mug" } });
    expect(await screen.findByText("No files match.")).toBeInTheDocument();
    expect(requests.some((r) => new URL(r.url).searchParams.get("q") === "mug")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Show all files" }));
    await tile("tote.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Logos" }));
    await waitFor(() =>
      expect(requests.some((r) => new URL(r.url).searchParams.get("kind") === "logo")).toBe(true),
    );
    expect(screen.getByRole("button", { name: "Logos" })).toHaveAttribute("aria-pressed", "true");
  });

  it("says how many are shown of the total, and loads more", async () => {
    mockApi({
      [`GET ${files}`]: (request) =>
        new URL(request.url).searchParams.get("page") === "2"
          ? page([file("mug")], { total: 2, page: 2, pageSize: 1 })
          : page([file("tote")], { total: 2, pageSize: 1 }),
    });
    open();
    await tile("tote.jpg");
    expect(screen.getByText("Showing 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await tile("mug.jpg")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("a picture uploaded here is stored and already chosen", async () => {
    const stored: object[] = [];
    mockApi({
      [`GET ${files}`]: () => page(stored),
      [`POST ${files}`]: () => {
        stored.push(file("new"));
        return ok(file("new"), 201);
      },
      "GET /v1/me": () => apiError(401, "unauthorized"),
    });
    const { onAdd } = open();
    await screen.findByText("This workspace has no files yet.");
    const zone = screen.getByRole("group", { name: "Upload new pictures" });
    const input = zone.querySelector("input")!;
    fireEvent.change(input, { target: { files: [new File(["x"], "new.jpg", { type: "image/jpeg" })] } });
    expect(await tile("new.jpg")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ id: "new" })]);
  });

  it("an upload that does not fit in the storage left is not sent", async () => {
    const requests = mockApi({ [`GET ${files}`]: () => page([]) });
    open({ leftBytes: 0 });
    await screen.findByText("This workspace has no files yet.");
    const input = screen.getByRole("group", { name: "Upload new pictures" }).querySelector("input")!;
    fireEvent.change(input, { target: { files: [new File(["x"], "new.jpg", { type: "image/jpeg" })] } });
    expect(await screen.findByText("There isn't enough storage left for these files.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${files}`]: () => page([file("tote")]) });
    open();
    expect(await screen.findByRole("heading", { name: "إضافة صور" })).toBeInTheDocument();
    expect(screen.getByText("تم اختيار 0 من 2")).toBeInTheDocument();
  });
});

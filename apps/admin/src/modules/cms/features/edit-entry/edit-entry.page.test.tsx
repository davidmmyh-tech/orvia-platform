import { localContent } from "@orvia/content";
import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentEntry } from "../../shared/cms.service";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { EditEntryPage } from "./edit-entry.page";

const entry = (overrides: Partial<ContentEntry> = {}): ContentEntry => ({
  key: "contact",
  draftVersion: 3,
  draftUpdatedAt: "2026-01-05T09:00:00.000Z",
  draftUpdatedByName: "Test Editor",
  publishedVersion: 2,
  publishedAt: "2026-01-05T08:00:00.000Z",
  hasUnpublishedChanges: false,
  draft: structuredClone(localContent.contact),
  ...overrides,
});

const ENTRY = "/v1/admin/content/entries/contact";
const render = () => renderWithApp(<EditEntryPage entryKey="contact" back={null} />);

describe("EditEntryPage", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("shows English and Arabic side by side, and saves the draft it started from", async () => {
    const requests = mockApi({
      [`GET ${ENTRY}`]: () => ok(entry()),
      [`PUT ${ENTRY}/draft`]: async (request) => {
        const body = (await request.json()) as { content: ContentEntry["draft"] };
        return ok(entry({ draftVersion: 4, hasUnpublishedChanges: true, draft: body.content }));
      },
    });
    render();

    fireEvent.click(await screen.findByRole("button", { name: "Edit Main text" }));
    const en = await screen.findByRole("textbox", { name: "Title (English)" });
    const ar = screen.getByRole("textbox", { name: "Title (Arabic)" });
    expect(ar).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();

    fireEvent.change(en, { target: { value: "Write to us" } });
    expect(screen.getByRole("status")).toHaveTextContent("Save your changes before you publish.");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("This draft has changes that aren't live yet."));
    const put = requests.find((request) => request.method === "PUT")!;
    const body = (await put.json()) as { baseVersion: number; content: { title: { en: string } } };
    expect(body.baseVersion).toBe(3);
    expect(body.content.title).toEqual({ en: "Write to us", ar: localContent.contact.title.ar });
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    // The saved form starts locked again.
    expect(screen.queryByRole("textbox", { name: "Title (English)" })).not.toBeInTheDocument();
  });

  it("shows every section locked, as a summary, until you choose Edit", async () => {
    mockApi({ [`GET ${ENTRY}`]: () => ok(entry()) });
    render();

    expect(await screen.findByText(localContent.contact.title.en)).toBeInTheDocument();
    expect(screen.getByText(localContent.contact.title.ar)).toHaveAttribute("dir", "rtl");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("puts a section back as it was on Cancel", async () => {
    mockApi({ [`GET ${ENTRY}`]: () => ok(entry()) });
    render();

    fireEvent.click(await screen.findByRole("button", { name: "Edit Main text" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Title (English)" }), { target: { value: "Changed" } });
    expect(screen.getByRole("status")).toHaveTextContent("Save your changes before you publish.");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(localContent.contact.title.en)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled());
  });

  it("shows a conflict on the form, and an API field error under its field", async () => {
    let reply = apiError(409, "content_draft_conflict");
    mockApi({ [`GET ${ENTRY}`]: () => ok(entry()), [`PUT ${ENTRY}/draft`]: () => reply });
    render();

    fireEvent.click(await screen.findByRole("button", { name: "Edit Main text" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Note (English)" }), { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/Someone saved this page while you were editing/)).toBeInTheDocument();

    reply = { status: 400, body: { errorCode: "validation_failed", message: "x", requestId: "r", details: [{ field: "note.ar", rule: "tooLong" }] } };
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("This is too long.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Note (Arabic)" })).toHaveAttribute("aria-invalid", "true");
  });

  it("names the empty fields before publishing, without calling the API", async () => {
    const draft = structuredClone(localContent.contact);
    draft.note.ar = "";
    const requests = mockApi({ [`GET ${ENTRY}`]: () => ok(entry({ hasUnpublishedChanges: true, draft })) });
    render();

    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Fill in every field, in English and Arabic, before you publish.")).toBeInTheDocument();
    // A locked section with an error opens by itself, so the error shows.
    expect(screen.getByRole("textbox", { name: "Note (Arabic)" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Needs a fix")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST")).toBe(false);
  });

  it("publishes the saved draft version", async () => {
    const published = entry({ hasUnpublishedChanges: false, publishedVersion: 3 });
    const requests = mockApi({
      [`GET ${ENTRY}`]: () => ok(entry({ hasUnpublishedChanges: true })),
      [`POST ${ENTRY}/publish`]: () =>
        ok({ entry: published, deploy: { id: "d-1", status: "queued", attempts: 0, errorCode: null, requestedAt: "2026-01-05T09:00:00.000Z", requestedByName: "Test Editor", finishedAt: null } }, 201),
      "GET /v1/admin/content/entries": () => ok([]),
      [`GET ${ENTRY}/versions`]: () => ok([]),
      "GET /v1/admin/content/deploys": () => ok([]),
    });
    render();

    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("The draft matches what is live."));
    const post = requests.find((request) => request.method === "POST")!;
    expect(await post.json()).toEqual({ draftVersion: 3 });
  });

  it("lists items as summary rows and edits one at a time", async () => {
    mockApi({ [`GET ${ENTRY}`]: () => ok(entry()) });
    render();
    const channels = localContent.contact.channels;

    await screen.findByRole("button", { name: "Add Channel" });
    const rows = () => within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows()).toHaveLength(channels.length);
    expect(screen.getByText(channels[0]!.label.en)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    // One item opens; the others stay rows, and can't move while it is open.
    fireEvent.click(screen.getByRole("button", { name: "Edit Channel 1" }));
    expect(screen.getAllByRole("textbox", { name: "Label (English)" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Remove Channel 2" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Label (English)" }), { target: { value: "Phone" } });
    fireEvent.click(screen.getByRole("button", { name: "Done with Channel 1" }));
    expect(await screen.findByText("Phone")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    // A new item opens at once; Cancel takes it away again.
    fireEvent.click(screen.getByRole("button", { name: "Add Channel" }));
    expect(rows()).toHaveLength(channels.length + 1);
    expect(screen.getByRole("textbox", { name: "Label (English)" })).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(rows()).toHaveLength(channels.length);

    fireEvent.click(screen.getByRole("button", { name: "Remove Channel 1" }));
    expect(rows()).toHaveLength(channels.length - 1);
    expect(screen.queryByText("Phone")).not.toBeInTheDocument();
  });

  it("works in Arabic, right to left", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${ENTRY}`]: () => ok(entry()) });
    render();

    expect(await screen.findByRole("heading", { name: "صفحة التواصل" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    fireEvent.click(await screen.findByRole("button", { name: "تعديل النص الرئيسي" }));
    expect(await screen.findByRole("textbox", { name: "العنوان (العربية)" })).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("button", { name: "حفظ المسودة" })).toBeDisabled();
  });
});

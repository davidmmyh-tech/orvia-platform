import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { FeedbackItemDialog } from "./feedback-item.dialog";
import { reviewSchema } from "./feedback-item.schema";

const detail = (extra: object = {}) => ({
  id: "f1",
  createdAt: "2026-01-05T08:00:00.000Z",
  workspaceId: "w1",
  workspaceName: "Test Business 1",
  outputKind: "chat_reply",
  action: "chat",
  model: "anthropic:claude@haiku-4.5",
  provider: "simulated",
  role: null,
  rating: "not_good",
  reportReason: "wrong_facts",
  notesStart: "The price is invented.",
  notes: "The price is invented.\nSecond line.",
  status: "new",
  givenBy: "Test Member",
  credits: 3,
  output: { content: "Our spring offer is $5.", status: "complete", createdAt: "2026-01-05T07:59:00.000Z" },
  staffNote: null,
  reviewedAt: null,
  reviewedBy: null,
  ...extra,
});
const ITEM = "/v1/admin/ai-feedback/f1";

describe("the internal note", () => {
  it("is optional, trimmed, and at most 2,000 characters", () => {
    expect(reviewSchema.parse({ staffNote: "  Known issue.  " })).toEqual({ staffNote: "Known issue." });
    expect(reviewSchema.safeParse({ staffNote: "" }).success).toBe(true);
    expect(reviewSchema.safeParse({ staffNote: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("FeedbackItemDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the item with its output and notes; what was asked is read only on request", async () => {
    const requests = mockApi({ [`GET ${ITEM}`]: () => ok(detail()), [`POST ${ITEM}/request-view`]: () => ok({ request: "A caption with our price" }) });
    renderWithApp(<FeedbackItemDialog feedbackId="f1" canDelete={false} onClose={() => {}} />);
    expect(await screen.findByText("Our spring offer is $5.")).toBeInTheDocument();
    expect(screen.getByText(/Second line\./)).toBeInTheDocument();
    expect(screen.getByText(/by Test Member/)).toBeInTheDocument();
    expect(screen.getByText("Wrong or invented facts or prices")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete item" })).not.toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Show request" }));
    expect(await screen.findByText("A caption with our price")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show request" })).not.toBeInTheDocument();
  });

  it("marks it reviewed with an internal note", async () => {
    const requests = mockApi({
      [`GET ${ITEM}`]: () => ok(detail()),
      [`POST ${ITEM}/review`]: () => ok(detail({ status: "reviewed", staffNote: "Known issue.", reviewedAt: "2026-01-06T09:00:00.000Z", reviewedBy: "Test Admin" })),
      "GET /v1/admin/ai-feedback": () => ok({ items: [], total: 0, page: 1, pageSize: 50 }),
    });
    renderWithApp(<FeedbackItemDialog feedbackId="f1" canDelete onClose={() => {}} />);
    fireEvent.change(await screen.findByLabelText("Internal note"), { target: { value: " Known issue. " } });
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed" }));
    expect(await screen.findByRole("button", { name: "Save note" })).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ staffNote: "Known issue." });
    expect(screen.getByText(/by Test Admin/)).toBeInTheDocument();
    expect(screen.getByLabelText("Internal note")).toHaveValue("Known issue.");
  });

  it("lets an admin delete it after confirming, and says when the output is gone", async () => {
    const requests = mockApi({ [`GET ${ITEM}`]: () => ok(detail({ output: null, givenBy: null })), [`DELETE ${ITEM}`]: () => ({ status: 204 }) });
    const onClose = vi.fn();
    renderWithApp(<FeedbackItemDialog feedbackId="f1" canDelete onClose={onClose} />);
    expect(await screen.findByText("The output was deleted. The feedback stays.")).toBeInTheDocument();
    expect(screen.getByText(/by a deleted person/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete item" }));
    expect(requests.some((r) => r.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("says when the item cannot be read", async () => {
    mockApi({ [`GET ${ITEM}`]: () => apiError(404, "not_found") });
    renderWithApp(<FeedbackItemDialog feedbackId="f1" canDelete onClose={() => {}} />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

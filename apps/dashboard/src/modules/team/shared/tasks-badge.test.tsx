import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { TasksBadge } from "./tasks-badge";

const TASKS = "GET /v1/workspaces/w1/team/tasks";
const badge = <TasksBadge workspaceId="w1" />;

/** plan-and-tasks.md, Tasks */
describe("TasksBadge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it.each([
    [3, "3 tasks waiting for you"],
    [1, "1 task waiting for you"],
  ])("counts %i beside Tasks in the menu", async (needsYou, name) => {
    mockApi({ [TASKS]: () => ok({ items: [], needsYou }) });
    await renderWithRouter(badge, "/w/w1/chat");
    expect(await screen.findByLabelText(name)).toHaveTextContent(new RegExp(`^${String(needsYou)}$`));
  });

  it("shows nothing when none wait, while it loads and when it did not load", async () => {
    const requests = mockApi({ [TASKS]: () => ok({ items: [], needsYou: 0 }) });
    const first = await renderWithRouter(badge, "/w/w1/chat");
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    await vi.waitFor(() => expect(first.container.querySelector("[aria-label]")).toBeNull());
    first.unmount();
    mockApi({ [TASKS]: () => apiError(500, "internal_error") });
    const second = await renderWithRouter(badge, "/w/w1/chat");
    expect(second.container.querySelector("[aria-label]")).toBeNull();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [TASKS]: () => ok({ items: [], needsYou: 3 }) });
    await renderWithRouter(badge, "/w/w1/chat");
    expect(await screen.findByLabelText(/مهام مستنياك$/)).toBeInTheDocument();
  });
});

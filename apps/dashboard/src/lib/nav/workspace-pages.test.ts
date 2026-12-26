import { describe, expect, it } from "vitest";
import { currentPageId, NAV_GROUPS, type NavContext, navGroupsFor, pagesFor, WORKSPACE_PAGES } from "./workspace-pages";

const all: NavContext = { role: "owner", flags: { team: true, publishing: true, brief: true, brand: true, sites: true, messages: true, storePayments: false } };
const none: NavContext = { role: "member", flags: { team: false, publishing: false, brief: false, brand: false, sites: false, messages: false, storePayments: false } };

describe("the current page", () => {
  const pages = pagesFor(all);
  const at = (path: string) => currentPageId(pages, "w1", path);

  it("is the deepest page the path is under, so a page and the one above it are never both marked", () => {
    expect(at("/w/w1/team/tasks")).toBe("tasks");
    expect(at("/w/w1/team")).toBe("team");
    expect(at("/w/w1/team/social/work")).toBe("team");
    expect(at("/w/w1/campaigns/c1/")).toBe("campaigns");
  });

  it("marks the Team chat, the workspace's home, only on itself", () => {
    expect(at("/w/w1")).toBe("chat");
    expect(at("/w/w1/dashboard")).toBe("dashboard");
    expect(at("/w/w1/settings-elsewhere")).toBeNull();
  });
});

describe("the side menu's groups", () => {
  it("keeps the chat and the Dashboard above the groups, and every other page in one", () => {
    expect(WORKSPACE_PAGES.filter((page) => !page.group).map((page) => page.id)).toEqual(["chat", "dashboard"]);
  });

  it("lists the pages in the groups' order, so the search and the menu agree", () => {
    const order = WORKSPACE_PAGES.filter((page) => page.group).map((page) => NAV_GROUPS.indexOf(page.group!));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("keeps what is not built yet together, apart from the pages that work", () => {
    for (const page of WORKSPACE_PAGES) expect(Boolean(page.soon)).toBe(page.group === "soon");
  });

  it("shows online payment as coming only until staff open it", () => {
    const ids = (storePayments: boolean) => pagesFor({ ...all, flags: { ...all.flags, storePayments } }).map((page) => page.id);
    expect(ids(false)).toContain("online-payment");
    expect(ids(true)).not.toContain("online-payment");
  });

  it("draws every page a person sees, once, in its group", () => {
    const menu = navGroupsFor(all);
    expect(menu.groups.map((group) => group.id)).toEqual([...NAV_GROUPS]);
    expect([...menu.top, ...menu.groups.flatMap((group) => group.pages)].map((page) => page.id)).toEqual(pagesFor(all).map((page) => page.id));
  });

  it("leaves out a group with no page this person sees", () => {
    const menu = navGroupsFor(none);
    expect(menu.top.map((page) => page.id)).toEqual(["chat", "dashboard"]);
    expect(menu.groups).toEqual([{ id: "work", pages: [expect.objectContaining({ id: "campaigns" })] }]);
  });
});

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useNavGroups } from "./use-nav-groups";
import type { NavGroup } from "./workspace-pages";

beforeEach(() => window.localStorage.clear());

const render = (current: NavGroup | undefined) => renderHook(({ group }) => useNavGroups(group), { initialProps: { group: current } });

describe("the side menu's open groups", () => {
  it("opens only the group of the page you are on, until you choose", () => {
    const { result } = render("store");
    expect(result.current.isOpen("store")).toBe(true);
    expect(result.current.isOpen("work")).toBe(false);
  });

  it("keeps what you open and close, in this browser", () => {
    const first = render(undefined);
    act(() => first.result.current.setOpen("social", true));
    first.unmount();
    expect(render(undefined).result.current.isOpen("social")).toBe(true);
  });

  it("opens a group you closed when you reach a page in it", () => {
    const { result, rerender } = render("work");
    act(() => result.current.setOpen("selling", false));
    rerender({ group: "selling" });
    expect(result.current.isOpen("selling")).toBe(true);
  });

  it("lets you close the group you are in", () => {
    const { result } = render("work");
    act(() => result.current.setOpen("work", false));
    expect(result.current.isOpen("work")).toBe(false);
  });

  it("ignores what it cannot read", () => {
    window.localStorage.setItem("orvistra.nav.groups", "not json");
    expect(render(undefined).result.current.isOpen("work")).toBe(false);
  });
});

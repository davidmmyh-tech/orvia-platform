import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useHiddenGroups } from "./use-hidden-groups";

beforeEach(() => window.localStorage.clear());

describe("the side-menu groups a person hides", () => {
  it("hides nothing until the person chooses to", () => {
    const { result } = renderHook(() => useHiddenGroups("w1"));
    expect(result.current.any).toBe(false);
    expect(result.current.isHidden("store")).toBe(false);
  });

  it("keeps the choice in this browser, for that workspace alone, and shows a group again", () => {
    const first = renderHook(() => useHiddenGroups("w1"));
    act(() => first.result.current.setHidden("store", true));
    act(() => first.result.current.setHidden("selling", true));
    expect(first.result.current.any).toBe(true);
    first.unmount();

    const again = renderHook(() => useHiddenGroups("w1"));
    expect(again.result.current.isHidden("store")).toBe(true);
    expect(again.result.current.isHidden("selling")).toBe(true);
    expect(again.result.current.isHidden("social")).toBe(false);
    // Another workspace is its own: a store hidden in one still shows in the other.
    expect(renderHook(() => useHiddenGroups("w2")).result.current.isHidden("store")).toBe(false);

    act(() => again.result.current.setHidden("store", false));
    act(() => again.result.current.setHidden("selling", false));
    expect(again.result.current.any).toBe(false);
    expect(window.localStorage.getItem("orvistra.nav.hidden")).toBe("{}");
  });

  it("ignores what it cannot read, and a group it no longer has", () => {
    window.localStorage.setItem("orvistra.nav.hidden", "not json");
    expect(renderHook(() => useHiddenGroups("w1")).result.current.any).toBe(false);
    window.localStorage.setItem("orvistra.nav.hidden", JSON.stringify({ w1: ["gone", "social"], w2: "x" }));
    const { result } = renderHook(() => useHiddenGroups("w1"));
    expect(result.current.isHidden("social")).toBe(true);
    expect(renderHook(() => useHiddenGroups("w2")).result.current.any).toBe(false);
  });
});

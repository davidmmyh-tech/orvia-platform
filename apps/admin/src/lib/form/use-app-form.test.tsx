import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAppForm } from "./use-app-form";

type Values = { title: string; password: string };
const defaults: Values = { title: "", password: "" };
const KEY = "orvia-admin-draft:campaign";
const stored = () => JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Values> | null;

function type(form: ReturnType<typeof useAppForm<Values>>, values: Partial<Values>) {
  act(() => {
    for (const [name, value] of Object.entries(values)) form.setValue(name as keyof Values, value!, { shouldDirty: true });
  });
  act(() => vi.advanceTimersByTime(250));
}

describe("useAppForm drafts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("stores nothing unless the form opts in", () => {
    const { result, unmount } = renderHook(() => useAppForm<Values>({ defaultValues: defaults }));
    type(result.current, { title: "Spring launch" });
    unmount();
    expect(window.localStorage.length).toBe(0);
  });

  it("keeps what was typed, without the password, through a close, and restores it", () => {
    const first = renderHook(() => useAppForm<Values>({ draftKey: "campaign", defaultValues: defaults }));
    type(first.result.current, { title: "Spring launch", password: "secret-password-1" });
    expect(stored()).toEqual({ title: "Spring launch" });
    first.unmount();

    const second = renderHook(() => useAppForm<Values>({ draftKey: "campaign", defaultValues: defaults }));
    expect(second.result.current.getValues()).toEqual({ title: "Spring launch", password: "" });
  });

  it("clears the draft after a successful save", async () => {
    const { result, unmount } = renderHook(() => useAppForm<Values>({ draftKey: "campaign", defaultValues: defaults }));
    type(result.current, { title: "Spring launch" });
    await act(() => result.current.handleSubmit(() => {})());
    unmount();
    expect(stored()).toBeNull();
  });

  it("keeps the draft when the save fails", async () => {
    const { result, unmount } = renderHook(() => useAppForm<Values>({ draftKey: "campaign", defaultValues: defaults }));
    type(result.current, { title: "Spring launch" });
    await act(() => result.current.handleSubmit(() => {})());
    act(() => result.current.setServerErrors(new TypeError("Failed to fetch")));
    unmount();
    expect(stored()).toEqual({ title: "Spring launch" });
  });

  it("removes the draft when the values return to the defaults", () => {
    const { result } = renderHook(() => useAppForm<Values>({ draftKey: "campaign", defaultValues: defaults }));
    type(result.current, { title: "Spring launch" });
    type(result.current, { title: "" });
    expect(stored()).toBeNull();
  });
});

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { emitRealtime, useRealtimeEvent } from "./realtime";

describe("useRealtimeEvent", () => {
  it("hears its event while mounted, and nothing after", () => {
    const heard = vi.fn();
    const { unmount } = renderHook(() => useRealtimeEvent("inbox.changed", heard));
    emitRealtime("ready");
    emitRealtime("inbox.changed", { workspaceId: "w1" });
    expect(heard).toHaveBeenCalledExactlyOnceWith({ workspaceId: "w1" });
    unmount();
    emitRealtime("inbox.changed", { workspaceId: "w1" });
    expect(heard).toHaveBeenCalledOnce();
  });
});

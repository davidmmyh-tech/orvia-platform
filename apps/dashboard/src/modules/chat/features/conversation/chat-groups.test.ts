import { describe, expect, it } from "vitest";
import { groupChats, groupOf } from "./chat-groups";

const now = new Date(2026, 11, 23, 15, 0, 0);
const at = (daysAgo: number, hour = 12) => new Date(2026, 11, 23 - daysAgo, hour).toISOString();

describe("the chat list's groups", () => {
  it("puts a chat under the day it last changed, by calendar days", () => {
    expect(groupOf(at(0, 0), now)).toBe("today");
    expect(groupOf(at(1, 23), now)).toBe("yesterday");
    expect(groupOf(at(2), now)).toBe("week");
    expect(groupOf(at(7, 1), now)).toBe("week");
    expect(groupOf(at(8, 23), now)).toBe("earlier");
  });

  it("leaves out the groups with no chat and keeps the list's order", () => {
    const items = [{ id: "a", updatedAt: at(0) }, { id: "b", updatedAt: at(0, 9) }, { id: "c", updatedAt: at(30) }];
    expect(groupChats(items, now)).toEqual([
      { group: "today", items: [items[0], items[1]] },
      { group: "earlier", items: [items[2]] },
    ]);
    expect(groupChats([], now)).toEqual([]);
  });
});

import { DEFAULT_CHAT_HOURS } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { backAt, chatCookie, chatPictureOf, chatProblemOf, chatToken, pictureProblem } from "./chat-rules";

describe("chat rules", () => {
  it("keeps a token in a cookie on the store's host for a day, and sends on only what looks like one", () => {
    expect(chatCookie("t".repeat(43), true)).toBe(`orvistra_chat=${"t".repeat(43)}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure`);
    expect(chatToken("t".repeat(43))).toBe("t".repeat(43));
    expect(chatToken("not a token")).toBeNull();
    expect(chatToken(undefined)).toBeNull();
  });

  it("reads a picture's address", () => {
    expect(chatPictureOf("/api/chat/pictures/3f2b1c4d-0000-4000-8000-000000000001")).toBe("3f2b1c4d-0000-4000-8000-000000000001");
    expect(chatPictureOf("/api/chat/pictures/../store")).toBeNull();
    expect(chatPictureOf("/api/chat")).toBeNull();
  });

  it("says what a refusal means", () => {
    expect(chatProblemOf(429, "rate_limited")).toBe("tooMany");
    expect(chatProblemOf(413, undefined)).toBe("pictureTooLarge");
    expect(chatProblemOf(415, "file_type_unsupported")).toBe("pictureUnsupported");
    expect(chatProblemOf(404, "store_chat_not_found")).toBe("gone");
    expect(chatProblemOf(409, "store_chat_away")).toBe("away");
    expect(chatProblemOf(403, "store_messages_closed")).toBe("off");
    expect(chatProblemOf(503, undefined)).toBe("failed");
  });

  it("checks a picture before sending it", () => {
    expect(pictureProblem({ size: 1000, type: "image/png" })).toBeNull();
    expect(pictureProblem({ size: 1000, type: "image/gif" })).toBe("pictureUnsupported");
    expect(pictureProblem({ size: 11 * 1024 * 1024, type: "image/jpeg" })).toBe("pictureTooLarge");
  });

  it("says when the store is back, in the page's language", () => {
    // Thursday 2026-12-24, 19:00 in Cairo: back on Sunday at 10:00.
    const thursdayEvening = new Date("2026-12-24T17:00:00Z");
    expect(backAt(DEFAULT_CHAT_HOURS, thursdayEvening, "Africa/Cairo", "en")).toEqual({ day: "Sunday", time: "10:00" });
    expect(backAt(DEFAULT_CHAT_HOURS, thursdayEvening, "Africa/Cairo", "ar")).toEqual({ day: "الأحد", time: "10:00" });
  });
});

import { askContactIn, chatOrder, resumable, unanswered } from "./chat-rules";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 22, 10, minutes));
const chat = (over: Partial<Parameters<typeof unanswered>[0]> = {}) => ({ status: "open" as const, waitingSince: at(0), email: null, phone: null, ...over });

describe("chat rules", () => {
  it("asks for a contact after 5 minutes without an answer, and never once one is left", () => {
    expect(askContactIn(chat(), at(1))).toBe(240);
    expect(askContactIn(chat(), at(6))).toBe(0);
    expect(askContactIn(chat({ phone: "+201000000001" }), at(6))).toBeNull();
    expect(askContactIn(chat({ waitingSince: null }), at(6))).toBeNull();
    expect(askContactIn(chat({ status: "closed" }), at(6))).toBeNull();
  });

  it("calls a chat unanswered after 5 minutes, contact or not", () => {
    expect(unanswered(chat(), at(4))).toBe(false);
    expect(unanswered(chat({ email: "shopper@example.test" }), at(5))).toBe(true);
  });

  it("finds a chat again within a day of its last line, while it is open", () => {
    expect(resumable({ status: "open", lastLineAt: at(0) }, new Date(at(0).getTime() + 23 * 3_600_000))).toBe(true);
    expect(resumable({ status: "open", lastLineAt: at(0) }, new Date(at(0).getTime() + 24 * 3_600_000))).toBe(false);
    expect(resumable({ status: "closed", lastLineAt: at(0) }, at(1))).toBe(false);
  });

  it("lists unanswered chats first, the longest wait first, then the latest, then closed ones", () => {
    const rows = [
      { id: "a", ...chat({ waitingSince: null }), lastLineAt: at(20) },
      { id: "b", ...chat({ waitingSince: at(2) }), lastLineAt: at(2) },
      { id: "c", ...chat({ status: "closed", waitingSince: null }), lastLineAt: at(25) },
      { id: "d", ...chat({ waitingSince: at(1) }), lastLineAt: at(1) },
      { id: "e", ...chat({ waitingSince: at(18) }), lastLineAt: at(18) },
    ];
    expect(chatOrder(rows, at(21)).map((row) => row.id)).toEqual(["d", "b", "a", "e", "c"]);
  });
});

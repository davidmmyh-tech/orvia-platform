import { isNamed, type Suggestion, suggested, weekOf } from "./suggestion-rules";

const one = (kind: Suggestion["kind"], ref: string): Suggestion => ({ kind, ref, name: { en: "", ar: "" }, at: null });

describe("suggestions", () => {
  it("gives one of a kind, what matters most first, three at most", () => {
    const found = [one("quiet_week", "w"), one("new_product", "p1"), one("new_product", "p2"), one("discount_starting", "d1"), one("discount_ending", "d2")];
    expect(suggested(found).map((each) => each.ref)).toEqual(["d2", "d1", "p1"]);
    expect(suggested([])).toEqual([]);
  });
  it("knows when a campaign already names it, in either language and whatever the case", () => {
    expect(isNamed(["Leather Tote", "شنطة جلد"], ["Sell the  leather tote before Eid"])).toBe(true);
    expect(isNamed(["Leather Tote", "شنطة جلد"], ["حملة على شنطة جلد"])).toBe(true);
    expect(isNamed(["Leather Tote", ""], ["Spring sale"])).toBe(false);
    expect(isNamed(["", null], ["Spring sale"])).toBe(false);
  });
  it("names a week by its Monday", () => {
    expect(weekOf(new Date("2026-12-21T00:00:00Z"))).toBe("2026-12-21");
    expect(weekOf(new Date("2026-12-27T23:00:00Z"))).toBe("2026-12-21");
    expect(weekOf(new Date("2026-12-28T00:00:00Z"))).toBe("2026-12-28");
  });
});

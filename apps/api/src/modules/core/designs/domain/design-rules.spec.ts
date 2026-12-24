import { acceptedStatus, daysAfter, DELIVER_DAYS, freeDesignsLeft, isEnded, isStuck, mayAskChanges, PAY_DAYS, referenceUrl, timedOut } from "./design-rules";

const NOW = new Date("2027-01-10T12:00:00.000Z");

describe("design rules", () => {
  it("counts free designs from gifts and a package, less those spent, never below 0", () => {
    expect(freeDesignsLeft(1, 0, 0)).toBe(1);
    expect(freeDesignsLeft(1, 2, 1)).toBe(2);
    expect(freeDesignsLeft(0, 0, 0)).toBe(0);
    // A gift taken back after it was spent leaves nothing to give back.
    expect(freeDesignsLeft(0, 0, 1)).toBe(0);
  });

  it("sends an accepted request to work with a free design, else to payment", () => {
    expect(acceptedStatus(true)).toBe("in_progress");
    expect(acceptedStatus(false)).toBe("awaiting_payment");
  });

  it("allows one round of changes, while the design is ready the first time", () => {
    expect(mayAskChanges("ready", null)).toBe(true);
    expect(mayAskChanges("ready", NOW)).toBe(false);
    expect(mayAskChanges("in_progress", null)).toBe(false);
    expect(mayAskChanges("delivered", null)).toBe(false);
  });

  it("cancels an unpaid request after 7 days and delivers a ready one after 14", () => {
    expect(timedOut("awaiting_payment", daysAfter(NOW, -PAY_DAYS), NOW)).toBe("cancel");
    expect(timedOut("awaiting_payment", daysAfter(NOW, -PAY_DAYS + 1), NOW)).toBeNull();
    expect(timedOut("ready", daysAfter(NOW, -DELIVER_DAYS), NOW)).toBe("deliver");
    expect(timedOut("ready", daysAfter(NOW, -1), NOW)).toBeNull();
    expect(timedOut("in_progress", daysAfter(NOW, -100), NOW)).toBeNull();
  });

  it("marks a request stuck once it waits too long in review or work, never once it ended", () => {
    expect(isStuck("submitted", daysAfter(NOW, -3), NOW)).toBe(true);
    expect(isStuck("submitted", daysAfter(NOW, -2), NOW)).toBe(false);
    expect(isStuck("in_progress", daysAfter(NOW, -21), NOW)).toBe(true);
    expect(isStuck("delivered", daysAfter(NOW, -400), NOW)).toBe(false);
    expect(isEnded("declined")).toBe(true);
    expect(isEnded("ready")).toBe(false);
  });

  it("takes a reference's link only as an http or https address", () => {
    expect(referenceUrl(" https://example.com/shop ")).toBe("https://example.com/shop");
    expect(referenceUrl("http://example.com")).toBe("http://example.com/");
    expect(referenceUrl("javascript:alert(1)")).toBeNull();
    expect(referenceUrl("not a link")).toBeNull();
    expect(referenceUrl("")).toBeNull();
    expect(referenceUrl(undefined)).toBeNull();
  });
});

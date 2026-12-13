import { describe, expect, it } from "vitest";
import { websiteHref } from "./website";

describe("websiteHref", () => {
  it("leads to the website's home in the page's language", () => {
    expect(websiteHref("en")).toBe("http://localhost:3000/");
    expect(websiteHref("ar")).toBe("http://localhost:3000/ar");
  });
});

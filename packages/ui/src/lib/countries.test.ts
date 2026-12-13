import { describe, expect, it } from "vitest";
import { countryOptions, filterCountries, foldForSearch } from "./countries";

describe("countries", () => {
  it("names every country in the page's language, sorted", () => {
    const en = countryOptions("en");
    expect(en.find((c) => c.code === "EG")?.name).toBe("Egypt");
    expect(en.map((c) => c.name)).toEqual([...en.map((c) => c.name)].sort((a, b) => a.localeCompare(b, "en")));
    expect(countryOptions("ar").find((c) => c.code === "EG")?.name).toBe("مصر");
  });

  it("ignores case, accents and Arabic diacritics", () => {
    expect(foldForSearch(" Côte ")).toBe("cote");
    expect(foldForSearch("مِصْر")).toBe("مصر");
  });

  it("finds by part of the name, or by the exact code", () => {
    const en = countryOptions("en");
    expect(filterCountries(en, "egy").map((c) => c.code)).toEqual(["EG"]);
    expect(filterCountries(en, "cote").map((c) => c.code)).toContain("CI");
    expect(filterCountries(en, "us").map((c) => c.code)).toContain("US");
    expect(filterCountries(en, "")).toHaveLength(en.length);
    expect(filterCountries(countryOptions("ar"), "مصر").map((c) => c.code)).toEqual(["EG"]);
  });
});

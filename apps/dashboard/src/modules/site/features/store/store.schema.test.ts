import { describe, expect, it } from "vitest";
import type { Store } from "../../shared/site.service";
import { couldBeSlug, storeSchema, storeValues, withLanguage } from "./store.schema";

const draft: Store = {
  id: "s1",
  setUp: false,
  slug: null,
  host: null,
  ownHost: null,
  url: null,
  domain: "stores.test",
  slugHoldDays: 90,
  languages: [],
  defaultLanguage: null,
  state: "draft",
  publish: { allowed: false, refusal: "store_not_set_up" },
  website: { on: false, given: false },
  suggested: { slug: "test-business-1" },
  canEdit: true,
};
const facts = { slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "ar" };
const problem = (values: object) => storeSchema.safeParse({ ...facts, ...values }).error?.issues[0];

describe("the store form's rules", () => {
  it("takes an address of 3 to 40 lowercase letters, digits and single hyphens", () => {
    expect(storeSchema.safeParse(facts).success).toBe(true);
    expect(problem({ slug: "" })?.message).toBe("validation.required");
    for (const slug of ["Test-Store", "test--store", "-test", "test-", "test store", "متجر"])
      expect(problem({ slug })?.message).toBe("site.slug.invalid");
    expect(problem({ slug: "ab" })?.message).toBe("site.slug.too_short");
    expect(problem({ slug: "a".repeat(41) })?.message).toBe("site.slug.too_long");
    expect(storeSchema.safeParse({ ...facts, slug: "a".repeat(40) }).success).toBe(true);
  });

  it("needs at least one language, and a default that is one of them", () => {
    expect(problem({ languages: [] })?.message).toBe("validation.pickOne");
    expect(problem({ languages: ["en"], defaultLanguage: "ar" })).toMatchObject({
      path: ["defaultLanguage"],
      message: "site.defaultLanguage.notChosen",
    });
  });

  it("opens with what is offered before set-up, and the store's facts after", () => {
    expect(storeValues(draft, "ar")).toEqual({
      slug: "test-business-1",
      languages: ["ar"],
      defaultLanguage: "ar",
    });
    expect(storeValues({ ...draft, suggested: { slug: null } }, "en")).toEqual({
      slug: "",
      languages: ["en"],
      defaultLanguage: "en",
    });
    const setUp: Store = {
      ...draft,
      setUp: true,
      slug: "test-store-1",
      languages: ["en", "ar"],
      defaultLanguage: "ar",
      suggested: null,
    };
    expect(storeValues(setUp, "en")).toEqual(facts);
  });

  it("keeps the default language among the chosen ones", () => {
    expect(withLanguage({ languages: ["en", "ar"], defaultLanguage: "ar" }, "ar", false)).toEqual({
      languages: ["en"],
      defaultLanguage: "en",
    });
    expect(withLanguage({ languages: ["ar"], defaultLanguage: "ar" }, "en", true)).toEqual({
      languages: ["en", "ar"],
      defaultLanguage: "ar",
    });
    expect(withLanguage({ languages: ["en"], defaultLanguage: "en" }, "en", false)).toEqual({
      languages: [],
      defaultLanguage: "en",
    });
  });

  it("asks about an address only when it could be one", () => {
    expect(couldBeSlug("test-store-1")).toBe(true);
    for (const text of ["", "ab", "Test", "test-", "a".repeat(41)])
      expect(couldBeSlug(text)).toBe(false);
  });
});

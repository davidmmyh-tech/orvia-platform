import { describe, expect, it } from "vitest";
import { localContent } from "./local";
import { localPackages } from "./packages";
import { contentKeys, contentSchemas, emptyStringPaths, hrefSchema, isContentKey, publicPackageSchema, publicPackagesSchema, publishedContentSchema } from "./schemas";

describe("content schemas", () => {
  it("accept the local content, which seeds the CMS", () => {
    for (const key of contentKeys) {
      expect(contentSchemas[key].safeParse(localContent[key]).success).toBe(true);
    }
    expect(publishedContentSchema.safeParse(localContent).success).toBe(true);
  });

  it("refuse unknown fields and wrong types, with the field path", () => {
    const result = contentSchemas.contact.safeParse({
      ...localContent.contact,
      extra: true,
      channels: [{ ...localContent.contact.channels[0], label: "yes" }],
    });
    expect(result.success).toBe(false);
    const paths = result.error!.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["", "channels.0.label"]));
  });

  it("accept internal, https and mailto links; an empty link only as a draft", () => {
    for (const href of ["#how", "/privacy", "/", "https://example.com/a", "mailto:test@example.com", ""]) {
      expect(hrefSchema.safeParse(href).success).toBe(true);
    }
    for (const href of ["javascript:alert(1)", "http://example.com", "privacy"]) {
      expect(hrefSchema.safeParse(href).success).toBe(false);
    }
  });

  it("knows its entry keys", () => {
    expect(isContentKey("legal.terms")).toBe(true);
    expect(isContentKey("toString")).toBe(false);
  });
});

describe("emptyStringPaths", () => {
  it("lists every empty string by path, which blocks publishing", () => {
    const value = { title: { en: "Title", ar: " " }, links: [{ label: { en: "", ar: "x" }, href: "" }], price: 0 };
    expect(emptyStringPaths(value)).toEqual(["title.ar", "links.0.label.en", "links.0.href"]);
  });

  it("finds none in the local content", () => {
    expect(emptyStringPaths(localContent)).toEqual([]);
  });
});

describe("pricing on the packages pages", () => {
  it("accept the placeholder packages and section text", () => {
    expect(publicPackagesSchema.safeParse(localPackages).success).toBe(true);
    expect(emptyStringPaths(localPackages.text)).toEqual([]);
  });

  it("read a package with no extras as offering none, and refuse a price of 0", () => {
    const { extras: _, ...before } = localPackages.packages[0]!;
    expect(publicPackageSchema.parse(before).extras).toEqual({ workspaces: null, websites: null, aiCredits: null });
    const free = { workspaces: { monthlyPrice: 0, max: 50 }, aiCredits: null };
    expect(publicPackageSchema.safeParse({ ...before, extras: free }).success).toBe(false);
  });

  it("are no longer a CMS entry", () => {
    expect(isContentKey("pricing")).toBe(false);
  });
});

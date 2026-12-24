import { describe, expect, it } from "vitest";
import { designRequestSchema, isReferenceUrl, toDesignRequest } from "./design-request.schema";

const picture = new File([new Uint8Array([1])], "ref.png", { type: "image/png" });

describe("the design request form", () => {
  it("takes only http and https links, and none", () => {
    expect(isReferenceUrl("https://example.com")).toBe(true);
    expect(isReferenceUrl(" http://example.com/a ")).toBe(true);
    expect(isReferenceUrl("")).toBe(true);
    expect(isReferenceUrl("javascript:alert(1)")).toBe(false);
    expect(isReferenceUrl("example.com")).toBe(false);
  });

  it("needs 1 to 10 references, each with a link or a picture and a note", () => {
    const base = { pages: [], notes: "" };
    expect(designRequestSchema.safeParse({ ...base, references: [] }).success).toBe(false);
    expect(
      designRequestSchema.safeParse({
        ...base,
        references: [{ url: "", note: "x", picture: null }],
      }).success,
    ).toBe(false);
    expect(
      designRequestSchema.safeParse({ ...base, references: [{ url: "", note: "x", picture }] })
        .success,
    ).toBe(true);
    expect(
      designRequestSchema.safeParse({
        ...base,
        references: [{ url: "https://example.com", note: " ", picture: null }],
      }).success,
    ).toBe(false);
    const eleven = Array.from({ length: 11 }, () => ({
      url: "https://example.com",
      note: "x",
      picture: null,
    }));
    expect(designRequestSchema.safeParse({ ...base, references: eleven }).success).toBe(false);
  });

  it("sends each reference with its uploaded picture's id and no empty link", () => {
    const values = {
      pages: ["home" as const],
      notes: "  Calm.  ",
      references: [
        { url: " ", note: " Colours ", picture },
        { url: "https://example.com", note: "Layout", picture: null },
      ],
    };
    expect(toDesignRequest(values, ["f1", null])).toEqual({
      pages: ["home"],
      notes: "Calm.",
      references: [
        { pictureId: "f1", note: "Colours" },
        { url: "https://example.com", note: "Layout" },
      ],
    });
  });
});

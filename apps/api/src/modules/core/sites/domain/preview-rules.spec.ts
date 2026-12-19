import { isPreviewToken, newPreviewToken, previewUrl } from "./preview-rules";

describe("preview link rules", () => {
  it("makes a new token each time, in the shape the filter takes", () => {
    const tokens = new Set(Array.from({ length: 50 }, newPreviewToken));
    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(isPreviewToken(token)).toBe(true);
  });

  it("refuses anything that is not a token before it is looked up", () => {
    for (const text of ["", "test-store-1", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}/`, `${"a".repeat(42)}.`, `${"a".repeat(42)}%`]) expect(isPreviewToken(text)).toBe(false);
  });

  it("puts the token first on the preview host, whatever the setting ends with", () => {
    const token = "a".repeat(43);
    expect(previewUrl("https://preview.stores.test", token)).toBe(`https://preview.stores.test/${token}`);
    expect(previewUrl("http://preview.localhost:3001/", token)).toBe(`http://preview.localhost:3001/${token}`);
  });
});

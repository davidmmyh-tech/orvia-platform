import { describe, expect, it } from "vitest";
import { isPreviewHost, previewFraming, previewPath, previewRequest } from "./preview-rules";

const token = "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0_-U";

describe("previewFraming", () => {
  it("lets only the editor's origins frame a preview, and nobody when none is set", () => {
    expect(previewFraming(["https://app.orvistra.test", "http://localhost:5173"])).toBe("frame-ancestors https://app.orvistra.test http://localhost:5173");
    expect(previewFraming([])).toBe("frame-ancestors 'none'");
  });
});

describe("the preview host", () => {
  it("is preview.<stores domain>, whatever the port and the case", () => {
    expect(isPreviewHost("preview.stores.test", "stores.test")).toBe(true);
    expect(isPreviewHost("Preview.Stores.Test:3001", "stores.test")).toBe(true);
    for (const host of ["stores.test", "test-store-1.stores.test", "preview.example.test", "a.preview.stores.test", "preview-1.stores.test", null]) {
      expect(isPreviewHost(host, "stores.test")).toBe(false);
    }
  });
});

describe("a preview's address", () => {
  it("has the token first and the page after it", () => {
    expect(token).toHaveLength(43);
    expect(previewRequest(`/${token}`)).toEqual({ token, rest: "" });
    expect(previewRequest(`/${token}/`)).toEqual({ token, rest: "" });
    expect(previewRequest(`/${token}/products/chair`)).toEqual({ token, rest: "/products/chair" });
  });

  it("is refused when the first segment is no token", () => {
    for (const path of ["/", "/test-store-1", `/${token.slice(1)}`, `/${token}x`, `/x/${token}`, `/${token.slice(0, 42)}.`]) expect(previewRequest(path)).toBeNull();
  });

  it("lives under /preview inside the app", () => {
    expect(previewPath(token, "")).toBe(`/preview/${token}`);
    expect(previewPath(token, "/about")).toBe(`/preview/${token}/about`);
  });
});

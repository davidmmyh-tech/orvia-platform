/**
 * The formats a 3D model is downloaded in. The team makes a GLB; the others are written from it in
 * the browser, so they exist whatever model made the file. Pure.
 */
export const MODEL_FORMATS = ["glb", "usdz", "obj", "stl", "ply"] as const;
export type ModelFormat = (typeof MODEL_FORMATS)[number];

export const MODEL_MIME: Record<ModelFormat, string> = {
  glb: "model/gltf-binary",
  usdz: "model/vnd.usdz+zip",
  obj: "model/obj",
  stl: "model/stl",
  ply: "application/octet-stream",
};

/** A file name for a download: `name` made safe, with the format's ending. */
export const modelFileName = (name: string, format: ModelFormat): string => `${name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "model"}.${format}`;

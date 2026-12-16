import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { exportModel } from "./model-export";
import { MODEL_FORMATS, MODEL_MIME, modelFileName } from "./model-formats";

const loaded = () => {
  const scene = new Group();
  scene.add(new Mesh(new BoxGeometry(1, 2, 3), new MeshStandardMaterial({ color: "#3355ff" })));
  return { scene, bytes: new Uint8Array([103, 108, 84, 70]).buffer };
};
const text = async (blob: Blob) => new TextDecoder().decode(await blob.arrayBuffer());

describe("exportModel", () => {
  it("gives the file itself as GLB", async () => {
    const blob = await exportModel(loaded(), "glb");
    expect(blob.type).toBe("model/gltf-binary");
    expect(await text(blob)).toBe("glTF");
  });

  it("writes the shape as OBJ, STL and PLY", async () => {
    const obj = await exportModel(loaded(), "obj");
    // A box: 24 corners written, and its faces.
    expect((await text(obj)).match(/^v /gm)).toHaveLength(24);
    const stl = await exportModel(loaded(), "stl");
    // Binary STL: an 80-byte header, a count, then 50 bytes for each of the 12 triangles.
    expect(stl.size).toBe(84 + 12 * 50);
    const ply = await exportModel(loaded(), "ply");
    expect((await text(ply)).startsWith("ply")).toBe(true);
  });

  it("writes a USDZ, which is a zip", async () => {
    const usdz = await exportModel(loaded(), "usdz");
    expect(usdz.type).toBe("model/vnd.usdz+zip");
    expect((await text(usdz)).startsWith("PK")).toBe(true);
  });

  it("has a type for every format", () => {
    expect(MODEL_FORMATS.map((format) => MODEL_MIME[format]).every(Boolean)).toBe(true);
  });
});

describe("modelFileName", () => {
  it("makes a name safe for a file, in any script, and never empty", () => {
    expect(modelFileName(" Candle jar (v2).glb ", "usdz")).toBe("Candle-jar-v2-glb.usdz");
    expect(modelFileName("برطمان شمع", "stl")).toBe("برطمان-شمع.stl");
    expect(modelFileName("///", "obj")).toBe("model.obj");
  });
});

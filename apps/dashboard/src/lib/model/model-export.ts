import type { LoadedModel } from "./load-model";
import { MODEL_MIME, type ModelFormat } from "./model-formats";

/**
 * A loaded model written in `format`: the file itself for GLB, and Three.js's exporters for the
 * rest (each fetched when asked for). OBJ, STL and PLY carry the shape only, without textures.
 */
export async function exportModel({ scene, bytes }: LoadedModel, format: ModelFormat): Promise<Blob> {
  const blob = (part: BlobPart) => new Blob([part], { type: MODEL_MIME[format] });
  // Exporters read each part's place in the world.
  scene.updateMatrixWorld(true);
  switch (format) {
    case "glb":
      return blob(bytes);
    case "obj": {
      const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
      return blob(new OBJExporter().parse(scene));
    }
    case "stl": {
      const { STLExporter } = await import("three/examples/jsm/exporters/STLExporter.js");
      return blob(new STLExporter().parse(scene, { binary: true }) as unknown as BlobPart);
    }
    case "ply": {
      const { PLYExporter } = await import("three/examples/jsm/exporters/PLYExporter.js");
      return blob(await new Promise<BlobPart>((resolve) => new PLYExporter().parse(scene, (written) => resolve(written as BlobPart), { binary: true })));
    }
    case "usdz": {
      const { USDZExporter } = await import("three/examples/jsm/exporters/USDZExporter.js");
      return blob((await new USDZExporter().parseAsync(scene)) as unknown as BlobPart);
    }
  }
}

/** Hands a file to the browser to save under `name`. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

import type { Object3D } from "three";

export interface LoadedModel {
  /** The model, ready to draw or to write in another format. */
  scene: Object3D;
  /** The file as the team made it (GLB). */
  bytes: ArrayBuffer;
}

/**
 * Reads a GLB from the workspace's files and parses it. Three.js is large: it is fetched here,
 * only when a model is opened. The file is private, so the request carries the session.
 */
export async function loadModel(url: string, signal?: AbortSignal): Promise<LoadedModel> {
  const response = await fetch(url, { credentials: "include", signal });
  if (!response.ok) throw new Error(`The model did not load (${String(response.status)})`);
  const bytes = await response.arrayBuffer();
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import("three/examples/jsm/loaders/GLTFLoader.js"), import("three/examples/jsm/libs/meshopt_decoder.module.js")]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // The loader may keep the buffer it is given: it gets a copy, the download keeps the original.
  const { scene } = await loader.parseAsync(bytes.slice(0), "");
  return { scene, bytes };
}

/** The cache key of a loaded model: one fetch for the viewer and every download of the same file. */
export const modelQuery = (url: string) => ({
  queryKey: ["model", url] as const,
  queryFn: ({ signal }: { signal?: AbortSignal }) => loadModel(url, signal),
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: 5 * 60_000,
  retry: false as const,
  // A parsed scene is not data to compare part by part.
  structuralSharing: false as const,
});

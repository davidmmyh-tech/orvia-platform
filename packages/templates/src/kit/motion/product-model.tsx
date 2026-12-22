"use client";

import { useEffect, useRef, useState } from "react";
import type { ShownModel, ShownPicture } from "../view-types.ts";

/**
 * A product's 3D model on a store's page (`.claude/skills/templates/three-d.md`): the motion kit's
 * viewer. The server draws its picture, so a page with no script, an old phone or a model that does
 * not load still shows the product. Once the viewer is near the screen it loads its library and the
 * model, then lays the model over the picture: it turns slowly by itself until it is touched (never
 * under reduced motion), dragging sideways turns it, and the page scrolls as usual over it. With
 * `turnWithScroll` the model also turns a little as the page passes it. It reads only its props.
 */
export function ProductModel({ model, poster, alt, hint, sampleNote, turnWithScroll = false, className = "" }: { model: ShownModel; poster: ShownPicture | null; alt: string; hint: string; /** Said over a sample model (`model.sample`), so a preview never passes it off as the store's own. */ sampleNote?: string; turnWithScroll?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  /** The shopper has turned it: the chip that says it can be turned has done its job. */
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    // Loaded once the viewer is about to be seen: a page that never scrolls to it never downloads it.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        void startViewer(element, model.src, turnWithScroll, () => setTouched(true)).then(
          (stopper) => {
            if (cancelled) return stopper();
            stop = stopper;
            setState("ready");
          },
          () => !cancelled && setState("failed"),
        );
      },
      { rootMargin: "300px" },
    );
    near.observe(element);
    return () => {
      cancelled = true;
      near.disconnect();
      stop?.();
      setState("waiting");
    };
    // Only another file starts it again: the editor's preview redraws with new settings around it.
  }, [model.src, turnWithScroll]);

  return (
    <div ref={box} role="img" aria-label={alt} data-model={state} className={`relative overflow-hidden ${className}`}>
      {poster && <img src={poster.src} {...(poster.srcSet ? { srcSet: poster.srcSet, sizes: "(min-width: 1024px) 50vw, 100vw" } : {})} alt="" width={poster.width ?? undefined} height={poster.height ?? undefined} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${state === "ready" ? "opacity-0" : "opacity-100"}`} />}
      {/* The viewer's canvas goes here; it fades in over the picture once the model is drawn. */}
      <div data-model-stage className={`absolute inset-0 transition-opacity duration-700 ${state === "ready" ? "opacity-100" : "opacity-0"}`} />
      {model.sample && sampleNote && (
        <p className="pointer-events-none absolute start-3 top-3 rounded-full bg-s-ink px-3 py-1 text-xs font-medium text-s-bg">{sampleNote}</p>
      )}
      {/* Says the product can be turned, until it is. Above the model, taking no press of its own. */}
      {state === "ready" && (
        <p aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-4 flex justify-center transition-opacity duration-500 ${touched ? "opacity-0" : "opacity-100"}`}>
          <span className="inline-flex items-center gap-2 rounded-full border border-s-line bg-s-bg/90 px-4 py-2 text-sm font-medium text-s-ink shadow-sm backdrop-blur">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 12c0-2.2 4-4 9-4s9 1.8 9 4-4 4-9 4" />
              <path d="m9 13 3 3-3 3" />
              <path d="M12 4v4" />
            </svg>
            {hint}
          </span>
        </p>
      )}
    </div>
  );
}

/** Loads the library and the model into the element's stage, and runs it while it is on screen. Returns what stops and frees it all. */
async function startViewer(element: HTMLElement, src: string, turnWithScroll: boolean, onTouched: () => void): Promise<() => void> {
  const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
    import("three"),
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/controls/OrbitControls.js"),
    import("three/examples/jsm/environments/RoomEnvironment.js"),
  ]);
  const stage = element.querySelector<HTMLElement>("[data-model-stage]");
  if (!stage) throw new Error("No stage");
  const gltf = await new GLTFLoader().loadAsync(src);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  stage.appendChild(canvas);

  const scene = new THREE.Scene();
  const light = new THREE.PMREMGenerator(renderer);
  const environment = light.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;

  // The model centred on the origin, the camera at a distance that keeps all of it in view.
  const turn = new THREE.Group();
  const object = gltf.scene;
  const bounds = new THREE.Box3().setFromObject(object);
  object.position.sub(bounds.getCenter(new THREE.Vector3()));
  turn.add(object);
  scene.add(turn);
  const radius = bounds.getBoundingSphere(new THREE.Sphere()).radius || 1;
  const camera = new THREE.PerspectiveCamera(32, 1, radius / 100, radius * 100);
  camera.position.set(0, radius * 0.35, radius * 3.4);

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = Math.PI * 0.3;
  controls.maxPolarAngle = Math.PI * 0.58;
  controls.autoRotate = !reduced;
  // About one turn in twelve seconds: slow, and still plainly moving.
  controls.autoRotateSpeed = 5;
  controls.addEventListener("start", () => {
    controls.autoRotate = false;
    onTouched();
  });
  // A finger moving up or down scrolls the page; sideways, it turns the model. A mouse shows it can hold it.
  canvas.style.touchAction = "pan-y";
  canvas.style.cursor = "grab";
  controls.addEventListener("start", () => (canvas.style.cursor = "grabbing"));
  controls.addEventListener("end", () => (canvas.style.cursor = "grab"));

  const size = () => {
    const { width, height } = stage.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  size();
  const resized = new ResizeObserver(size);
  resized.observe(stage);

  // Drawn only while on screen.
  let shown = true;
  const seen = new IntersectionObserver((entries) => (shown = entries.some((entry) => entry.isIntersecting)));
  seen.observe(element);
  let frame = 0;
  // Once it appears it swings to one side and back, to show it turns.
  const shownAt = performance.now();
  const SWING = 1600;
  const draw = () => {
    frame = requestAnimationFrame(draw);
    if (!shown || document.hidden) return;
    let angle = 0;
    if (turnWithScroll && !reduced) {
      // Its place on the screen, 0 entering from below to 1 leaving at the top: a quarter turn and a little more.
      const rect = element.getBoundingClientRect();
      const through = Math.min(1, Math.max(0, 1 - (rect.top + rect.height) / (window.innerHeight + rect.height)));
      angle = (through - 0.5) * Math.PI * 0.6;
    }
    const since = (performance.now() - shownAt) / SWING;
    if (!reduced && since < 1) angle += Math.sin(since * Math.PI * 2) * 0.6 * (1 - since);
    turn.rotation.y = angle;
    controls.update();
    renderer.render(scene, camera);
  };
  draw();

  return () => {
    cancelAnimationFrame(frame);
    seen.disconnect();
    resized.disconnect();
    controls.dispose();
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    environment.dispose();
    light.dispose();
    renderer.dispose();
    canvas.remove();
  };
}

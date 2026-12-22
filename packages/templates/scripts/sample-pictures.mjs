/**
 * Takes the pictures of Showcase's sample store (docs/features/sites/demo.md) from its own 3D model
 * (`sample-model.mjs`): the product in each finish, from above, three together, and the logo, at
 * the sizes a store's public copies have (`DEMO_PICTURE_FILES`). Drawn by three in a browser this
 * script opens, so every picture is ours. Run from the repository's root after the model:
 *
 *   node packages/templates/scripts/sample-pictures.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
// The browser and the resizer are the sites app's and the API's own.
const { chromium } = createRequire(join(root, "apps/sites/package.json"))("@playwright/test");
const sharp = createRequire(join(root, "apps/api/package.json"))("sharp");
const three = fileURLToPath(new URL("../node_modules/three/", import.meta.url));
const out = fileURLToPath(new URL("../demo-pictures/showcase/", import.meta.url));

/** What is drawn: the finish of each jug, where the camera is, and the ground. */
const FINISH = { natural: [0.66, 0.36, 0.22], smoke: [0.12, 0.11, 0.105], white: [0.9, 0.86, 0.8] };
const SHOTS = {
  hero: { width: 1024, height: 1024, ground: null, jugs: ["natural"], camera: [0.42, 0.24, 0.62], look: 0.12, fov: 30 },
  "qolla-natural": { width: 1024, height: 1024, ground: "#EFE4D6", jugs: ["natural"], camera: [0.4, 0.22, 0.62], look: 0.12, fov: 30 },
  "qolla-smoke": { width: 1024, height: 1024, ground: "#E6E1DA", jugs: ["smoke"], camera: [0.4, 0.22, 0.62], look: 0.12, fov: 30 },
  "qolla-white": { width: 1024, height: 1024, ground: "#D9CDBE", jugs: ["white"], camera: [0.4, 0.22, 0.62], look: 0.12, fov: 30 },
  "qolla-top": { width: 1024, height: 1024, ground: "#EFE4D6", jugs: ["natural"], camera: [0.12, 0.46, 0.2], look: 0.16, fov: 34 },
  story: { width: 1024, height: 1024, ground: "#E9DCCB", jugs: ["white", "natural", "smoke"], camera: [0.1, 0.3, 0.9], look: 0.11, fov: 32 },
  about: { width: 1600, height: 1000, ground: "#EFE4D6", jugs: ["smoke", "natural", "white"], camera: [0.05, 0.2, 0.85], look: 0.12, fov: 30 },
};
const WIDTHS = { square: [320, 640, 1024], wide: [320, 640, 1024, 1600] };

const page = (shot) => `<!doctype html><html><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
const shot = ${JSON.stringify(shot)};
const FINISH = ${JSON.stringify(FINISH)};
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(shot.width, shot.height);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
// The ground runs into the background with no edge.
if (shot.ground) {
  scene.background = new THREE.Color(shot.ground);
  scene.fog = new THREE.Fog(shot.ground, 1.2, 4);
}
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xfff2e0, 2.2);
sun.position.set(-0.6, 1.2, 0.8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -0.5;
sun.shadow.camera.right = sun.shadow.camera.top = 0.5;
sun.shadow.radius = 8;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shot.ground ? new THREE.MeshStandardMaterial({ color: shot.ground, roughness: 1 }) : new THREE.ShadowMaterial({ opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const gltf = await new GLTFLoader().loadAsync("/model.glb");
// Finishes are written as seen; vertex colours are linear.
const linear = (rgb) => { const color = new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace); return [color.r, color.g, color.b]; };
const CLAY = linear(FINISH.natural);
shot.jugs.forEach((finish, at) => {
  const jug = gltf.scene.clone(true);
  jug.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.geometry = node.geometry.clone();
    const color = node.geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 1) {
      // The paint keeps its own colour in every finish: it is told from the clay by its hue.
      if (color.getY(i) / Math.max(color.getX(i), 1e-4) > 0.36) continue;
      const shade = color.getX(i) / CLAY[0];
      const [r, g, b] = linear(FINISH[finish]);
      color.setXYZ(i, r * shade, g * shade, b * shade);
    }
    node.material = node.material.clone();
    node.material.roughness = finish === "smoke" ? 0.55 : 0.82;
  });
  jug.position.x = (at - (shot.jugs.length - 1) / 2) * 0.2;
  jug.rotation.y = at * 0.9;
  scene.add(jug);
});
const camera = new THREE.PerspectiveCamera(shot.fov, shot.width / shot.height, 0.01, 20);
camera.position.set(...shot.camera);
camera.lookAt(0, shot.look, 0);
renderer.render(scene, camera);
window.done = true;
</script></body></html>`;

const server = createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname === "/model.glb") return response.end(readFileSync(join(out, "model/model.glb")));
  if (url.pathname.startsWith("/three/")) {
    response.setHeader("content-type", "text/javascript");
    return response.end(readFileSync(join(three, url.pathname.slice("/three/".length))));
  }
  const shot = SHOTS[url.pathname.slice(1)];
  if (!shot) return response.writeHead(404).end();
  response.setHeader("content-type", "text/html");
  response.end(page(shot));
});
await new Promise((resolve) => server.listen(0, resolve));
const port = server.address().port;

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  for (const [name, shot] of Object.entries(SHOTS)) {
    const tab = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
    await tab.goto(`http://localhost:${String(port)}/${name}`);
    await tab.waitForFunction(() => window.done === true, null, { timeout: 60_000 });
    const png = await tab.locator("canvas").screenshot({ omitBackground: true });
    await tab.close();
    mkdirSync(join(out, name), { recursive: true });
    for (const width of WIDTHS[shot.width === shot.height ? "square" : "wide"]) await sharp(png).resize({ width }).webp({ quality: 82 }).toFile(join(out, name, `${String(width)}.webp`));
    console.log(name);
  }
} finally {
  await browser.close();
  server.close();
}

// The logo: a jug's outline in the store's colour, drawn as a picture of its own.
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#9A4A2A"/><path d="M256 104c-14 0-22 8-22 20 0 10 6 18 6 30 0 14-16 22-40 40-30 22-52 52-52 96 0 58 44 98 108 98s108-40 108-98c0-44-22-74-52-96-24-18-40-26-40-40 0-12 6-20 6-30 0-12-8-20-22-20z" fill="#F4E6D3"/><path d="M168 300h176M176 330h160" stroke="#9A4A2A" stroke-width="10" stroke-linecap="round"/></svg>`;
mkdirSync(join(out, "logo"), { recursive: true });
writeFileSync(join(out, "logo/logo.svg"), LOGO);
const svg = Buffer.from(LOGO);
for (const width of [320, 512]) await sharp(svg).resize(width).webp({ quality: 90 }).toFile(join(out, "logo", `${String(width)}.webp`));
for (const size of [32, 180, 192, 512]) await sharp(svg).resize(size).png().toFile(join(out, "logo", `icon-${String(size)}.png`));
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#F4E6D3" } })
  .composite([{ input: await sharp(svg).resize(360).png().toBuffer(), gravity: "centre" }])
  .jpeg({ quality: 85 })
  .toFile(join(out, "logo/share.jpg"));
console.log("logo");

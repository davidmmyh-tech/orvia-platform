/**
 * Makes the 3D model of Showcase's sample store (docs/features/sites/demo.md): a clay water jug (a
 * qolla) standing on its saucer, drawn here from numbers, so the model is ours and needs no outside
 * licence. Turned like on a wheel from one profile, then made by hand: a slight wobble and the
 * throwing ridges in the wall, two loop handles on the shoulder, and a painted band of zigzags and
 * dots, so it looks different from every side as the shopper turns it. Writes a GLB file:
 *
 *   node packages/templates/scripts/sample-model.mjs
 *
 * Then take its pictures again (`sample-pictures.mjs`) and raise `DEMO_PICTURE_VERSION`.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { BufferAttribute, LatheGeometry, TorusGeometry, Vector2 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The resizer is the API's own: it writes the paint's picture.
const sharp = createRequire(fileURLToPath(new URL("../../../apps/api/package.json", import.meta.url)))("sharp");
const out = fileURLToPath(new URL("../demo-pictures/showcase/model/model.glb", import.meta.url));
const SEGMENTS = 128;

/** A colour as seen (sRGB), kept linear as glTF asks. */
const linear = (rgb) => rgb.map((value) => value ** 2.2);
const CLAY = linear([0.66, 0.36, 0.22]);
const SAUCER_LIFT = 0.012;

/** A profile, smoothed three times and divided finely, so the wall reads as thrown, not cut. */
function smooth(profile, steps) {
  let points = profile.map(([x, y]) => new Vector2(x, y));
  for (let pass = 0; pass < 3; pass += 1)
    points = points.map((point, index) => (index === 0 || index === points.length - 1 ? point : new Vector2((points[index - 1].x + point.x * 2 + points[index + 1].x) / 4, (points[index - 1].y + point.y * 2 + points[index + 1].y) / 4)));
  const fine = [];
  for (let index = 0; index < points.length - 1; index += 1) for (let step = 0; step < steps; step += 1) fine.push(points[index].clone().lerp(points[index + 1], step / steps));
  fine.push(points[points.length - 1]);
  return fine;
}

/** Every point of a geometry coloured by a function of where it is. */
function colour(geometry, at) {
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let index = 0; index < position.count; index += 1) colors.set(at(position.getX(index), position.getY(index), position.getZ(index)), index * 3);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

// The jug: the outside from the middle of the foot up to the lip, then a little way down inside the mouth. Metres.
const jugProfile = [
  [0, 0], [0.04, 0], [0.046, 0.004], [0.05, 0.012], [0.056, 0.02], [0.068, 0.034], [0.079, 0.052], [0.086, 0.074], [0.088, 0.095],
  [0.086, 0.116], [0.079, 0.136], [0.066, 0.154], [0.05, 0.168], [0.036, 0.179], [0.028, 0.19], [0.025, 0.203], [0.025, 0.217],
  [0.027, 0.228], [0.032, 0.238], [0.035, 0.245], [0.034, 0.249], [0.029, 0.248], [0.024, 0.242], [0.021, 0.232], [0.02, 0.215],
];
const jugPoints = smooth(jugProfile, 4);
const jug = new LatheGeometry(jugPoints, SEGMENTS);
{
  // Made by hand: the wall leans a little one way, and the fingers left ridges as it rose.
  const position = jug.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const radius = Math.hypot(x, z);
    if (radius < 1e-6) continue;
    const angle = Math.atan2(z, x);
    const wall = y > 0.015 && y < 0.2 ? 1 : 0;
    const ridges = wall * 0.0005 * Math.sin(y * 330);
    const wobble = 0.012 * Math.sin(angle * 2 + y * 9) * Math.min(1, y / 0.05);
    const scale = (radius * (1 + wobble) + ridges) / radius;
    position.setXYZ(index, x * scale, y + SAUCER_LIFT, z * scale);
  }
  jug.computeVertexNormals();
}
colour(jug, (x, y, z) => {
  const height = y - SAUCER_LIFT;
  const radius = Math.hypot(x, z);
  const turns = (Math.atan2(z, x) + Math.PI) / (2 * Math.PI);
  if (height > 0.2 && radius < 0.024) return CLAY.map((value) => value * 0.4); // inside the mouth
  // The clay itself, a little uneven, as fired clay is.
  const shade = 1 - 0.05 * Math.sin(height * 140 + turns * 9) - 0.03 * Math.sin(turns * 61 + height * 400);
  return CLAY.map((value) => value * shade);
});

/**
 * The painted band, as a picture wrapped round the jug (its `u` goes round, its `v` up the profile
 * point by point): two lines, a zigzag between them and a row of dots above, in a dark manganese
 * brown on white. The white leaves the clay's own colour; the paint darkens whatever finish it is on.
 */
const WIDE = 2048;
const TALL = 1024;
const heightAt = (v) => {
  const along = v * (jugPoints.length - 1);
  const below = Math.floor(along);
  const above = Math.min(jugPoints.length - 1, below + 1);
  return jugPoints[below].y + (jugPoints[above].y - jugPoints[below].y) * (along - below);
};
const tri = (value) => 1 - 4 * Math.abs(value - Math.floor(value) - 0.5); // −1…1, a triangle wave
const PEAKS = 12;
const paint = Buffer.alloc(WIDE * TALL * 3, 255);
for (let row = 0; row < TALL; row += 1) {
  const height = heightAt((row + 0.5) / TALL);
  for (let column = 0; column < WIDE; column += 1) {
    const turns = (column + 0.5) / WIDE;
    // How far from each mark, across its stroke; the zigzag's distance is measured square to its slope.
    const zig = 0.106 + 0.011 * tri(turns * PEAKS);
    const slope = (0.011 * 4 * PEAKS) / (2 * Math.PI * 0.088);
    const marks = [Math.abs(height - 0.09) / 0.0018, Math.abs(height - 0.122) / 0.0018, Math.abs(height - zig) / Math.sqrt(1 + slope * slope) / 0.0017, Math.hypot((((turns * 26) % 1) - 0.5) * 2 * Math.PI * 0.08 / 26, height - 0.138) / 0.0024];
    const ink = Math.max(0, Math.min(1, 1.5 - Math.min(...marks))); // soft edges
    if (ink > 0) paint.fill(Math.round(255 - ink * (255 - 34)), (row * WIDE + column) * 3, (row * WIDE + column) * 3 + 3);
  }
}
const paintPng = await sharp(paint, { raw: { width: WIDE, height: TALL, channels: 3 } }).png({ compressionLevel: 9, palette: true, colours: 32 }).toBuffer();

// Two loop handles on the shoulder, opposite each other, standing up from the wall.
const handles = [0, Math.PI].map((angle) => {
  const handle = new TorusGeometry(0.017, 0.0042, 14, 40, Math.PI * 1.15);
  handle.rotateZ(-Math.PI * 0.075);
  handle.rotateY(Math.PI / 2);
  handle.translate(0.072, 0.142 + SAUCER_LIFT, 0);
  handle.rotateY(angle);
  return colour(handle, () => CLAY.map((value) => value * 0.96));
});

// The saucer the jug stands on, to catch what seeps through the clay.
const saucer = colour(new LatheGeometry(smooth([[0, 0], [0.078, 0], [0.09, 0.002], [0.104, 0.009], [0.112, 0.016], [0.109, 0.018], [0.098, 0.012], [0.08, 0.01], [0, 0.01]], 3), SEGMENTS), (x, y, z) => {
  const turns = (Math.atan2(z, x) + Math.PI) / (2 * Math.PI);
  return CLAY.map((value) => value * (0.92 - 0.04 * Math.sin(turns * 37)));
});
saucer.computeVertexNormals();

for (const part of [...handles, saucer]) part.setAttribute("uv", new BufferAttribute(new Float32Array(part.getAttribute("position").count * 2).fill(0.002), 2));
const geometry = mergeGeometries([jug, ...handles, saucer], false);
const position = geometry.getAttribute("position");
const normal = geometry.getAttribute("normal");
const colors = geometry.getAttribute("color");
const uv = geometry.getAttribute("uv");
const index = geometry.getIndex();

// Colours as bytes (four to a point, as glTF aligns them), and indices in 16 bits while the points fit: a lighter file for a phone.
const bytes = new Uint8Array(position.count * 4);
for (let at = 0; at < position.count; at += 1) bytes.set([colors.getX(at), colors.getY(at), colors.getZ(at), 1].map((value) => Math.round(Math.min(1, value) * 255)), at * 4);
const small = position.count < 65536;
/** The parts of one buffer, each padded to 4 bytes as glTF asks. */
const parts = [new Float32Array(position.array), new Float32Array(normal.array), bytes, small ? new Uint16Array(index.array) : new Uint32Array(index.array), new Float32Array(uv.array), new Uint8Array(paintPng)];
const views = [];
let length = 0;
for (const part of parts) {
  views.push({ buffer: 0, byteOffset: length, byteLength: part.byteLength });
  length += Math.ceil(part.byteLength / 4) * 4;
}
const bin = Buffer.alloc(length);
parts.forEach((part, at) => Buffer.from(part.buffer, part.byteOffset, part.byteLength).copy(bin, views[at].byteOffset));

const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let at = 0; at < position.count; at += 1)
  [position.getX(at), position.getY(at), position.getZ(at)].forEach((value, axis) => {
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  });

const gltf = {
  asset: { version: "2.0", generator: "Orvistra sample model" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: "Qolla" }],
  meshes: [{ name: "Qolla", primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2, TEXCOORD_0: 4 }, indices: 3, material: 0 }] }],
  materials: [{ name: "Clay", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.82 }, doubleSided: true }],
  textures: [{ source: 0, sampler: 0 }],
  images: [{ bufferView: 5, mimeType: "image/png", name: "Paint" }],
  // Round the jug the picture repeats, so its seam meets itself.
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 33071 }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: position.count, type: "VEC3", min, max },
    { bufferView: 1, componentType: 5126, count: position.count, type: "VEC3" },
    { bufferView: 2, componentType: 5121, normalized: true, count: position.count, type: "VEC4" },
    { bufferView: 3, componentType: small ? 5123 : 5125, count: index.count, type: "SCALAR" },
    { bufferView: 4, componentType: 5126, count: uv.count, type: "VEC2" },
  ],
  bufferViews: views,
  buffers: [{ byteLength: bin.length }],
};

// GLB: a header, the JSON chunk padded with spaces, the binary chunk padded with zeros.
const json = Buffer.from(JSON.stringify(gltf));
const jsonChunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
const total = 12 + 8 + jsonChunk.length + 8 + bin.length;
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(total, 8);
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(data.length, 0);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, data]);
};
writeFileSync(out, Buffer.concat([header, chunk(0x4e4f534a, jsonChunk), chunk(0x004e4942, bin)]));
console.log(`model.glb: ${String(position.count)} points, ${String(total)} bytes`);

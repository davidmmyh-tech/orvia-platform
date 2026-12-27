/**
 * Makes the pictures of Bazaar's sample store (docs/features/sites/demo.md) from public domain
 * photos of single objects on white: each product centred on white, whole, in the sizes a store's
 * copies have; the three wide pictures, which are those same objects standing together on a tint;
 * and the logo. The photos and their sources: `demo-pictures/SOURCES.md`.
 *
 *   node scripts/bazaar-pictures.mjs <folder of the downloaded photos, each named as on Commons without its ending>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The image library is the API's: this package needs it only here, by hand.
const sharp = createRequire(new URL("../../../apps/api/package.json", import.meta.url))("sharp");
const [from] = process.argv.slice(2);
if (!from) throw new Error("Say where the downloaded photos are.");
const out = fileURLToPath(new URL("../demo-pictures/bazaar/", import.meta.url));

const PRODUCTS = {
  "desk-speakers": "Logitech-usb-speakers", "vinyl-record": "12in-Vinyl-LP-Record-Angle", "usb-microphone": "USB-Microphone", "folding-mouse": "MS-Arc-Mouse", "solar-calculator": "Solar-calculator",
  "cast-iron-pan": "Cast-Iron-Pan", "cupcake-tin": "Cupcake-tin", "fine-strainer": "Kitchen-Strainer", "pizza-wheel": "Pizza-slicer", "ice-cream-scoop": "Kitchen-Scooper-Large",
  "lucky-bamboo": "Bamboo-houseplant", "orange-scissors": "Fiskars-scissors", "tape-dispenser": "Tape-dispenser", "wooden-clipboard": "Wood-clipboard", "tomato-pincushion": "Pincushion-Tomato",
  "claw-hammer": "Claw-hammer", "tape-measure": "Measuring-tape", hacksaw: "Tool-hacksaw", "slip-pliers": "Tool-pliers", "spirit-level": "Tool-level",
  "shaving-set": "Shaving-Set", "shaving-brush": "Shaving-Brush", "safety-razor": "Chrome-Safety-Razor", "tweezers-trio": "Tweezers-variety",
  "colouring-pencils": "Colored-Pencils", "yo-yo": "Yo-Yo-Plastic-Toy-Green", "spiky-ball": "Koosh-Ball-TriColor", "cardboard-viewer": "Google-Cardboard",
  "brown-boots": "Brown-Mens-Boots", "black-belt": "Belt-clothing", "head-torch": "LED-headlamp", "pocket-compass": "Plastic-compass", "thin-frames": "Reading-Glasses",
  "coffee-beans": "Coffee-Beans", "red-apples": "Honeycrisp-Apple", "farm-eggs": "6-Pack-Chicken-Eggs", "cherry-tomatoes": "Cherry-Tomatoes-in-Pack", lemons: "Whole-Lemon",
};

/** The object alone: nearly white made white, and the white around it cut away. */
const objects = new Map();
async function object(slug) {
  if (!objects.has(slug)) {
    const level = await sharp(join(from, PRODUCTS[slug])).flatten({ background: "#ffffff" }).toColourspace("srgb").linear(1.045, 0).png().toBuffer();
    objects.set(slug, await sharp(level).trim({ background: "#ffffff", threshold: 14 }).png().toBuffer());
  }
  return objects.get(slug);
}
async function save(name, image, widths) {
  mkdirSync(join(out, name), { recursive: true });
  for (const width of widths) await sharp(image).resize({ width }).webp({ quality: 84 }).toFile(join(out, name, `${width}.webp`));
}

for (const slug of Object.keys(PRODUCTS)) {
  const [SIDE, ROOM] = [1024, 880];
  const fitted = await sharp(await object(slug)).resize(ROOM, ROOM, { fit: "inside" }).png().toBuffer();
  const square = await sharp({ create: { width: SIDE, height: SIDE, channels: 3, background: "#ffffff" } }).composite([{ input: fitted, gravity: "centre" }]).png().toBuffer();
  await save(slug, square, [320, 640, 1024]);
}

/** Objects on a tint, multiplied into it so their own shadows stay. Each: its slug, its height, and where its foot stands. */
async function scene(name, background, places, under = []) {
  const layers = [];
  for (const [slug, height, x, foot] of places) {
    const { data, info } = await sharp(await object(slug)).resize({ height }).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: data, left: Math.round(x - info.width / 2), top: foot - info.height, blend: "multiply" });
  }
  const image = await sharp({ create: { width: 1600, height: 1000, channels: 3, background } }).composite([...under.map((svg) => ({ input: Buffer.from(svg) })), ...layers]).png().toBuffer();
  await save(name, image, [320, 640, 1024, 1600]);
}
const shape = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">${inside}</svg>`;

await scene("hero", "#FFE2D4", [["brown-boots", 235, 520, 905], ["lucky-bamboo", 660, 800, 905], ["cherry-tomatoes", 230, 1075, 905]], [shape('<rect y="850" width="1600" height="150" fill="#FFCDB6"/>')]);
await scene("banner", "#DDEBE7", [["cast-iron-pan", 330, 520, 480], ["cupcake-tin", 330, 1080, 480], ["fine-strainer", 300, 400, 860], ["pizza-wheel", 230, 820, 830], ["ice-cream-scoop", 260, 1230, 850]]);
await scene(
  "about",
  "#F3E9DD",
  [["lucky-bamboo", 380, 440, 474], ["cherry-tomatoes", 230, 770, 474], ["desk-speakers", 260, 1140, 474], ["shaving-brush", 270, 370, 880], ["farm-eggs", 200, 680, 884], ["spiky-ball", 220, 985, 880], ["tomato-pincushion", 170, 1240, 880]],
  [shape('<rect y="466" width="1600" height="26" fill="#C79A6B"/><rect y="492" width="1600" height="14" fill="#DCC3A4"/><rect y="872" width="1600" height="26" fill="#C79A6B"/><rect y="898" width="1600" height="14" fill="#DCC3A4"/>')],
);

/** The logo: three doors under one awning. */
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0F4A43"/>
  <path d="M96 120h320v56a32 32 0 0 1-64 0 32 32 0 0 1-64 0 32 32 0 0 1-64 0 32 32 0 0 1-64 0 32 32 0 0 1-64 0z" fill="#FF7A45"/>
  <path d="M112 408V300a40 40 0 0 1 80 0v108zM216 408V280a40 40 0 0 1 80 0v128zM320 408V300a40 40 0 0 1 80 0v108z" fill="#FFFFFF"/>
</svg>
`;
mkdirSync(join(out, "logo"), { recursive: true });
writeFileSync(join(out, "logo", "logo.svg"), LOGO);
const logo = await sharp(Buffer.from(LOGO), { density: 288 }).resize(512, 512).png().toBuffer();
await save("logo", logo, [320, 512]);
for (const size of [32, 180, 192, 512]) await sharp(logo).resize(size, size).png().toFile(join(out, "logo", `icon-${size}.png`));
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#0F4A43" } }).composite([{ input: await sharp(logo).resize(420, 420).png().toBuffer(), gravity: "centre" }]).jpeg({ quality: 86 }).toFile(join(out, "logo", "share.jpg"));

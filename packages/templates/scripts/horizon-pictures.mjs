/**
 * Draws every picture of Horizon's sample store (docs/features/sites/demo.md) from numbers, as SVG
 * turned into the files a store's public copies have (`DEMO_PICTURE_FILES`): the bottles and the
 * logo. Nothing here is anyone else's. The opening's three layers (`hero-sky`, `hero-moon`,
 * `hero-dunes`) and the oasis (`about`) are not drawn here: they were made with the image model
 * and are kept as they are (demo-pictures/SOURCES.md). Run from the repository's root:
 *
 *   node packages/templates/scripts/horizon-pictures.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
// The resizer is the API's own.
const sharp = createRequire(join(root, "apps/api/package.json"))("sharp");
const out = fileURLToPath(new URL("../demo-pictures/horizon/", import.meta.url));

const GOLD = "#C9A46A";

const svg = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;

/** Square pictures (the products), 1024. */
const S = 1024;

/* ---------- The bottles: square, 1024 ---------- */

const SCENTS = { dusk: "#C7782E", midnight: "#4A2638", fajr: "#A9CDB0", sunrise: "#E39A9C", rose: "#D9868A", amber: "#B8661E" };

/** The studio: a warm dark ground and a soft light behind, the floor's shadow under the glass. */
const studio = (body) =>
  svg(
    S,
    S,
    `<defs><radialGradient id="bg" cx="0.5" cy="0.42" r="0.75"><stop offset="0" stop-color="#3A3128"/><stop offset="1" stop-color="#14110E"/></radialGradient>
     <linearGradient id="glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.18" stop-color="#fff" stop-opacity="0.04"/><stop offset="0.82" stop-color="#fff" stop-opacity="0.02"/><stop offset="1" stop-color="#fff" stop-opacity="0.2"/></linearGradient>
     <linearGradient id="cap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8A6A3A"/><stop offset="0.45" stop-color="#E9CC8E"/><stop offset="1" stop-color="#7A5C30"/></linearGradient></defs>
     <rect width="${S}" height="${S}" fill="url(#bg)"/>
     <rect y="760" width="${S}" height="${S - 760}" fill="#0F0D0B" opacity="0.55"/>
     ${body}`,
  );

/** A tall perfume bottle centred at `x`, standing on y = 790. */
function bottle(x, color, scale = 1) {
  const w = 230 * scale;
  const h = 360 * scale;
  const top = 790 - h;
  const left = x - w / 2;
  return `<ellipse cx="${x}" cy="${792}" rx="${w * 0.62}" ry="${18 * scale}" fill="#000" opacity="0.5"/>
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${22 * scale}" fill="${color}" opacity="0.92"/>
    <rect x="${left + 16 * scale}" y="${top + 16 * scale}" width="${w - 32 * scale}" height="${h - 32 * scale}" rx="${14 * scale}" fill="#000" opacity="0.12"/>
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${22 * scale}" fill="url(#glass)"/>
    <rect x="${left + w * 0.22}" y="${top + h * 0.46}" width="${w * 0.56}" height="${h * 0.2}" fill="#F4EBDA" opacity="0.9"/>
    <rect x="${left + w * 0.3}" y="${top + h * 0.53}" width="${w * 0.4}" height="${3 * scale}" fill="#3A3128" opacity="0.7"/>
    <rect x="${x - 34 * scale}" y="${top - 30 * scale}" width="${68 * scale}" height="${30 * scale}" fill="#D9C9A8"/>
    <rect x="${x - 56 * scale}" y="${top - 118 * scale}" width="${112 * scale}" height="${92 * scale}" rx="${8 * scale}" fill="url(#cap)"/>`;
}

/** A small round oil bottle with a long dropper cap. */
function oil(x, color) {
  return `<ellipse cx="${x}" cy="792" rx="130" ry="16" fill="#000" opacity="0.5"/>
    <circle cx="${x}" cy="680" r="112" fill="${color}" opacity="0.92"/>
    <circle cx="${x}" cy="680" r="112" fill="url(#glass)"/>
    <ellipse cx="${x - 40}" cy="640" rx="22" ry="44" fill="#fff" opacity="0.18"/>
    <rect x="${x - 30}" y="548" width="60" height="30" fill="#D9C9A8"/>
    <rect x="${x - 26}" y="330" width="52" height="222" rx="20" fill="url(#cap)"/>`;
}

const products = {
  "bottle-dusk": studio(bottle(512, SCENTS.dusk)),
  "bottle-midnight": studio(bottle(512, SCENTS.midnight)),
  "bottle-fajr": studio(bottle(512, SCENTS.fajr)),
  "bottle-sunrise": studio(bottle(512, SCENTS.sunrise)),
  "oil-rose": studio(oil(512, SCENTS.rose)),
  "oil-amber": studio(oil(512, SCENTS.amber)),
  "set-four": studio([SCENTS.dusk, SCENTS.midnight, SCENTS.fajr, SCENTS.sunrise].map((color, at) => bottle(212 + at * 200, color, 0.55)).join("")),
};

/* ---------- The logo: a crescent over a horizon, gold on the night ---------- */

const LOGO = svg(
  512,
  512,
  `<rect width="512" height="512" rx="112" fill="#14120E"/><path d="M300 112a124 124 0 1 0 88 196 104 104 0 1 1-88-196z" fill="${GOLD}"/><path d="M96 372h320" stroke="${GOLD}" stroke-width="12" stroke-linecap="round"/><path d="M150 408h212" stroke="${GOLD}" stroke-width="8" stroke-linecap="round" opacity="0.6"/>`,
);

/* ---------- Written at the sizes the store's copies have ---------- */

const WIDTHS = { square: [320, 640, 1024], wide: [320, 640, 1024, 1600] };

async function save(name, source, kind) {
  mkdirSync(join(out, name), { recursive: true });
  const png = await sharp(Buffer.from(source)).png().toBuffer();
  for (const width of WIDTHS[kind]) await sharp(png).resize({ width }).webp({ quality: 82, alphaQuality: 90 }).toFile(join(out, name, `${String(width)}.webp`));
  console.log(name);
}

for (const [name, source] of Object.entries(products)) await save(name, source, "square");

mkdirSync(join(out, "logo"), { recursive: true });
writeFileSync(join(out, "logo/logo.svg"), LOGO);
const logo = Buffer.from(LOGO);
for (const width of [320, 512]) await sharp(logo).resize(width).webp({ quality: 90 }).toFile(join(out, "logo", `${String(width)}.webp`));
for (const size of [32, 180, 192, 512]) await sharp(logo).resize(size).png().toFile(join(out, "logo", `icon-${String(size)}.png`));
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#14120E" } })
  .composite([{ input: await sharp(logo).resize(360).png().toBuffer(), gravity: "centre" }])
  .jpeg({ quality: 85 })
  .toFile(join(out, "logo/share.jpg"));
console.log("logo");

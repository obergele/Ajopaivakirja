// Renders the app icons from one vector source. Run with: node scripts/generate-icons.mjs
//
// The "km" is drawn as stroked paths rather than SVG <text>, so the output does
// not depend on which fonts happen to be installed on the machine that runs it.
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const GROUND = "#EAEDE8"; // --sumu
const PLATE = "#0F4C81"; // --viitta
const INK = "#F7F8F5"; // --paperi

/** A road-sign blue plate on the pale ground, with a mono-styled km on it. */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${GROUND}"/>
  <rect x="64" y="128" width="384" height="256" rx="36" fill="${PLATE}"/>
  <g fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 154 180 V 336"/>
    <path d="M 222 244 L 158 296 L 222 336"/>
    <path d="M 270 336 V 292 Q 270 270 292 270 Q 314 270 314 292 V 336"/>
    <path d="M 314 292 Q 314 270 336 270 Q 358 270 358 292 V 336"/>
  </g>
</svg>`;

const OUTPUTS = [
  { file: "public/icon-192.png", size: 192 },
  { file: "public/icon-512.png", size: 512 },
  { file: "public/apple-touch-icon.png", size: 180 },
];

await mkdir("public", { recursive: true });
await writeFile("public/icon.svg", svg);

for (const { file, size } of OUTPUTS) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(file);
  console.log(`wrote ${file} (${size}x${size})`);
}

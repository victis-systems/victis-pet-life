// Draws Pet Life's icon (a cream paw print with a small heart on warm orange) as PNGs, with no image libraries.
//   node scripts/make-icons.mjs
// Writes icon-192.png, icon-512.png, icon-maskable-512.png, the F-Droid icon, the feature graphic
// and the Android launcher PNGs. The Android vector icon (res/drawable/ic_launcher_foreground.xml)
// draws the same shapes, in the same 108-unit grid.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function pngOf(w, h, pixel) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (v) => Math.max(0, Math.min(1, v));
// Signed distance to a rounded rectangle (centre cx, cy; half sizes hx, hy; corner radius r).
function rbox(x, y, cx, cy, hx, hy, r) {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;

const BG_TOP = [214, 120, 58], BG_BOTTOM = [158, 74, 30];
const PAW = [255, 245, 230], HEART = [214, 92, 70];
const ellipse = (x, y, cx, cy, rx, ry) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);

// The shapes, in Android's 108-unit adaptive-icon grid (safe zone 21 to 87): a paw print with a small heart.
// `px` is how many grid units one pixel covers, for soft edges.
function shapes(x, y, px) {
  const cover = (d) => clamp(0.5 - d / px);
  const layers = [];
  layers.push([PAW, cover(ellipse(x, y, 54, 64, 15, 12.5))]);                          // main pad
  for (const [cx, cy] of [[36.5, 49], [46.5, 39.5], [61.5, 39.5], [71.5, 49]]) layers.push([PAW, cover(ellipse(x, y, cx, cy, 6.2, 7.6))]); // toes
  // heart on the pad
  const hx = (x - 54) / 6, hy = (y - 64.5) / 6;
  const heart = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * Math.pow(-hy, 3);
  layers.push([HEART, heart <= 0 ? 1 : 0]);
  return layers;
}

// u, v in 0..1 across the image. `zoom` is how many grid units the image spans (108 = the full adaptive icon).
function art(u, v, { zoom = 108, round = false, bg = true, size = 512 } = {}) {
  const x = 54 + (u - 0.5) * zoom, y = 54 + (v - 0.5) * zoom;
  const px = zoom / size;
  let col = bg ? mix(BG_TOP, BG_BOTTOM, clamp(v * 1.1)) : [0, 0, 0];
  let alpha = bg ? 1 : 0;
  for (const [c, a] of shapes(x, y, px)) {
    if (a <= 0) continue;
    col = alpha ? mix(col, c, a) : c;
    alpha = Math.max(alpha, a);
  }
  if (round) alpha *= clamp(0.5 - (Math.hypot(u - 0.5, v - 0.5) - 0.5) * size);
  return [...col, Math.round(alpha * 255)];
}

function write(path, size, opts) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, pngOf(size, size, (x, y) => art((x + 0.5) / size, (y + 0.5) / size, { ...opts, size })));
}

write(join(root, "icon-192.png"), 192, { zoom: 80 });
write(join(root, "icon-512.png"), 512, { zoom: 80 });
write(join(root, "icon-maskable-512.png"), 512, { zoom: 108 });
write(join(root, "fastlane/metadata/android/en-US/images/icon.png"), 512, { zoom: 80 });
const res = join(root, "android-app/android/app/src/main/res");
for (const [dpi, size] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]]) {
  write(join(res, `mipmap-${dpi}/ic_launcher.png`), size, { zoom: 84 });
  write(join(res, `mipmap-${dpi}/ic_launcher_round.png`), size, { zoom: 90, round: true });
}
// Feature graphic (1024x500): the icon's art on the left of a wide orange band.
{
  const fw = 1024, fh = 500;
  const p = join(root, "fastlane/metadata/android/en-US/images/featureGraphic.png");
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, pngOf(fw, fh, (x, y) => {
    const u = (x - fw * 0.08) / fh, v = (y + 0.5) / fh;
    if (u >= 0 && u <= 1) return art(u, v, { zoom: 90, size: fh });
    return [...mix(BG_TOP, BG_BOTTOM, clamp(v * 1.1)), 255];
  }));
}
console.log("icons written");

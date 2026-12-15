/**
 * Renders the app icons (public/icons/*.png) from the same procedural sprites
 * the game draws: the mouse at the wheel of the red car on a strip of road.
 *
 *   npx vite-node scripts/icons.ts
 *
 * No image libraries: sprites are composited into an indexed grid, scaled with
 * nearest-neighbour and written as PNGs with node:zlib.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PixelGrid, seeded } from '../src/game/art/pixel';
import {
  CAR,
  buildCarBody,
  buildEar,
  buildMouseBody,
  buildMouseHead,
  buildMouseTail,
  buildScarfTail,
  buildSteeringWheel,
  buildWheel,
  carPalette,
} from '../src/game/art/characters';

const OUT = new URL('../public/icons/', import.meta.url);
const palette = {
  ...carPalette('red'),
  bg: '#f4ead2',
  bgD: '#e2d2ac',
  road: '#5aa1c8',
  roadD: '#3f7fa3',
  dash: '#fff6dc',
  edge: '#6b4226',
  shelf: '#8a5a34',
  shelfD: '#4a2c19',
  back: '#6b4226',
  b1: '#c0453a',
  b2: '#4f7a4a',
  b3: '#e0b85a',
  b4: '#5aa1c8',
  b5: '#9d8fb0',
  b6: '#d9822b',
};

/** Rows of book spines between `top` and `bottom` (the library backdrop). */
function shelves(g: PixelGrid, top: number, bottom: number) {
  const rand = seeded(7);
  const books = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'];
  const row = 14;
  for (let y = bottom; y - row >= top; y -= row) {
    g.rect(0, y - row, g.w, row, 'back');
    g.rect(0, y - 2, g.w, 2, 'shelf');
    g.rect(0, y, g.w, 1, 'shelfD');
    for (let x = 1; x < g.w; ) {
      const w = 2 + Math.floor(rand() * 3);
      const h = 7 + Math.floor(rand() * 4);
      if (rand() < 0.12) {
        x += w + 1; // a gap on the shelf
        continue;
      }
      const c = books[Math.floor(rand() * books.length)];
      g.rect(x, y - 2 - h, w, h, c);
      g.rect(x, y - 2 - h + 2, w, 1, 'bg'); // a label band on each spine
      x += w + 1;
    }
  }
}

/** The car with the mouse in it, laid out like MouseCar's containers. */
function car(): PixelGrid {
  const pad = 16;
  const g = new PixelGrid(CAR.w + pad * 2, CAR.h + pad * 2);
  const at = (sprite: PixelGrid, x: number, y: number, ox = 0, oy = 0) =>
    g.stamp(sprite, Math.round(pad + x - ox * sprite.w), Math.round(pad + y - oy * sprite.h));
  for (const wh of [CAR.rearWheel, CAR.frontWheel]) at(buildWheel(0), wh.x, wh.y, 0.5, 0.5);
  at(buildMouseTail(), -6, 13, 0, 0.5);
  at(buildScarfTail(0), 3, 4, 0, 0.3);
  at(buildMouseBody('drive'), 12, 0);
  at(buildEar(true), 21 - 7, 2 - 3, 0.5, 0.85);
  at(buildMouseHead('happy'), 21 - 9, 2 - 10);
  at(buildEar(false), 21 - 3, 2 - 4, 0.5, 0.85);
  at(buildCarBody(), 0, 0);
  at(buildSteeringWheel(), 25, 6);
  return g;
}

/** Crop a grid to its opaque pixels. */
function trim(g: PixelGrid): PixelGrid {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if (g.get(x, y) !== null) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
  const out = new PixelGrid(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.set(x - x0, y - y0, g.get(x, y));
  return out;
}

/** A square scene `size` art pixels wide: bookshelves, road along the bottom,
 * car centred on it. Sizes are chosen so each icon scales by a whole number. */
function scene(size: number): PixelGrid {
  const sprite = trim(car());
  const g = new PixelGrid(size, size);
  g.rect(0, 0, size, size, 'bg');
  const roadTop = Math.round(size * 0.7);
  shelves(g, Math.round(size * 0.08), roadTop - 6);
  g.rect(0, roadTop, size, size - roadTop, 'road');
  g.rect(0, roadTop, size, 1, 'edge');
  g.rect(0, roadTop + 1, size, 1, 'roadD');
  for (let x = 1; x < size; x += 6) g.rect(x, roadTop + 4, 3, 1, 'dash');
  g.stamp(sprite, Math.round((size - sprite.w) / 2), roadTop - sprite.h + 3);
  return g;
}

function rgba(g: PixelGrid, px: number): Buffer {
  const out = Buffer.alloc(px * px * 4);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const key = g.get(Math.floor((x * g.w) / px), Math.floor((y * g.h) / px));
      if (key === null) continue;
      const hex = (palette as Record<string, string>)[key] ?? key;
      const i = (y * px + x) * 4;
      out[i] = parseInt(hex.slice(1, 3), 16);
      out[i + 1] = parseInt(hex.slice(3, 5), 16);
      out[i + 2] = parseInt(hex.slice(5, 7), 16);
      out[i + 3] = 255;
    }
  return out;
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf: Buffer): number {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(px: number, data: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px, 0);
  ihdr.writeUInt32BE(px, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(px * (px * 4 + 1));
  for (let y = 0; y < px; y++) data.copy(raw, y * (px * 4 + 1) + 1, y * px * 4, (y + 1) * px * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
// Art sizes: 96 → ×2 and 128 → ×4 leave room round the car (and keep it inside the maskable
// 80% safe circle); 90 → ×2 for iOS, which rounds the corners itself.
for (const [name, g, px] of [
  ['icon-192.png', scene(96), 192],
  ['icon-512.png', scene(128), 512],
  ['maskable-512.png', scene(128), 512],
  ['apple-touch-icon.png', scene(90), 180],
] as const) {
  writeFileSync(new URL(name, OUT), png(px, rgba(g, px)));
  console.log(`wrote public/icons/${name} (${g.w}×${g.h} art → ${px}px)`);
}

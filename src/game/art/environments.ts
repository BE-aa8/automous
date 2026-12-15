import { seeded } from './pixel';

/**
 * Procedural pixel-art library environments. Each floor is painted into a set
 * of tileable parallax layers at a low "virtual" resolution and scaled up
 * with nearest-neighbour filtering, so everything shares one pixel grid.
 */

export const WORLD_H = 128;
export const GROUND_Y = 96;

export interface EnvPalette {
  sky: [string, string];
  wallAccent: string;
  wood: string;
  woodL: string;
  woodD: string;
  books: string[];
  floor: string;
  floorL: string;
  floorD: string;
  rug: string;
  rugL: string;
  rugDash: string;
  glow: string;
  dust: string;
  ink: string;
}

export const ENV_PALETTES: EnvPalette[] = [
  {
    // 1. Children's Corner
    sky: ['#f6dfb6', '#ecc995'],
    wallAccent: '#f3cfa0',
    wood: '#c48a55',
    woodL: '#dca772',
    woodD: '#8f5f37',
    books: ['#e0604a', '#f0b13c', '#5aa1c8', '#7cbf6a', '#c77dbf', '#f08a5d', '#e8d35a'],
    floor: '#d49a5e',
    floorL: '#e3b27a',
    floorD: '#a87342',
    rug: '#5aa1c8',
    rugL: '#7dbbdc',
    rugDash: '#f6e3a1',
    glow: '#fff1c2',
    dust: '#fff7e0',
    ink: '#3a2418',
  },
  {
    // 2. The Reading Room
    sky: ['#2f4a3a', '#253d30'],
    wallAccent: '#3a5a46',
    wood: '#5e3d26',
    woodL: '#7a5233',
    woodD: '#3e2617',
    books: ['#8c3b32', '#3f5f7a', '#7a6a3a', '#2f5a44', '#a06a3a', '#e6d3a3', '#6a3a4a'],
    floor: '#6b4528',
    floorL: '#835834',
    floorD: '#4e301b',
    rug: '#7a2f2f',
    rugL: '#94403a',
    rugDash: '#e0b85a',
    glow: '#ffe7a0',
    dust: '#f6e8c0',
    ink: '#1e140e',
  },
  {
    // 3. The Reference Wing
    sky: ['#4a3226', '#3a271d'],
    wallAccent: '#5a3e2e',
    wood: '#4a2e1c',
    woodL: '#664128',
    woodD: '#2e1c10',
    books: ['#6b2f2a', '#2f3f5a', '#5a4a2a', '#3a5a3a', '#8a6a3a', '#a8894a', '#4a2f4a'],
    floor: '#7a5030',
    floorL: '#946340',
    floorD: '#583820',
    rug: '#2f4a5a',
    rugL: '#3f5f72',
    rugDash: '#d8c08a',
    glow: '#ffd890',
    dust: '#f0dcb0',
    ink: '#1a100a',
  },
  {
    // 4. The Forbidden Archives
    sky: ['#2a1d30', '#1c1322'],
    wallAccent: '#33243a',
    wood: '#35232a',
    woodL: '#4a3138',
    woodD: '#20141a',
    books: ['#5a2a4a', '#2a2a4a', '#4a1f2a', '#3a3a2a', '#6a5a8a', '#7a3a3a', '#4a4a6a'],
    floor: '#3e3446',
    floorL: '#504458',
    floorD: '#2a2230',
    rug: '#4a2440',
    rugL: '#5f3052',
    rugDash: '#b89a5a',
    glow: '#ffb860',
    dust: '#d8b8f0',
    ink: '#100a12',
  },
  {
    // 5. The Infinite Stacks
    sky: ['#1a1636', '#3a2a5e'],
    wallAccent: '#2a2450',
    wood: '#4a3a6a',
    woodL: '#64508a',
    woodD: '#2e2448',
    books: ['#b3a6e0', '#e0c06a', '#7ac0c8', '#c87aa0', '#8a7ad0', '#f0e0b0', '#6ad0a0'],
    floor: '#3a3060',
    floorL: '#4e4280',
    floorD: '#262046',
    rug: '#2a2a58',
    rugL: '#3a3a72',
    rugDash: '#f0e0a0',
    glow: '#c8b8ff',
    dust: '#fff0c0',
    ink: '#0c0a1a',
  },
];

export function envPalette(floor: number): EnvPalette {
  return ENV_PALETTES[(Math.max(1, floor) - 1) % ENV_PALETTES.length];
}

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

const rect = (ctx: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

function pickFrom<T>(rand: Rand, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)];
}

function glowBlob(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, alpha));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Row of book spines filling a shelf. */
function books(ctx: Ctx, rand: Rand, p: EnvPalette, x0: number, x1: number, baseY: number, maxH: number, magic = false) {
  let x = x0;
  while (x < x1 - 2) {
    if (rand() < 0.06) {
      x += 3 + Math.floor(rand() * 4); // a gap
      continue;
    }
    const w = 2 + Math.floor(rand() * 3);
    if (x + w > x1) break;
    const h = Math.max(5, maxH - Math.floor(rand() * 5));
    const color = pickFrom(rand, p.books);
    if (rand() < 0.07 && x + w + 4 < x1) {
      // A leaning book
      for (let i = 0; i < h; i++) rect(ctx, x + Math.floor((i / h) * 3), baseY - i - 1, w, 1, color);
      x += w + 4;
      continue;
    }
    rect(ctx, x, baseY - h, w, h, color);
    rect(ctx, x, baseY - h, 1, h, hexA('#000000', 0.25));
    if (h > 7) rect(ctx, x, baseY - h + 2, w, 1, rand() < 0.5 ? '#e8cf7a' : hexA('#ffffff', 0.25));
    if (h > 10 && rand() < 0.5) rect(ctx, x, baseY - 4, w, 1, hexA('#000000', 0.2));
    if (magic && rand() < 0.15) rect(ctx, x, baseY - h, w, 1, '#fff4c0');
    x += w;
  }
}

/** A bookcase unit with shelves full of books. */
function bookcase(ctx: Ctx, rand: Rand, p: EnvPalette, x: number, top: number, w: number, bottom: number, shelfH: number, magic = false) {
  rect(ctx, x, top, w, bottom - top, p.woodD);
  rect(ctx, x, top, w, 3, p.woodL);
  rect(ctx, x, top + 3, w, 1, p.wood);
  rect(ctx, x, top, 2, bottom - top, p.wood);
  rect(ctx, x + w - 2, top, 2, bottom - top, p.wood);
  for (let y = top + 4 + shelfH; y <= bottom - 1; y += shelfH + 2) {
    rect(ctx, x + 2, y - shelfH, w - 4, shelfH, hexA('#000000', 0.25));
    books(ctx, rand, p, x + 2, x + w - 2, y, shelfH - 1, magic);
    rect(ctx, x + 2, y, w - 4, 2, p.wood);
    rect(ctx, x + 2, y, w - 4, 1, p.woodL);
  }
}

/* -------------------------------------------------------------------------- */

/** Static-ish back wall (very slow parallax). */
export function paintWall(floor: number): HTMLCanvasElement {
  const p = envPalette(floor);
  const W = 256;
  const [c, ctx] = canvas(W, GROUND_Y);
  const rand = seeded(floor * 101);
  const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  grad.addColorStop(0, p.sky[0]);
  grad.addColorStop(1, p.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, GROUND_Y);
  const theme = (floor - 1) % 5;

  if (theme === 0) {
    // Striped wallpaper with an alphabet bunting
    for (let x = 0; x < W; x += 16) rect(ctx, x, 0, 8, GROUND_Y, p.wallAccent);
    for (let x = 0; x < W; x += 12) {
      const y = 10 + Math.round(Math.sin((x / W) * Math.PI * 4) * 2);
      ctx.fillStyle = pickFrom(rand, p.books);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x + 4, y + 7);
      ctx.fill();
    }
    rect(ctx, 0, 9, W, 1, p.woodD);
    // A round window with soft daylight
    for (const wx of [60, 190]) {
      rect(ctx, wx - 12, 22, 24, 30, p.woodL);
      rect(ctx, wx - 10, 24, 20, 26, '#bfe3f0');
      rect(ctx, wx - 10, 40, 20, 10, '#d8f0f6');
      rect(ctx, wx - 1, 24, 2, 26, p.woodL);
      rect(ctx, wx - 10, 36, 20, 2, p.woodL);
      glowBlob(ctx, wx, 38, 30, '#ffffff', 0.25);
    }
  } else if (theme === 1) {
    // Wainscoting and framed paintings
    rect(ctx, 0, 60, W, GROUND_Y - 60, p.woodD);
    for (let x = 4; x < W; x += 32) {
      rect(ctx, x, 64, 26, 28, p.wood);
      rect(ctx, x + 2, 66, 22, 24, p.woodD);
    }
    rect(ctx, 0, 58, W, 3, p.woodL);
    for (const [fx, fy] of [[40, 22], [150, 18]]) {
      rect(ctx, fx, fy, 28, 22, '#c9a04a');
      rect(ctx, fx + 2, fy + 2, 24, 18, '#4a6a5a');
      rect(ctx, fx + 4, fy + 12, 20, 6, '#6a8a5a');
      rect(ctx, fx + 16, fy + 5, 4, 4, '#e8d38a');
    }
  } else if (theme === 2) {
    // Tall arched windows with moonlit glass
    for (const wx of [32, 128, 224]) {
      rect(ctx, wx - 14, 8, 28, 70, p.woodD);
      rect(ctx, wx - 11, 14, 22, 62, '#2a3a5a');
      ctx.fillStyle = '#2a3a5a';
      ctx.beginPath();
      ctx.arc(wx, 16, 11, Math.PI, 0);
      ctx.fill();
      rect(ctx, wx - 1, 6, 2, 72, p.woodD);
      for (let y = 26; y < 76; y += 12) rect(ctx, wx - 11, y, 22, 1, p.woodD);
      glowBlob(ctx, wx, 40, 34, '#8ab0e0', 0.12);
    }
  } else if (theme === 3) {
    // Stone bricks
    for (let y = 0; y < GROUND_Y; y += 8) {
      const off = (y / 8) % 2 ? 8 : 0;
      for (let x = -off; x < W; x += 16) {
        rect(ctx, x + 1, y + 1, 14, 6, rand() < 0.5 ? p.wallAccent : p.sky[0]);
      }
    }
    for (let i = 0; i < 6; i++) {
      // Cobwebs in the corners of the vault
      const x = Math.floor(rand() * W);
      ctx.strokeStyle = hexA('#d8d0e0', 0.25);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 10, 10);
      ctx.moveTo(x + 10, 0);
      ctx.lineTo(x, 10);
      ctx.stroke();
    }
  } else {
    // A starfield and a big pale moon
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(rand() * W);
      const y = Math.floor(rand() * GROUND_Y);
      rect(ctx, x, y, 1, 1, rand() < 0.2 ? '#fff0b0' : hexA('#ffffff', 0.4 + rand() * 0.6));
    }
    glowBlob(ctx, 190, 26, 30, '#e8e0ff', 0.3);
    ctx.fillStyle = '#efe8d0';
    ctx.beginPath();
    ctx.arc(190, 26, 11, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, 186, 22, 3, 3, '#d8cfb4');
    rect(ctx, 193, 29, 2, 2, '#d8cfb4');
  }
  return c;
}

/** Far layer: towering bookcases. */
export function paintShelves(floor: number): HTMLCanvasElement {
  const p = envPalette(floor);
  const W = 320;
  const [c, ctx] = canvas(W, GROUND_Y);
  const rand = seeded(floor * 977);
  const theme = (floor - 1) % 5;
  const magic = theme >= 3;

  if (theme === 4) {
    // Floating shelves drifting in the void
    for (let i = 0; i < 7; i++) {
      const w = 30 + Math.floor(rand() * 30);
      const x = Math.floor((i / 7) * W + rand() * 10);
      const y = 12 + Math.floor(rand() * 50);
      glowBlob(ctx, x + w / 2, y, w * 0.7, p.glow, 0.12);
      books(ctx, rand, p, x, x + w, y, 12, true);
      rect(ctx, x - 1, y, w + 2, 2, p.woodL);
      rect(ctx, x - 1, y + 2, w + 2, 1, p.woodD);
    }
    return c;
  }

  const top = theme === 0 ? 34 : theme === 1 ? 26 : 4;
  const unitW = theme === 0 ? 56 : 64;
  const gap = theme === 0 ? 24 : theme === 1 ? 16 : 0;
  const shelfH = theme === 0 ? 14 : 13;
  for (let x = 0; x < W; x += unitW + gap) {
    bookcase(ctx, rand, p, x, top + (theme === 0 ? Math.floor(rand() * 8) : 0), unitW, GROUND_Y, shelfH, magic);
    if (theme === 3) {
      // Chains across the archive shelves
      for (let cx = x + 4; cx < x + unitW - 4; cx += 3) {
        const cy = top + 30 + Math.round(Math.sin(cx / 6) * 2);
        rect(ctx, cx, cy, 2, 1, '#8a8a9a');
      }
    }
    if (theme === 2 && rand() < 0.6) {
      // Rolling ladder leaning on the shelves
      const lx = x + 10 + Math.floor(rand() * 30);
      rect(ctx, lx, top + 6, 2, GROUND_Y - top - 6, p.woodL);
      rect(ctx, lx + 10, top + 6, 2, GROUND_Y - top - 6, p.woodL);
      for (let y = top + 10; y < GROUND_Y; y += 7) rect(ctx, lx, y, 12, 1, p.woodL);
      rect(ctx, lx - 1, top + 4, 14, 2, '#c9a04a');
    }
  }
  return c;
}

/** Middle layer: desks, lamps, globes, candles and other props on the floor. */
export function paintProps(floor: number): HTMLCanvasElement {
  const p = envPalette(floor);
  const W = 448;
  const [c, ctx] = canvas(W, GROUND_Y);
  const rand = seeded(floor * 4243);
  const theme = (floor - 1) % 5;

  const stack = (x: number, n: number) => {
    let y = GROUND_Y;
    for (let i = 0; i < n; i++) {
      const w = 14 + Math.floor(rand() * 8);
      const off = Math.floor(rand() * 4) - 2;
      rect(ctx, x + off, y - 4, w, 4, pickFrom(rand, p.books));
      rect(ctx, x + off + 1, y - 3, w - 2, 1, '#f4ead2');
      y -= 4;
    }
  };

  const lampDesk = (x: number) => {
    rect(ctx, x, GROUND_Y - 22, 48, 4, p.woodL);
    rect(ctx, x, GROUND_Y - 18, 48, 1, p.woodD);
    rect(ctx, x + 2, GROUND_Y - 18, 4, 18, p.wood);
    rect(ctx, x + 42, GROUND_Y - 18, 4, 18, p.wood);
    rect(ctx, x + 6, GROUND_Y - 16, 36, 8, p.woodD);
    // Banker's lamp with green shade
    glowBlob(ctx, x + 14, GROUND_Y - 30, 26, p.glow, 0.35);
    rect(ctx, x + 13, GROUND_Y - 30, 2, 8, '#c9a04a');
    rect(ctx, x + 9, GROUND_Y - 23, 10, 1, '#c9a04a');
    rect(ctx, x + 6, GROUND_Y - 34, 16, 5, '#3f7a4a');
    rect(ctx, x + 7, GROUND_Y - 35, 14, 1, '#5aa06a');
    rect(ctx, x + 7, GROUND_Y - 29, 14, 1, '#fff1b0');
    // Open book on the desk
    rect(ctx, x + 26, GROUND_Y - 24, 14, 2, '#f4ead2');
    rect(ctx, x + 32, GROUND_Y - 24, 1, 2, '#c8b890');
  };

  const globe = (x: number) => {
    rect(ctx, x + 6, GROUND_Y - 4, 12, 4, p.woodD);
    rect(ctx, x + 11, GROUND_Y - 12, 2, 8, '#c9a04a');
    ctx.fillStyle = '#4a7a9a';
    ctx.beginPath();
    ctx.arc(x + 12, GROUND_Y - 20, 8, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, x + 8, GROUND_Y - 24, 5, 4, '#7aa05a');
    rect(ctx, x + 13, GROUND_Y - 18, 4, 3, '#7aa05a');
    ctx.strokeStyle = '#c9a04a';
    ctx.beginPath();
    ctx.arc(x + 12, GROUND_Y - 20, 10, -Math.PI * 0.9, Math.PI * 0.4);
    ctx.stroke();
  };

  const candle = (x: number, h: number) => {
    glowBlob(ctx, x + 2, GROUND_Y - h - 4, 18, p.glow, 0.4);
    rect(ctx, x, GROUND_Y - h, 4, h, '#efe2c4');
    rect(ctx, x + 3, GROUND_Y - h, 1, h, '#c8b890');
    rect(ctx, x + 1, GROUND_Y - h - 4, 2, 3, '#ffb040');
    rect(ctx, x + 1, GROUND_Y - h - 2, 2, 1, '#fff0a0');
    rect(ctx, x - 2, GROUND_Y - 2, 8, 2, '#8a7a6a');
  };

  const toyBlocks = (x: number) => {
    const letters = ['A', 'B', 'C'];
    letters.forEach((l, i) => {
      const bx = x + i * 11;
      const color = p.books[i % p.books.length];
      rect(ctx, bx, GROUND_Y - 10, 10, 10, color);
      rect(ctx, bx, GROUND_Y - 10, 10, 1, hexA('#ffffff', 0.4));
      ctx.fillStyle = '#fff7e0';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(l, bx + 2, GROUND_Y - 2);
    });
    rect(ctx, x + 5, GROUND_Y - 20, 10, 10, p.books[3]);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText('Z', x + 7, GROUND_Y - 12);
  };

  const bear = (x: number) => {
    ctx.fillStyle = '#b07a4a';
    ctx.beginPath();
    ctx.arc(x + 8, GROUND_Y - 8, 7, 0, Math.PI * 2);
    ctx.arc(x + 8, GROUND_Y - 19, 5, 0, Math.PI * 2);
    ctx.arc(x + 4, GROUND_Y - 23, 2, 0, Math.PI * 2);
    ctx.arc(x + 12, GROUND_Y - 23, 2, 0, Math.PI * 2);
    ctx.fill();
    rect(ctx, x + 6, GROUND_Y - 19, 1, 1, '#2b1b17');
    rect(ctx, x + 10, GROUND_Y - 19, 1, 1, '#2b1b17');
    rect(ctx, x + 7, GROUND_Y - 17, 3, 2, '#e0c09a');
    rect(ctx, x + 2, GROUND_Y - 12, 12, 2, '#e0604a');
  };

  const cabinet = (x: number) => {
    rect(ctx, x, GROUND_Y - 30, 30, 30, p.wood);
    rect(ctx, x, GROUND_Y - 30, 30, 2, p.woodL);
    for (let r = 0; r < 4; r++)
      for (let col = 0; col < 3; col++) {
        rect(ctx, x + 2 + col * 9, GROUND_Y - 27 + r * 7, 8, 6, p.woodD);
        rect(ctx, x + 5 + col * 9, GROUND_Y - 25 + r * 7, 2, 1, '#c9a04a');
      }
  };

  const lectern = (x: number) => {
    rect(ctx, x + 8, GROUND_Y - 22, 4, 22, p.woodD);
    rect(ctx, x + 2, GROUND_Y - 3, 16, 3, p.wood);
    for (let i = 0; i < 6; i++) rect(ctx, x + i, GROUND_Y - 26 - Math.floor(i / 2), 20 - i, 1, p.wood);
    rect(ctx, x + 1, GROUND_Y - 31, 18, 4, '#f4ead2');
    rect(ctx, x + 10, GROUND_Y - 31, 1, 4, '#c8b890');
  };

  const floatingBook = (x: number, y: number) => {
    glowBlob(ctx, x + 6, y + 2, 14, p.glow, 0.35);
    const color = pickFrom(rand, p.books);
    rect(ctx, x, y, 6, 4, color);
    rect(ctx, x + 6, y, 6, 4, color);
    rect(ctx, x + 1, y + 1, 4, 2, '#f4ead2');
    rect(ctx, x + 7, y + 1, 4, 2, '#f4ead2');
    rect(ctx, x - 2, y - 1, 3, 1, color);
    rect(ctx, x + 11, y - 1, 3, 1, color);
  };

  const hourglass = (x: number) => {
    rect(ctx, x, GROUND_Y - 16, 10, 2, p.woodL);
    rect(ctx, x, GROUND_Y - 2, 10, 2, p.woodL);
    rect(ctx, x + 2, GROUND_Y - 14, 6, 4, hexA('#d8e8f0', 0.6));
    rect(ctx, x + 4, GROUND_Y - 10, 2, 2, hexA('#d8e8f0', 0.6));
    rect(ctx, x + 2, GROUND_Y - 8, 6, 6, hexA('#d8e8f0', 0.6));
    rect(ctx, x + 3, GROUND_Y - 5, 4, 3, '#e0c06a');
  };

  let x = 10;
  while (x < W - 60) {
    const r = rand();
    if (theme === 0) {
      if (r < 0.3) { toyBlocks(x); x += 50; }
      else if (r < 0.55) { bear(x); x += 40; }
      else { stack(x, 3 + Math.floor(rand() * 4)); x += 40; }
    } else if (theme === 1) {
      if (r < 0.5) { lampDesk(x); x += 80; }
      else if (r < 0.7) { globe(x); x += 40; }
      else { stack(x, 2 + Math.floor(rand() * 5)); x += 36; }
    } else if (theme === 2) {
      if (r < 0.3) { cabinet(x); x += 50; }
      else if (r < 0.55) { lectern(x); x += 40; }
      else if (r < 0.75) { globe(x); x += 40; }
      else { stack(x, 4 + Math.floor(rand() * 6)); x += 36; }
    } else if (theme === 3) {
      if (r < 0.4) { candle(x, 8 + Math.floor(rand() * 8)); candle(x + 8, 5 + Math.floor(rand() * 6)); x += 46; }
      else if (r < 0.6) { hourglass(x); x += 34; }
      else { stack(x, 3 + Math.floor(rand() * 6)); x += 40; }
    } else {
      floatingBook(x, 20 + Math.floor(rand() * 50));
      if (rand() < 0.5) stack(x + 20, 2 + Math.floor(rand() * 4));
      x += 50;
    }
    x += Math.floor(rand() * 30);
  }
  return c;
}

/** Wooden floor with a long runner rug that doubles as the racetrack. */
export function paintRoad(floor: number): HTMLCanvasElement {
  const p = envPalette(floor);
  const W = 64;
  const H = WORLD_H - GROUND_Y;
  const [c, ctx] = canvas(W, H);
  const theme = (floor - 1) % 5;
  rect(ctx, 0, 0, W, H, p.floor);
  // Planks / tiles
  for (let y = 0; y < H; y += 5) {
    rect(ctx, 0, y, W, 1, p.floorD);
    const off = (y / 5) % 2 ? 20 : 0;
    for (let x = off; x < W; x += 40) rect(ctx, x, y, 1, 5, p.floorD);
    rect(ctx, 0, y + 1, W, 1, hexA('#ffffff', 0.06));
  }
  if (theme === 3) {
    for (let x = 0; x < W; x += 16) rect(ctx, x, 0, 1, H, p.floorD);
  }
  // Baseboard shadow
  rect(ctx, 0, 0, W, 2, p.ink);
  rect(ctx, 0, 2, W, 1, hexA('#000000', 0.3));
  // The runner rug (racetrack)
  const top = 9;
  const bottom = 26;
  rect(ctx, 0, top, W, bottom - top, p.rug);
  rect(ctx, 0, top, W, 1, p.rugL);
  rect(ctx, 0, top + 2, W, 1, p.rugDash);
  rect(ctx, 0, bottom - 3, W, 1, p.rugDash);
  rect(ctx, 0, bottom, W, 1, hexA('#000000', 0.35));
  // Dashed centre line
  for (let x = 0; x < W; x += 16) rect(ctx, x + 2, Math.floor((top + bottom) / 2), 8, 1, p.rugDash);
  if (theme === 4) {
    for (let i = 0; i < 6; i++) rect(ctx, (i * 23) % W, top + 4 + ((i * 7) % 10), 1, 1, '#fff0b0');
  }
  return c;
}

/** Foreground: pencils, paper and book edges that whoosh past. */
export function paintForeground(floor: number): HTMLCanvasElement {
  const p = envPalette(floor);
  const W = 640;
  const H = 24;
  const [c, ctx] = canvas(W, H);
  const rand = seeded(floor * 31337);
  let x = 30;
  while (x < W - 60) {
    const r = rand();
    if (r < 0.35) {
      // A giant pencil
      const len = 40 + Math.floor(rand() * 20);
      rect(ctx, x, H - 6, len, 5, '#f0b13c');
      rect(ctx, x, H - 6, len, 1, '#f8d070');
      rect(ctx, x, H - 2, len, 1, '#c88a20');
      rect(ctx, x - 6, H - 6, 6, 5, '#e8a0a0');
      rect(ctx, x - 2, H - 6, 2, 5, '#c0c0c8');
      for (let i = 0; i < 4; i++) rect(ctx, x + len + i, H - 6 + Math.floor(i / 2), 1, 5 - i, '#e8c8a0');
      rect(ctx, x + len + 4, H - 4, 2, 1, '#3a3a3a');
      x += len + 40;
    } else if (r < 0.6) {
      // Loose sheet of paper
      rect(ctx, x, H - 3, 26, 3, '#f4ead2');
      rect(ctx, x + 2, H - 4, 22, 1, '#f4ead2');
      rect(ctx, x + 4, H - 2, 16, 1, '#c8b890');
      x += 70;
    } else if (r < 0.8) {
      // Close-up book edge
      const color = pickFrom(rand, p.books);
      rect(ctx, x, H - 12, 34, 12, color);
      rect(ctx, x + 2, H - 10, 30, 8, '#f4ead2');
      for (let y = H - 9; y < H - 2; y += 2) rect(ctx, x + 2, y, 30, 1, '#d8ccb0');
      x += 90;
    } else {
      x += 60;
    }
    x += Math.floor(rand() * 60);
  }
  return c;
}

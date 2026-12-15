/**
 * Tiny indexed pixel canvas for building cohesive pixel-art sprites in code.
 * Shapes are filled with palette keys, then an automatic 1px outline gives
 * every sprite the same chunky 16-bit look.
 */
export type Palette = Record<string, string>;

export class PixelGrid {
  readonly px: (string | null)[];

  constructor(readonly w: number, readonly h: number) {
    this.px = new Array(w * h).fill(null);
  }

  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }

  set(x: number, y: number, c: string | null): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.px[y * this.w + x] = c;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: string | null): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    return this;
  }

  /** Filled ellipse centred at (cx, cy). */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string | null, onlyIf?: (x: number, y: number) => boolean): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx - 0.5) / (rx + 0.25);
        const dy = (y + 0.5 - cy - 0.5) / (ry + 0.25);
        if (dx * dx + dy * dy <= 1 && (!onlyIf || onlyIf(x, y))) this.set(x, y, c);
      }
    }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string | null): this {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      this.set(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, c);
    }
    return this;
  }

  /** Recolour pixels matching a predicate. */
  recolor(from: string, to: string, onlyIf?: (x: number, y: number) => boolean): this {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) if (this.get(x, y) === from && (!onlyIf || onlyIf(x, y))) this.set(x, y, to);
    return this;
  }

  /** Light the top edge and shade the bottom edge of a colour region. */
  shade(base: string, light: string, dark: string): this {
    const copy = this.px.slice();
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? null : copy[y * this.w + x]);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (at(x, y) !== base) continue;
        if (at(x, y - 1) !== base && at(x, y - 1) !== light) this.set(x, y, light);
        else if (at(x, y + 1) !== base && at(x, y + 1) !== dark) this.set(x, y, dark);
      }
    }
    return this;
  }

  /** Surround all opaque pixels with an outline colour. */
  outline(c: string, diagonal = false): this {
    const copy = this.px.slice();
    const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && copy[y * this.w + x] !== null;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (opaque(x, y)) continue;
        const n = opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1);
        const d = diagonal && (opaque(x - 1, y - 1) || opaque(x + 1, y - 1) || opaque(x - 1, y + 1) || opaque(x + 1, y + 1));
        if (n || d) this.set(x, y, c);
      }
    }
    return this;
  }

  /** Copy another grid onto this one (null pixels are skipped). */
  stamp(other: PixelGrid, ox: number, oy: number): this {
    for (let y = 0; y < other.h; y++)
      for (let x = 0; x < other.w; x++) {
        const c = other.get(x, y);
        if (c !== null) this.set(ox + x, oy + y, c);
      }
    return this;
  }

  toCanvas(palette: Palette, scale = 1): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w * scale;
    canvas.height = this.h * scale;
    const ctx = canvas.getContext('2d')!;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const key = this.get(x, y);
        if (key === null) continue;
        ctx.fillStyle = palette[key] ?? key;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    return canvas;
  }
}

/** Deterministic tiny RNG for procedural decoration. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

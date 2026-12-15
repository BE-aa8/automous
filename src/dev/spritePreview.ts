// Dev-only sprite sheet preview: open /sprites.html with `npm run dev`.
import * as C from '../game/art/characters';
const out = document.getElementById('out')!;
const show = (g: { toCanvas: (p: Record<string, string>, s: number) => HTMLCanvasElement }, label: string, s = 6) => {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'color:#fff;font:12px sans-serif;text-align:center';
  wrap.appendChild(g.toCanvas(C.carPalette('red'), s));
  wrap.appendChild(document.createElement('br'));
  wrap.append(label);
  out.appendChild(wrap);
};
show(C.buildCarBody(), 'car');
show(C.buildWheel(0), 'wheel0');
show(C.buildWheel(1), 'wheel1');
for (const f of C.MOUSE_FACES) show(C.buildMouseHead(f), f);
show(C.buildEar(), 'ear');
show(C.buildEar(true), 'earBack');
for (const p of ['drive', 'cheer', 'slump'] as const) show(C.buildMouseBody(p), p);
show(C.buildScarfTail(0), 'scarf0');
show(C.buildMouseTail(), 'tail');
for (const f of C.OWL_FACES) show(C.buildOwl(f), f, 4);
show(C.buildDesk(), 'desk', 4);

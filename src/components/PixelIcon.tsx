import { memo, type ReactElement } from 'react';

/** Hand-made pixel icons drawn as crisp SVG rects, matching the game's sprites. */
const COLORS: Record<string, string> = {
  k: '#2b1b17',
  r: '#c0453a',
  R: '#e0705a',
  d: '#86302b',
  g: '#8a8078',
  G: '#b8aea2',
  w: '#fff6dc',
  c: '#e8dcc4',
  b: '#8b5a3c',
  B: '#b07a52',
  y: '#f0b13c',
  Y: '#ffe08a',
  o: '#ff9a52',
  t: '#4f7a4a',
  T: '#6c9a63',
  u: '#5aa1c8',
  U: '#9fd3e0',
  p: '#c77dbf',
  s: '#b88f2f',
};

const ICONS = {
  heart: [
    '.kk...kk.',
    'kRRk.krrk',
    'kRwrkrrrk',
    'krrrrrrrk',
    'krrrrrrdk',
    '.krrrrdk.',
    '..krrdk..',
    '...kdk...',
    '....k....',
  ],
  heartEmpty: [
    '.kk...kk.',
    'kggk.kggk',
    'kg..k..gk',
    'kg.....gk',
    'kg.....gk',
    '.kg...gk.',
    '..kg.gk..',
    '...kgk...',
    '....k....',
  ],
  coffee: [
    '..w.w....',
    '...w.w...',
    'kkkkkkk..',
    'kcbbbckkk',
    'kcBbbck.k',
    'kcbbbckkk',
    'kcccccck.',
    '.kkkkkk..',
    'kkkkkkkk.',
  ],
  dictionary: [
    '.kkkkkkk.',
    'kdrrrrrrk',
    'kdrYYYrrk',
    'kdrrrrrrk',
    'kdrYrYrrk',
    'kdrrrrrrk',
    'kdwwwwwwk',
    'kdkkkkkkk',
    '.k.......',
  ],
  bookmark: [
    'kkkkkkk..',
    'kuUuuuk..',
    'kuUuuuk..',
    'kuUuuuk..',
    'kuUuuuk..',
    'kuUuuuk..',
    'kuuuuuk..',
    'kuukuuk..',
    'kuk.kuk..',
  ],
  nitro: [
    '....kk...',
    '...kYk...',
    '..kYyk...',
    '.kYykkk..',
    'kYyyyyk..',
    'kkkyyk...',
    '..kyk....',
    '..kk.....',
    '.kk......',
  ],
  pause: [
    '.........',
    '.kkk.kkk.',
    '.kwk.kwk.',
    '.kwk.kwk.',
    '.kwk.kwk.',
    '.kwk.kwk.',
    '.kwk.kwk.',
    '.kkk.kkk.',
    '.........',
  ],
  gear: [
    '...kkk...',
    '.k.kck.k.',
    'kckcccckc',
    '.kcckcck.',
    'kcck.kcck',
    '.kcckcck.',
    'kckcccckc',
    '.k.kck.k.',
    '...kkk...',
  ],
  star: [
    '....k....',
    '...kYk...',
    '...kYk...',
    'kkkYYykkk',
    'kYYYYyyyk',
    '.kYYyyyk.',
    '..kYyyk..',
    '.kYykyyk.',
    '.kyk.kyk.',
    '.kk...kk.',
  ],
  trophy: [
    'kkkkkkkkk',
    'kYYYYyyyk',
    'kkYYyyykk',
    '.kYYyyyk.',
    '..kYyyk..',
    '...kyk...',
    '...kyk...',
    '..kkkkk..',
    '.kyyyyyk.',
  ],
  sound: [
    '....kk...',
    '...kck.k.',
    'kkkcck..k',
    'kccccck.k',
    'kccccck.k',
    'kkkcck..k',
    '...kck.k.',
    '....kk...',
    '.........',
  ],
  flame: [
    '...k.....',
    '..kok....',
    '..koyk...',
    '.koyyok..',
    '.koYYyok.',
    'koyYYyok.',
    'koyYYyok.',
    '.koyyok..',
    '..kkkk...',
  ],
} as const;

export type IconName = keyof typeof ICONS;

export const PixelIcon = memo(function PixelIcon({ name, size = 24, title }: { name: IconName; size?: number; title?: string }) {
  const grid = ICONS[name];
  const h = grid.length;
  const w = Math.max(...grid.map((r) => r.length));
  const rects: ReactElement[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = COLORS[row[x]];
      if (c) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={c} />);
    }
  });
  return (
    <svg
      className="pixel-icon"
      width={size}
      height={size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {rects}
    </svg>
  );
});

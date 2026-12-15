import { PixelGrid, type Palette } from './pixel';
import type { CarColor } from '../../services/storage/storage';

/** Shared character palette (warm, slightly desaturated 16-bit tones). */
export const CHARACTER_PALETTE: Palette = {
  ink: '#2b1b17',
  chrome: '#e8dcc4',
  chromeD: '#9c8e78',
  glass: '#bfe0de',
  glassL: '#f2fbf8',
  tire: '#2e2628',
  tireL: '#4a3f40',
  hub: '#d9c7a3',
  hubD: '#8f7b5e',
  lamp: '#ffe08a',
  tail: '#ff9a52',
  seat: '#5c3a2a',
  seatL: '#7a5036',
  wheel: '#3b2a22',
  fur: '#8b5a3c',
  furL: '#b07a52',
  furD: '#6a432d',
  belly: '#d9b08c',
  earIn: '#e89a9a',
  nose: '#ff8fa3',
  eye: '#1c1210',
  eyeL: '#ffffff',
  blush: '#f2a7a0',
  whisker: '#f4e8d8',
  scarf: '#e8c15a',
  scarfD: '#b88f2f',
  goggle: '#7fb8c9',
  goggleL: '#d8f0f2',
  strap: '#4a3226',
  // Owl librarian
  owl: '#7a6a8c',
  owlL: '#9d8fb0',
  owlD: '#5a4c6c',
  owlFace: '#e6d8bf',
  owlFaceD: '#c4b394',
  owlEye: '#f6d36b',
  beak: '#e09a3a',
  cardigan: '#4f7a4a',
  cardiganL: '#6c9a63',
  cardiganD: '#3a5a37',
  spectacle: '#d9b45a',
  desk: '#6b4226',
  deskL: '#8a5a34',
  deskD: '#4a2c19',
  paper: '#f4ead2',
  paperD: '#d6c8a6',
  stamp: '#b5443a',
};

export const CAR_COLORS: Record<CarColor, { body: string; bodyL: string; bodyD: string }> = {
  red: { body: '#c0453a', bodyL: '#e0705a', bodyD: '#86302b' },
  mint: { body: '#5fae96', bodyL: '#8fd3b8', bodyD: '#3d7c69' },
  midnight: { body: '#3b4a7a', bodyL: '#5c6fa6', bodyD: '#262f52' },
  gold: { body: '#d9a63a', bodyL: '#f4cf6a', bodyD: '#9c7322' },
};

export function carPalette(color: CarColor): Palette {
  return { ...CHARACTER_PALETTE, ...CAR_COLORS[color] };
}

/** Car layout constants (in sprite pixels) shared with the entity code. */
export const CAR = {
  w: 52,
  h: 28,
  rearWheel: { x: 12, y: 22 },
  frontWheel: { x: 40, y: 22 },
  seat: { x: 21, y: 14 },
  wheelR: 5,
};

/** Side-view vintage roadster, facing right. Wheels are separate sprites. */
export function buildCarBody(): PixelGrid {
  const g = new PixelGrid(CAR.w, CAR.h);
  const B = 'body';
  const { rearWheel: rw, frontWheel: fw } = CAR;
  // Rounded rear deck and main tub
  g.ellipse(10, 16, 8, 6, B);
  g.rect(8, 13, 34, 9, B);
  // Long hood with a rounded nose
  g.rect(28, 12, 16, 10, B);
  g.ellipse(44, 16, 5, 5, B);
  // Big round fenders, then wheel arches below the fender line
  g.ellipse(rw.x, rw.y - 2, 8, 6, B);
  g.ellipse(fw.x, fw.y - 2, 8, 6, B);
  for (const wh of [rw, fw]) g.ellipse(wh.x, wh.y, 6, 6, null, (_x, y) => y >= wh.y - 3);
  // Cockpit dip behind the windshield
  g.rect(14, 12, 13, 1, null);
  g.shade(B, 'bodyL', 'bodyD');
  // A cream pinstripe along the flank
  g.line(6, 16, 46, 16, 'bodyL');
  // Running board, door seam, handle
  g.rect(19, 22, 14, 1, 'chromeD');
  g.line(27, 14, 27, 21, 'bodyD');
  g.rect(24, 18, 2, 1, 'chrome');
  // Seat back with stitched leather
  g.rect(13, 8, 4, 6, 'seat');
  g.rect(14, 7, 2, 1, 'seat');
  g.line(14, 9, 14, 12, 'seatL');
  // Windshield
  for (let i = 0; i < 7; i++) {
    g.set(31 - Math.floor(i / 3), 11 - i, 'chrome');
    g.set(32 - Math.floor(i / 3), 11 - i, 'glass');
  }
  g.set(31, 6, 'glassL');
  g.set(31, 7, 'glassL');
  // Steering column
  g.line(29, 12, 27, 9, 'wheel');
  // Headlamp, grille, tail light, bumpers, hood ornament
  g.ellipse(46, 12, 1.8, 1.8, 'lamp');
  g.set(46, 11, 'glassL');
  g.rect(49, 15, 1, 5, 'chrome');
  g.rect(2, 14, 1, 3, 'tail');
  g.rect(44, 22, 7, 1, 'chrome');
  g.rect(1, 21, 6, 1, 'chrome');
  g.rect(42, 11, 1, 1, 'chrome');
  g.outline('ink');
  return g;
}

/** Steering wheel drawn in front of the mouse's paws. */
export function buildSteeringWheel(): PixelGrid {
  const g = new PixelGrid(5, 7);
  g.line(1, 0, 1, 6, 'wheel');
  g.line(0, 1, 0, 5, 'wheel');
  g.set(2, 3, 'wheel');
  return g;
}

/** Spoked wheel; `frame` rotates the spokes. */
export function buildWheel(frame: number): PixelGrid {
  const s = 13;
  const c = 6;
  const g = new PixelGrid(s, s);
  g.ellipse(c, c, 5.5, 5.5, 'tire');
  g.ellipse(c, c, 3.5, 3.5, 'hub');
  g.ellipse(c, c, 1, 1, 'hubD');
  const angle = (frame * Math.PI) / 6;
  for (let k = 0; k < 4; k++) {
    const a = angle + (k * Math.PI) / 2;
    g.set(c + Math.round(Math.cos(a) * 2.4), c + Math.round(Math.sin(a) * 2.4), 'hubD');
  }
  g.set(c - 3, c - 4, 'tireL');
  g.set(c - 4, c - 3, 'tireL');
  g.outline('ink');
  return g;
}

export type MouseFace = 'normal' | 'blink' | 'happy' | 'sad' | 'surprised' | 'determined';
export const MOUSE_FACES: MouseFace[] = ['normal', 'blink', 'happy', 'sad', 'surprised', 'determined'];

/** Mouse head in profile facing right (ears are separate so they can droop). */
export function buildMouseHead(face: MouseFace): PixelGrid {
  const g = new PixelGrid(24, 18);
  // Round head and a tapered snout
  g.ellipse(9, 9, 6.5, 6, 'fur');
  g.ellipse(15, 10.5, 4, 3, 'fur');
  g.ellipse(18, 11, 2, 1.6, 'fur');
  g.shade('fur', 'furL', 'furD');
  g.ellipse(15, 12, 3, 1.2, 'belly');
  // Goggle strap with an amber-rimmed lens pushed up on the forehead
  g.line(3, 6, 12, 3, 'strap');
  g.rect(8, 2, 3, 3, 'goggle');
  g.set(8, 2, 'strap');
  g.set(10, 4, 'strap');
  g.set(9, 3, 'goggleL');
  // Nose
  g.rect(20, 10, 2, 2, 'nose');
  // Cheek
  if (face !== 'sad') g.rect(10, 11, 2, 1, 'blush');
  // Eye
  const ex = 12;
  const ey = 7;
  switch (face) {
    case 'normal':
    case 'determined':
      g.rect(ex, ey, 2, 3, 'eye');
      g.set(ex, ey, 'eyeL');
      if (face === 'determined') g.line(ex - 1, ey - 2, ex + 2, ey - 1, 'furD');
      break;
    case 'blink':
      g.rect(ex - 1, ey + 2, 3, 1, 'eye');
      break;
    case 'happy':
      g.set(ex - 1, ey + 1, 'eye');
      g.set(ex, ey, 'eye');
      g.set(ex + 1, ey + 1, 'eye');
      break;
    case 'sad':
      g.rect(ex, ey + 1, 2, 2, 'eye');
      g.line(ex - 1, ey - 1, ex + 2, ey, 'furD');
      g.set(ex + 1, ey + 3, 'glass');
      break;
    case 'surprised':
      g.rect(ex - 1, ey - 1, 3, 4, 'eye');
      g.set(ex - 1, ey - 1, 'eyeL');
      break;
  }
  // Mouth
  if (face === 'happy') {
    g.set(16, 13, 'ink');
    g.set(17, 14, 'ink');
    g.set(18, 13, 'ink');
  } else if (face === 'surprised') {
    g.rect(16, 13, 2, 2, 'ink');
  } else if (face === 'sad') {
    g.set(16, 14, 'ink');
    g.set(17, 13, 'ink');
  }
  g.outline('ink');
  // Whiskers float past the outline
  g.line(20, 13, 23, 14, 'whisker');
  g.line(20, 9, 23, 8, 'whisker');
  return g;
}

/** Big round ear. Origin for rotation is the bottom centre. */
export function buildEar(back = false): PixelGrid {
  const g = new PixelGrid(13, 13);
  g.ellipse(6, 6, 5.5, 5.5, back ? 'furD' : 'fur');
  g.ellipse(6.5, 6.5, 3.2, 3.4, back ? 'furD' : 'earIn');
  if (!back) g.shade('fur', 'furL', 'fur');
  g.outline('ink');
  return g;
}

export type MouseBodyPose = 'drive' | 'cheer' | 'slump';

/** Torso with arms and a jaunty scarf. */
export function buildMouseBody(pose: MouseBodyPose): PixelGrid {
  const g = new PixelGrid(20, 16);
  g.ellipse(8, 10, 5, 5, 'fur');
  g.ellipse(10, 11, 3, 3.5, 'belly');
  g.shade('fur', 'furL', 'furD');
  // Scarf around the neck
  g.rect(4, 5, 9, 2, 'scarf');
  g.rect(4, 6, 9, 1, 'scarfD');
  if (pose === 'drive') {
    g.line(10, 9, 15, 7, 'furL');
    g.line(10, 10, 15, 8, 'fur');
    g.rect(15, 6, 2, 2, 'belly');
  } else if (pose === 'cheer') {
    g.line(10, 8, 13, 2, 'fur');
    g.line(11, 8, 14, 2, 'furL');
    g.rect(13, 0, 2, 2, 'belly');
    g.line(5, 8, 2, 2, 'furD');
    g.rect(1, 0, 2, 2, 'belly');
  } else {
    g.line(10, 11, 14, 12, 'fur');
    g.rect(14, 12, 2, 2, 'belly');
  }
  g.outline('ink');
  return g;
}

/** Fluttering scarf tail (2 frames). */
export function buildScarfTail(frame: number): PixelGrid {
  const g = new PixelGrid(12, 7);
  if (frame === 0) {
    g.rect(6, 1, 6, 2, 'scarf');
    g.rect(2, 2, 5, 2, 'scarf');
    g.rect(0, 3, 3, 2, 'scarfD');
  } else {
    g.rect(6, 1, 6, 2, 'scarf');
    g.rect(2, 1, 5, 2, 'scarf');
    g.rect(0, 0, 3, 2, 'scarfD');
  }
  g.outline('ink');
  return g;
}

export function buildMouseTail(): PixelGrid {
  const g = new PixelGrid(12, 8);
  g.line(11, 1, 6, 2, 'earIn');
  g.line(6, 2, 2, 5, 'earIn');
  g.line(2, 5, 0, 4, 'earIn');
  return g;
}

export type OwlFace = 'stern' | 'blink' | 'angry' | 'impressed' | 'defeated';
export const OWL_FACES: OwlFace[] = ['stern', 'blink', 'angry', 'impressed', 'defeated'];

/** The Head Librarian: a towering owl in a cardigan and half-moon spectacles. */
export function buildOwl(face: OwlFace): PixelGrid {
  const g = new PixelGrid(48, 52);
  // Body in a cardigan
  g.ellipse(24, 36, 15, 15, 'cardigan');
  g.shade('cardigan', 'cardiganL', 'cardiganD');
  g.rect(22, 24, 4, 26, 'cardiganD');
  for (let y = 28; y < 48; y += 5) g.set(24, y, 'spectacle'); // buttons
  // Wings
  g.ellipse(9, 36, 5, 11, 'owl');
  g.ellipse(39, 36, 5, 11, 'owl');
  g.shade('owl', 'owlL', 'owlD');
  // Head with ear tufts
  g.ellipse(24, 16, 14, 12, 'owl');
  g.ellipse(12, 5, 3, 5, 'owl', (_x, y) => y < 8);
  g.ellipse(36, 5, 3, 5, 'owl', (_x, y) => y < 8);
  g.shade('owl', 'owlL', 'owlD');
  // Facial disc
  g.ellipse(18, 16, 7, 7, 'owlFace');
  g.ellipse(30, 16, 7, 7, 'owlFace');
  g.shade('owlFace', 'owlFace', 'owlFaceD');
  // Eyes
  const eye = (cx: number) => {
    switch (face) {
      case 'stern':
      case 'angry':
      case 'impressed':
        g.ellipse(cx, 16, 3.5, face === 'impressed' ? 3.5 : 3, 'owlEye');
        g.ellipse(cx, 16 + (face === 'stern' ? 0.5 : 0), 1.6, 1.6, 'eye');
        g.set(cx - 1, 15, 'eyeL');
        break;
      case 'blink':
        g.rect(cx - 3, 16, 7, 1, 'eye');
        break;
      case 'defeated':
        g.line(cx - 2, 14, cx + 2, 18, 'eye');
        g.line(cx - 2, 18, cx + 2, 14, 'eye');
        break;
    }
  };
  eye(18);
  eye(30);
  // Brows
  if (face === 'angry') {
    g.line(13, 10, 21, 13, 'owlD');
    g.line(35, 10, 27, 13, 'owlD');
  } else if (face === 'stern') {
    g.line(14, 11, 21, 12, 'owlD');
    g.line(34, 11, 27, 12, 'owlD');
  } else if (face === 'impressed') {
    g.line(14, 9, 21, 9, 'owlD');
    g.line(34, 9, 27, 9, 'owlD');
  }
  // Half-moon spectacles
  for (const cx of [18, 30]) {
    g.line(cx - 4, 18, cx + 4, 18, 'spectacle');
    g.set(cx - 4, 17, 'spectacle');
    g.set(cx + 4, 17, 'spectacle');
  }
  g.line(22, 17, 26, 17, 'spectacle');
  // Beak
  g.rect(23, 19, 3, 2, 'beak');
  g.rect(24, 21, 1, 2, 'beak');
  g.outline('ink');
  return g;
}

/** The Head Librarian's towering desk. */
export function buildDesk(): PixelGrid {
  const g = new PixelGrid(60, 34);
  g.rect(2, 4, 56, 30, 'desk');
  g.rect(0, 0, 60, 5, 'deskL');
  g.shade('desk', 'deskL', 'deskD');
  // Panels
  for (const x of [6, 24, 42]) {
    g.rect(x, 9, 12, 20, 'deskD');
    g.rect(x + 1, 10, 10, 18, 'desk');
  }
  // A brass nameplate and paper stacks on top
  g.rect(24, 1, 12, 3, 'spectacle');
  g.rect(4, -1, 10, 2, 'paper');
  g.outline('ink');
  return g;
}

export function buildStamp(): PixelGrid {
  const g = new PixelGrid(26, 12);
  g.rect(0, 0, 26, 12, 'stamp');
  g.rect(2, 2, 22, 8, null);
  g.outline('stamp');
  return g;
}

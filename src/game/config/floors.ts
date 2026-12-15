/** Presentation data for each library floor. Gameplay tuning lives in difficulty.ts. */
export interface FloorTheme {
  index: number; // 1..5
  name: string;
  subtitle: string;
  /** CSS accent colours used by the React UI for this floor. */
  accent: string;
  accentSoft: string;
}

export const FLOOR_THEMES: readonly FloorTheme[] = [
  { index: 1, name: 'Children’s Corner', subtitle: 'Picture books and crayon roads', accent: '#d9822b', accentSoft: '#f3c98b' },
  { index: 2, name: 'The Reading Room', subtitle: 'Green lamps and quiet desks', accent: '#4f7a4a', accentSoft: '#a9c79a' },
  { index: 3, name: 'The Reference Wing', subtitle: 'Ladders, globes and heavy tomes', accent: '#8a5a2b', accentSoft: '#d8b07a' },
  { index: 4, name: 'The Forbidden Archives', subtitle: 'Chained books and candlelight', accent: '#7a3f5c', accentSoft: '#c493b0' },
  { index: 5, name: 'The Infinite Stacks', subtitle: 'Where the shelves meet the stars', accent: '#5b4a8a', accentSoft: '#b3a6e0' },
];

export function themeForFloor(floor: number): FloorTheme {
  return FLOOR_THEMES[Math.max(0, Math.min(FLOOR_THEMES.length - 1, floor - 1))];
}

export function floorDisplayName(floor: number): string {
  const theme = themeForFloor(floor);
  return floor > FLOOR_THEMES.length ? `${theme.name} · Level ${floor}` : theme.name;
}

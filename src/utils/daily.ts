import { hashSeed } from './rng';

/** Daily Drive #1 was this day (local time). */
const EPOCH = { y: 2026, m: 0, d: 1 };
const DAY_MS = 86_400_000;

/** Local calendar date as YYYY-MM-DD. Days roll over at the player's midnight. */
export function dateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function keyToUtcDay(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** Days between two date keys (b − a). Safe across DST changes. */
export function daysBetween(a: string, b: string): number {
  return keyToUtcDay(b) - keyToUtcDay(a);
}

/** The puzzle number shown when sharing ("Daily Drive #42"). */
export function dailyNumber(key: string = dateKey()): number {
  const epoch = dateKey(new Date(EPOCH.y, EPOCH.m, EPOCH.d));
  return daysBetween(epoch, key) + 1;
}

/** Everyone playing on the same date gets the same seed, and so the same shelves. */
export function dailySeed(key: string = dateKey()): number {
  return hashSeed(`automous-daily-${key}`);
}

/** Milliseconds until the next local midnight. */
export function msUntilNextDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

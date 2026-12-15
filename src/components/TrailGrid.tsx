import type { TrailEntry } from '../types/game';
import { encodeTrail } from '../services/storage/storage';

const LABEL: Record<string, string> = { c: 'first try', s: 'solved with help', m: 'missed' };

/** Pixel squares, one row per floor: the visual twin of the share grid.
 * Accepts either the compact trail string or the live trail entries. */
export function TrailGrid({ trail, size = 'small' }: { trail: string | TrailEntry[]; size?: 'small' | 'large' }) {
  const text = typeof trail === 'string' ? trail : encodeTrail(trail);
  const rows = text.split('|').filter(Boolean);
  if (!rows.length) return null;
  const counts = { c: 0, s: 0, m: 0 } as Record<string, number>;
  for (const ch of text) if (ch in counts) counts[ch] += 1;
  const summary = `${counts.c} first try, ${counts.s} with help, ${counts.m} missed`;
  return (
    <div className={`trail-grid ${size}`} role="img" aria-label={summary}>
      {rows.map((row, i) => (
        <div className="trail-row" key={i}>
          {[...row].map((c, j) => (
            <span key={j} className={`trail-cell ${c}`} title={LABEL[c]} />
          ))}
        </div>
      ))}
    </div>
  );
}

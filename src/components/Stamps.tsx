import { STAMPS, getStamp } from '../game/progression/stamps';
import { PixelIcon } from './PixelIcon';

function formatDate(key: string): string {
  if (!key) return 'Earned';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** One rubber stamp on the library card. */
export function Stamp({ id, earned, fresh = false }: { id: string; earned: string | null; fresh?: boolean }) {
  const def = getStamp(id);
  if (!def) return null;
  return (
    <li className={`stamp ${earned !== null ? 'earned' : 'locked'} ${fresh ? 'fresh' : ''}`}>
      <span className="stamp-seal" aria-hidden>
        <PixelIcon name={def.icon} size={26} />
      </span>
      <span className="stamp-text">
        <span className="stamp-name">{def.name}</span>
        <span className="stamp-desc">{def.description}</span>
        {earned !== null && !fresh && <span className="stamp-date">{formatDate(earned)}</span>}
      </span>
      <span className="sr-only">{earned !== null ? ' (earned)' : ' (not yet earned)'}</span>
    </li>
  );
}

/** The full library card: every stamp, earned or not. */
export function StampCard({ owned }: { owned: Record<string, string> }) {
  const count = STAMPS.filter((s) => owned[s.id] !== undefined).length;
  return (
    <>
      <p className="muted">
        {count} of {STAMPS.length} stamps collected.
      </p>
      <ul className="stamp-list">
        {STAMPS.map((s) => (
          <Stamp key={s.id} id={s.id} earned={owned[s.id] ?? null} />
        ))}
      </ul>
    </>
  );
}

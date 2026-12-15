import { useGame } from '../hooks/useGame';
import { ITEM_INFO } from './items';
import { PixelIcon } from './PixelIcon';

/** Shown over the puzzle between challenges: how points were earned, or what
 * could have worked. */
export function ResultCard() {
  const result = useGame((s) => s.run?.lastResult ?? null);
  const hearts = useGame((s) => s.run?.hearts ?? 0);
  if (!result) return null;

  if (result.kind === 'success') {
    const b = result.breakdown;
    return (
      <div className={`result-card success ${b.exceptional ? 'exceptional' : ''}`}>
        <div className="result-word">{b.word.toUpperCase()}</div>
        <ul className="score-lines">
          {b.lines.map((l, i) => (
            <li key={i} style={{ animationDelay: `${i * 70}ms` }}>
              <span>{l.label}</span>
              <span>+{l.points}</span>
            </li>
          ))}
          {b.comboMultiplier > 1 && (
            <li className="mult" style={{ animationDelay: `${b.lines.length * 70}ms` }}>
              <span>Combo</span>
              <span>×{b.comboMultiplier}</span>
            </li>
          )}
          {b.nitro && (
            <li className="mult nitro" style={{ animationDelay: `${(b.lines.length + 1) * 70}ms` }}>
              <span>Nitro</span>
              <span>×2</span>
            </li>
          )}
        </ul>
        <div className="result-total">+{b.total.toLocaleString()}</div>
        {result.fuelMs ? <div className="fuel-gain">Fuse +{Math.round(result.fuelMs / 1000)}s</div> : null}
        {result.itemEarned && (
          <div className="item-earned">
            <PixelIcon name={ITEM_INFO[result.itemEarned].icon} size={20} /> Streak reward: {ITEM_INFO[result.itemEarned].name}!
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="result-card failure">
      <div className="result-title">{hearts === 0 ? 'Engine stalled!' : result.message}</div>
      {result.samples.length > 0 && (
        <div className="samples">
          <span>You could have driven:</span>
          <div className="sample-words">
            {result.samples.map((w) => (
              <span key={w} className="sample">
                {w.toUpperCase()}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEngine, useGame } from '../hooks/useGame';
import { ITEM_IDS } from '../types/game';
import { ITEM_INFO } from './items';
import { PixelIcon } from './PixelIcon';

export function ItemBar() {
  const engine = useEngine();
  const items = useGame((s) => s.run?.items ?? null);
  const phase = useGame((s) => s.phase);
  const shield = useGame((s) => s.run?.shield ?? false);
  const nitro = useGame((s) => s.run?.nitroArmed ?? false);
  if (!items) return null;
  const active = phase === 'PLAYING' || phase === 'BOSS_CHALLENGE';
  return (
    <footer className="itembar" aria-label="Items">
      {ITEM_IDS.map((id) => {
        const info = ITEM_INFO[id];
        const count = items[id];
        const on = (id === 'bookmark' && shield) || (id === 'nitro' && nitro);
        return (
          <button
            key={id}
            className={`item ${count === 0 ? 'empty' : ''} ${on ? 'on' : ''}`}
            disabled={!active || count === 0}
            onClick={() => engine.dispatch({ type: 'USE_ITEM', item: id })}
            title={`${info.name}: ${info.description} (key ${info.key})`}
            aria-label={`${info.name}, ${count} left. ${info.description}`}
          >
            <PixelIcon name={info.icon} size={28} />
            <span className="item-name">{info.name}</span>
            <span className="item-count">×{count}</span>
            <kbd className="item-key">{info.key}</kbd>
          </button>
        );
      })}
    </footer>
  );
}

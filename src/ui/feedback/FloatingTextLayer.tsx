import { useSyncExternalStore } from 'react';
import { vfxDirector, type FloatTone } from '../../vfx/VfxDirector';

const TONE_CLASS: Record<FloatTone, string> = {
  damage: 'damage',
  heal: 'heal',
  dao: 'dao',
  crit: 'crit',
  shield: 'shield',
  info: 'info',
};

/** 伤害/治疗/道心飘字层：由 VfxDirector 的事件流驱动 */
export function FloatingTextLayer(): JSX.Element {
  const snapshot = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);
  return (
    <div className="ink-floating-layer" aria-hidden="true">
      {snapshot.floats.map((item) => (
        <span key={item.id} className={`ink-float ${TONE_CLASS[item.tone]}`}>
          {item.text}
        </span>
      ))}
    </div>
  );
}

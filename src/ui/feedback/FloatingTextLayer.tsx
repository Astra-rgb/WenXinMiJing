import { useSyncExternalStore } from 'react';
import { useGameStore } from '../../store/useGameStore';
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
  const scene = useGameStore((state) => state.scene);
  const snapshot = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);
  const floats = scene === 'combat' ? snapshot.floats.filter((item) => !item.unitId) : snapshot.floats;
  return (
    <div className="ink-floating-layer" aria-hidden="true">
      {floats.map((item) => (
        <span key={item.id} className={`ink-float ${TONE_CLASS[item.tone]}`}>
          {item.text}
        </span>
      ))}
    </div>
  );
}

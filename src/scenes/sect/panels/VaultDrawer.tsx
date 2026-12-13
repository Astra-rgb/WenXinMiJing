import { useGameStore } from '../../../store/useGameStore';
import { TREASURES, TREASURE_TIER_BY_ID } from '../../../data/tables/treasures.table';
import { TIER_LABELS } from '../../../core/constants/taxonomy.constants';

const MODIFIER_LABELS: Record<string, (value: number) => string> = {
  hpPct: (value) => `生命 ${Math.round(value * 100)}%`,
  atkPct: (value) => `攻击 ${Math.round(value * 100)}%`,
  critRate: (value) => `暴击 +${value}%`,
  hitRate: (value) => `命中 +${value}%`,
  evasion: (value) => `闪避 +${value}%`,
  speedPct: (value) => `速度 ${Math.round(value * 100)}%`,
  resistPct: (value) => `全抗 ${Math.round(value * 100)}%`,
  deathDoorResist: (value) => `濒死抗性 +${value}%`,
  apBonus: (value) => `开局 AP +${value}`,
};

/** 宗门宝库抽屉：展示全部已持有法宝，点开对比词条 */
export function VaultDrawer({ onClose }: { onClose: () => void }): JSX.Element {
  const save = useGameStore((state) => state.save);
  const inventory = save?.inventoryTreasureIds ?? [];
  const grouped = inventory.reduce<Record<string, string[]>>((acc, id) => {
    const tier = TREASURE_TIER_BY_ID[id] ?? 'huang';
    acc[tier] = acc[tier] ?? [];
    acc[tier].push(id);
    return acc;
  }, {});

  return (
    <div className="ink-modal-mask" onClick={onClose}>
      <div className="ink-modal narrow" onClick={(event) => event.stopPropagation()}>
        <header className="ink-modal-head">
          <span>宗门宝库</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <div className="ink-muted">共 {inventory.length} 件（点击弟子面板的法宝槽可直接装备）</div>
          {(['tian', 'di', 'xuan', 'huang'] as const).map((tier) => {
            const ids = grouped[tier] ?? [];
            if (ids.length === 0) return null;
            return (
              <div key={tier} className="ink-col tight">
                <div className="ink-section-title">{TIER_LABELS[tier]}（{ids.length}）</div>
                <div className="ink-row wrap" style={{ gap: 8 }}>
                  {ids.map((id, index) => {
                    const treasure = TREASURES[id];
                    const modifiers = Object.entries(treasure?.modifiers ?? {})
                      .map(([key, value]) => MODIFIER_LABELS[key]?.(value as number) ?? key)
                      .join(' · ');
                    return (
                      <span key={`${id}-${index}`} className={`ink-trait t${tier === 'tian' ? 4 : tier === 'di' ? 3 : tier === 'xuan' ? 2 : 1}`}>
                        {treasure?.name ?? id} · {modifiers || (treasure?.flags ?? []).join('/')}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {inventory.length === 0 && <div className="ink-muted">宝库尚空，秘境中获得的法宝会先入行囊。</div>}
        </div>
      </div>
    </div>
  );
}

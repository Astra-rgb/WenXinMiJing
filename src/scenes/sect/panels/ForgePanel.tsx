import { useGameStore } from '../../../store/useGameStore';
import { selectRoster, spiritRootLabelOf } from '../../../store/selectors';
import { BUILDINGS, FORGE_COSTS } from '../../../data/tables/buildings.table';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 炼器坊：按阶强化全属性，受弟子等级限制；超出上限显示锁定提示 */
export function ForgePanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const forgeDisciple = useGameStore((state) => state.forgeDisciple);
  const upgradeBuilding = useGameStore((state) => state.upgradeBuilding);
  if (!save) return <div className="ink-muted">无存档</div>;

  const level = save.buildings.forge;
  const discount = BUILDINGS.forge.discountByLevel[level - 1];
  const upgradeCost = level >= 5 ? null : Math.round(BUILDINGS.forge.upgradeCosts[level - 1] * (1 - BUILDINGS.forge.discountByLevel[level - 1]));

  return (
    <div className="ink-col">
      <div className="ink-row" style={{ justifyContent: 'space-between' }}>
        <span className="ink-muted">强化费 {FORGE_COSTS.join(' / ')} · 当前减免 {Math.round(discount * 100)}%</span>
        <VermilionSealButton ghost disabled={upgradeCost === null || save.spiritStones < upgradeCost} onClick={() => upgradeBuilding('forge')}>
          {upgradeCost === null ? '炼器坊已满级' : `扩建炼器坊 · ${upgradeCost} 灵石`}
        </VermilionSealButton>
      </div>
      <div className="ink-divider" />
      <div className="ink-row wrap" style={{ gap: 10 }}>
        {roster.map((disciple) => {
          const maxTier = Math.min(5, disciple.level);
          const locked = disciple.forgeTier >= maxTier;
          const cost = locked ? 0 : Math.round(FORGE_COSTS[disciple.forgeTier] * (1 - discount));
          return (
            <div key={disciple.id} className="ink-col tight" style={{ width: 210, padding: 8, border: '1px solid #c9c2b4', borderRadius: 3 }}>
              <div className="ink-row" style={{ justifyContent: 'space-between' }}>
                <span className="ink-strong">{disciple.name}</span>
                <span className="ink-badge">Lv.{disciple.level}</span>
              </div>
              <div className="ink-muted">{spiritRootLabelOf(disciple)} · 强化 {disciple.forgeTier}/5 阶</div>
              <VermilionSealButton
                ghost
                disabled={locked || save.spiritStones < cost || disciple.status !== 'idle'}
                onClick={() => forgeDisciple(disciple.id)}
              >
                {locked ? `需升至 Lv.${Math.min(5, disciple.level + 1)} 解锁` : `强化 · ${cost} 灵石`}
              </VermilionSealButton>
            </div>
          );
        })}
      </div>
      <div className="ink-muted">每阶强化：生命/攻击 +8%，暴击/命中/闪避 +2%，速度 +1。</div>
    </div>
  );
}

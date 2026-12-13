import { useGameStore } from '../../../store/useGameStore';
import { selectMeditationCap, selectRoster } from '../../../store/selectors';
import { BUILDINGS, MEDITATION_BASE_COST, MEDITATION_CUSHIONS, MEDITATION_RECOVERY } from '../../../data/tables/buildings.table';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 静心观：蒲团上限 3/4/5/6/8，基础费 300，次轮返程完成并回复道心 */
export function MeditationPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectMeditationCap);
  const assignMeditation = useGameStore((state) => state.assignMeditation);
  const upgradeBuilding = useGameStore((state) => state.upgradeBuilding);
  if (!save) return <div className="ink-muted">无存档</div>;

  const level = save.buildings.meditation;
  const discount = BUILDINGS.meditation.discountByLevel[level - 1];
  const cost = Math.round(MEDITATION_BASE_COST * (1 - discount));
  const recovery = MEDITATION_RECOVERY[Math.min(level - 1, MEDITATION_RECOVERY.length - 1)];
  const meditating = roster.filter((disciple) => disciple.status === 'meditating');
  const upgradeCost = level >= 5 ? null : Math.round(BUILDINGS.meditation.upgradeCosts[level - 1] * (1 - BUILDINGS.meditation.discountByLevel[level - 1]));

  return (
    <div className="ink-col">
      <div className="ink-row" style={{ justifyContent: 'space-between' }}>
        <span className="ink-muted">
          蒲团 {meditating.length} / {cap} · 每次 {cost} 灵石 · 回复道心 {recovery}（最高至澄澈）
        </span>
        <VermilionSealButton ghost disabled={upgradeCost === null || save.spiritStones < upgradeCost} onClick={() => upgradeBuilding('meditation')}>
          {upgradeCost === null ? '静心观已满级' : `扩建静心观 · ${upgradeCost} 灵石`}
        </VermilionSealButton>
      </div>
      <div className="ink-muted">蒲团数 {MEDITATION_CUSHIONS.join(' → ')}；返程结算时完成疗养，道心回稳至不超过 0。</div>
      <div className="ink-divider" />
      <div className="ink-section-title">选择弟子入蒲团</div>
      <div className="ink-row wrap" style={{ gap: 8 }}>
        {roster.map((disciple) => {
          const busy = disciple.status !== 'idle';
          return (
            <button
              key={disciple.id}
              type="button"
              className="ink-btn"
              disabled={busy || meditating.length >= cap || disciple.status === 'dead'}
              onClick={() => assignMeditation(disciple.id)}
            >
              {disciple.name} · 道心 {disciple.daoHeart}
              {busy ? '（忙碌）' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

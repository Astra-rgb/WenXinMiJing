import { useGameStore } from '../../../store/useGameStore';
import { selectRoster, selectRosterCap } from '../../../store/selectors';
import { BUILDINGS, COURTYARD_CANDIDATE_COUNTS } from '../../../data/tables/buildings.table';
import { DiscipleCard } from '../../../ui/widgets/DiscipleCard';
import { BrushProgressBar } from '../../../ui/primitives/BrushProgressBar';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 弟子前院：待选名册收入内门，免费加入；升级提高待选人数与内门上限 */
export function CourtyardPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const recruit = useGameStore((state) => state.recruit);
  const upgradeBuilding = useGameStore((state) => state.upgradeBuilding);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  if (!save) return <div className="ink-muted">无存档</div>;

  const level = save.buildings.courtyard;
  const candidateCount = COURTYARD_CANDIDATE_COUNTS[Math.min(level - 1, COURTYARD_CANDIDATE_COUNTS.length - 1)];
  const cost = level >= 5 ? null : Math.round(BUILDINGS.courtyard.upgradeCosts[level - 1] * (1 - BUILDINGS.courtyard.discountByLevel[level - 1]));

  return (
    <div className="ink-col">
      <div className="ink-row" style={{ justifyContent: 'space-between' }}>
        <div className="ink-col tight" style={{ minWidth: 260 }}>
          <div className="ink-row" style={{ justifyContent: 'space-between' }}>
            <span className="ink-muted">内门 {roster.length} / {cap}</span>
            <span className="ink-muted">本轮待选 {save.recruitPool.length} / {candidateCount}</span>
          </div>
          <BrushProgressBar value={roster.length} max={cap} tone="ink" />
        </div>
        <VermilionSealButton
          ghost
          disabled={cost === null || save.spiritStones < cost}
          onClick={() => upgradeBuilding('courtyard')}
        >
          {cost === null ? '前院已满级' : `扩建前院 · ${cost} 灵石`}
        </VermilionSealButton>
      </div>

      <div className="ink-divider" />
      <div className="ink-section-title">本轮待选弟子</div>
      <div className="ink-row wrap" style={{ gap: 10, alignItems: 'stretch' }}>
        {save.recruitPool.map((candidate) => (
          <div key={candidate.id} className="ink-col tight" style={{ width: 220 }}>
            <DiscipleCard disciple={candidate} onClick={() => openDisciplePanel(candidate.id)} />
            <button type="button" className="ink-btn" onClick={() => recruit(candidate.id)}>
              收入内门（免费）
            </button>
          </div>
        ))}
        {save.recruitPool.length === 0 && <div className="ink-muted">本轮待选已清空，返程后会免费刷新。</div>}
      </div>
      <div className="ink-muted">提示：待选弟子仅携带一 / 二阶初始性格，点击卡片可查看其 4 项初始技能与灵根品阶。</div>
    </div>
  );
}

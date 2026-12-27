import { useGameStore } from '../../../store/useGameStore';
import { selectCourtyardRefreshCount, selectRoster, selectRosterCap } from '../../../store/selectors';
import type { CourtyardUpgradeTrackId } from '../../../core/types/common.types';
import {
  COURTYARD_UPGRADE_TRACKS,
  COURTYARD_UPGRADE_TRACK_ORDER,
  getCourtyardNextUpgradeCost,
  getCourtyardQualityWeights,
  getCourtyardRefreshCount,
  getCourtyardRosterCap,
} from '../../../data/tables/buildings.table';
import { resolveAsset } from '../../../data/manifests/assetRegistry';
import { DiscipleCard } from '../../../ui/widgets/DiscipleCard';
import { BrushProgressBar } from '../../../ui/primitives/BrushProgressBar';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { BuildingUpgradeCard } from '../../../ui/widgets/BuildingUpgradeCard';

/** 弟子前院大屏（对齐静心观规范）：左栏三条四级徽章轨，右栏待选弟子名册 */
export function CourtyardPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const roster = useGameStore(selectRoster);
  const cap = useGameStore(selectRosterCap);
  const refreshCount = useGameStore(selectCourtyardRefreshCount);
  const recruit = useGameStore((state) => state.recruit);
  const upgradeCourtyardTrack = useGameStore((state) => state.upgradeCourtyardTrack);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);

  if (!save) return <div className="ink-muted">无存档</div>;

  const stones = save.spiritStones;
  const interiorSrc = resolveAsset('scene.sect_courtyard_interior').src;

  const trackSummary = (track: CourtyardUpgradeTrackId, level: number): string => {
    if (track === 'refreshCount') return `每轮刷新 ${getCourtyardRefreshCount(level)} 名`;
    if (track === 'rosterCap') return `内门上限 ${getCourtyardRosterCap(level)} 席`;
    const weights = getCourtyardQualityWeights(level);
    return `地/天级 ${weights.di + weights.tian}%（天级 ${weights.tian}%）`;
  };

  return (
    <div className="courtyard-hall">
      {interiorSrc && (
        <div
          className="building-hall-bg"
          style={{ backgroundImage: `url(${interiorSrc})` }}
          aria-hidden="true"
        />
      )}
      <div className="building-hall-shade" aria-hidden="true" />

      <section className="building-upgrade-col">
        <div className="building-upgrade-rows">
          {COURTYARD_UPGRADE_TRACK_ORDER.map((trackId) => {
            const def = COURTYARD_UPGRADE_TRACKS[trackId];
            const level = save.courtyardUpgrades?.[trackId] ?? 0;
            return (
              <BuildingUpgradeCard
                key={trackId}
                dataUiId={`courtyard.upgrade-${trackId}`}
                name={def.name}
                statText={trackSummary(trackId, level)}
                level={level}
                stepLabels={def.stepLabels}
                nextCost={getCourtyardNextUpgradeCost(trackId, level)}
                spiritStones={stones}
                onUpgrade={() => upgradeCourtyardTrack(trackId)}
              />
            );
          })}
        </div>
      </section>

      <section className="building-main-col">
        <header className="courtyard-pool-head">
          <div className="courtyard-cap-box">
            <div className="courtyard-cap-labels">
              <span className="building-upgrade-name">本轮待选弟子</span>
              <span className="meditation-meta-pill">
                内门 {roster.length} / {cap} · 待选 {save.recruitPool.length} / {refreshCount}
              </span>
            </div>
            <BrushProgressBar value={roster.length} max={cap} tone="ink" />
          </div>
        </header>

        <div className="courtyard-pool-scroll" data-ui-id="courtyard.pool-list">
          {save.recruitPool.length === 0 ? (
            <div className="building-empty-guide">
              本轮待选已清空
            </div>
          ) : (
            <div className="courtyard-pool-grid">
              {save.recruitPool.map((candidate) => (
                <div key={candidate.id} className="courtyard-candidate-card">
                  <DiscipleCard disciple={candidate} onClick={() => openDisciplePanel(candidate.id)} />
                  <VermilionSealButton
                    ghost
                    disabled={roster.length >= cap}
                    onClick={() => recruit(candidate.id)}
                  >
                    {roster.length >= cap ? '内门已满' : '收入内门（免费）'}
                  </VermilionSealButton>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

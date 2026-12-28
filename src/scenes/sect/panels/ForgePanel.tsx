import { useState } from 'react';
import type { DragEvent } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { spiritRootLabelOf } from '../../../store/selectors';
import { formatRealmName } from '../../../modules/disciples/RealmSystem';
import type { ForgeAttrId, ForgeUpgradeTrackId } from '../../../core/types/common.types';
import {
  FORGE_ATTRS,
  FORGE_ATTR_ORDER,
  FORGE_UPGRADE_TRACKS,
  FORGE_UPGRADE_TRACK_ORDER,
  getForgeCost,
  getForgeDiscount,
  getForgeNextUpgradeCost,
} from '../../../data/tables/buildings.table';
import { computeDiscipleStats } from '../../../modules/stats/AttributeAggregator';
import { resolveAsset } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { BuildingUpgradeCard } from '../../../ui/widgets/BuildingUpgradeCard';

const DRAG_MIME = 'application/x-wxmj-disciple';

/** 炼器坊大屏（对齐静心观规范）：左栏两条四级减费徽章轨，右栏单席蒲团拖入后立即强化灵力与生命 */
export function ForgePanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const forgeDisciple = useGameStore((state) => state.forgeDisciple);
  const upgradeForgeTrack = useGameStore((state) => state.upgradeForgeTrack);
  const pushToast = useGameStore((state) => state.pushToast);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!save) return <div className="ink-muted">无存档</div>;

  const stones = save.spiritStones;
  const interiorSrc = resolveAsset('scene.sect_forge_interior').src;
  const candidate = selectedId ? save.disciples[selectedId] : undefined;
  const disciple = candidate && candidate.status === 'idle' ? candidate : undefined;
  const stats = disciple ? computeDiscipleStats(disciple) : null;
  const idleDisciples = Object.values(save.disciples).filter((member) => member.status === 'idle');

  const togglePicker = (): void => {
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    if (idleDisciples.length === 0) {
      pushToast('宗内暂无待命弟子', 'warn');
      return;
    }
    setPickerOpen(true);
  };

  const trackSummary = (track: ForgeUpgradeTrackId, level: number): string => {
    const pct = Math.round(getForgeDiscount(level) * 100);
    return track === 'spiritDiscount' ? `灵力费用 -${pct}%` : `生命费用 -${pct}%`;
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragOver(false);
    const discipleId =
      event.dataTransfer.getData(DRAG_MIME) || event.dataTransfer.getData('text/plain');
    if (!discipleId) return;
    const target = save.disciples[discipleId];
    if (!target) return;
    if (target.status !== 'idle') {
      pushToast('仅空闲弟子可入蒲团', 'warn');
      return;
    }
    setSelectedId(discipleId);
    setPickerOpen(false);
  };

  return (
    <div className="forge-hall">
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
          {FORGE_UPGRADE_TRACK_ORDER.map((trackId) => {
            const def = FORGE_UPGRADE_TRACKS[trackId];
            const level = save.forgeUpgrades?.[trackId] ?? 0;
            return (
              <BuildingUpgradeCard
                key={trackId}
                dataUiId={`forge.upgrade-${trackId}`}
                name={def.name}
                statText={trackSummary(trackId, level)}
                level={level}
                stepLabels={def.stepLabels}
                nextCost={getForgeNextUpgradeCost(trackId, level)}
                spiritStones={stones}
                onUpgrade={() => upgradeForgeTrack(trackId)}
              />
            );
          })}
        </div>
      </section>

      <section className="building-main-col">
        <div className="sect-single-cushion-section">
          <div
            className={`sect-single-cushion${disciple ? ' is-occupied' : ' is-empty'}${dragOver ? ' is-drag-over' : ''}`}
            data-ui-id="forge.cushion-0"
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={togglePicker}
          >
            <div className="sect-single-cushion-art">
              {disciple ? (
                <InkAssetImage
                  assetKey={`disciple.${disciple.element}.portrait`}
                  className="sect-single-cushion-portrait"
                  fit="cover"
                  hideLabel
                />
              ) : (
                <InkAssetImage
                  assetKey="ui.meditation_cushion"
                  className="sect-single-cushion-base"
                  fit="cover"
                  hideLabel
                />
              )}
            </div>
            <div className="sect-single-cushion-info">
              {disciple && stats ? (
                <>
                  <div className="sect-single-cushion-name">
                    <span className="meditation-meta-title is-inline">{disciple.name}</span>
                    <span className="meditation-meta-pill is-active">{formatRealmName(disciple.level)}</span>
                    <span className="meditation-meta-pill">{spiritRootLabelOf(disciple)}</span>
                  </div>
                  <div className="sect-single-cushion-stats">
                    灵力 {Math.round(stats.atk)} · 生命 {Math.round(stats.maxHp)}
                  </div>
                </>
              ) : (
                <>
                  <span className="meditation-meta-title is-muted is-inline">淬体蒲团 · 空席</span>
                  <span className="meditation-meta-pill is-empty is-inline">点击或拖入</span>
                </>
              )}
            </div>
            {disciple && (
              <button
                type="button"
                className="sect-single-cushion-clear"
                aria-label="移出蒲团"
                onClick={(event) => {
                  event.stopPropagation();
                  setPickerOpen(false);
                  setSelectedId(null);
                }}
              >
                ×
              </button>
            )}
          </div>
          {pickerOpen && (
            <div
              className="cushion-quick-picker"
              role="group"
              aria-label="选择空闲弟子"
              onClick={(event) => event.stopPropagation()}
            >
              {idleDisciples.length === 0 ? (
                <span className="cushion-quick-picker-empty">宗内暂无待命弟子</span>
              ) : (
                idleDisciples.map((candidateDisciple) => (
                  <button
                    key={candidateDisciple.id}
                    type="button"
                    className="cushion-quick-picker-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedId(candidateDisciple.id);
                      setPickerOpen(false);
                    }}
                  >
                    {candidateDisciple.name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="forge-attr-section" data-ui-id="forge.attr-panel">
          {!disciple || !stats ? (
            <div className="building-empty-guide">
              拖入弟子以淬炼体魄灵力
            </div>
          ) : (
            <div className="forge-attr-grid">
              {FORGE_ATTR_ORDER.map((attrId: ForgeAttrId) => {
                const def = FORGE_ATTRS[attrId];
                const tier =
                  attrId === 'spirit'
                    ? (disciple.spiritForgeTier ?? disciple.forgeTier)
                    : (disciple.hpForgeTier ?? disciple.forgeTier);
                const maxTier = Math.min(5, disciple.level);
                const locked = tier >= maxTier;
                const discountLevel =
                  attrId === 'spirit'
                    ? (save.forgeUpgrades?.spiritDiscount ?? 0)
                    : (save.forgeUpgrades?.hpDiscount ?? 0);
                const cost = locked ? 0 : getForgeCost(tier, discountLevel);
                const short = !locked && stones < cost;
                const currentVal = attrId === 'spirit' ? Math.round(stats.atk) : Math.round(stats.maxHp);
                const discountPct = Math.round(getForgeDiscount(discountLevel) * 100);
                return (
                  <div className="forge-attr-card" key={attrId} data-ui-id={`forge.attr-${attrId}`}>
                    <div className="forge-attr-head">
                      <div className="forge-attr-icon">
                        <InkAssetImage assetKey={def.iconKey} className="sect-single-cushion-base" fit="cover" hideLabel />
                      </div>
                      <div className="forge-attr-meta">
                        <div className="forge-attr-title">
                          <span>{def.name}</span>
                          <span className="meditation-meta-pill is-cost">{tier}/5 阶</span>
                        </div>
                        <div className="forge-attr-value">
                          当前{def.unitLabel}：{currentVal}（+{tier * 10}%{discountPct > 0 ? ` · 费 -${discountPct}%` : ''}）
                        </div>
                      </div>
                    </div>

                    <div className="forge-tier-pips">
                      {[1, 2, 3, 4, 5].map((idx) => (
                        <span
                          key={idx}
                          className={`forge-tier-pip${idx <= tier ? ' is-filled' : idx <= disciple.level ? '' : ' is-capped'}`}
                        />
                      ))}
                    </div>

                    <div className="forge-attr-foot">
                      <span className={`forge-attr-note${short ? ' is-short' : ''}`}>
                        {tier >= 5
                          ? '已臻五阶圆满'
                          : locked
                            ? `受等级限制，需升至 ${formatRealmName(disciple.level + 1)}`
                            : `下阶效果：${def.unitLabel}加成 +${(tier + 1) * 10}%`}
                      </span>
                      <VermilionSealButton
                        disabled={locked || short}
                        onClick={() => forgeDisciple(disciple.id, attrId)}
                      >
                        {tier >= 5
                          ? '已满阶'
                          : locked
                            ? `需 ${formatRealmName(disciple.level + 1)} 解锁`
                            : `强化 · ${cost} 灵石`}
                      </VermilionSealButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

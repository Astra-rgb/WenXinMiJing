import { useState } from 'react';
import type { DragEvent } from 'react';
import { useGameStore } from '../../../store/useGameStore';
import { spiritRootLabelOf } from '../../../store/selectors';
import type { LibraryUpgradeTrackId } from '../../../core/types/common.types';
import {
  LIBRARY_UPGRADE_TRACKS,
  LIBRARY_UPGRADE_TRACK_ORDER,
  getLibraryLearnCost,
  getLibraryLearnDiscount,
  getLibraryNextUpgradeCost,
  getLibraryUpgradeCost,
  getLibraryUpgradeDiscount,
} from '../../../data/tables/buildings.table';
import { SKILL_LIST, SKILLS, sortSkillIdsByApCost } from '../../../data/tables/skills.table';
import { describeSkillEffects } from '../../../data/skillPresenter';
import { computeDiscipleStats } from '../../../modules/stats/AttributeAggregator';
import { SkillSlotDiagram } from '../../../ui/widgets/SkillSlotDiagram';
import { SKILL_MAX_LEVEL } from '../../../core/constants/combat.constants';
import { getSkillAssetKey, resolveAsset } from '../../../data/manifests/assetRegistry';
import { InkAssetImage } from '../../../ui/primitives/InkAssetImage';
import { Tooltip } from '../../../ui/primitives/Tooltip';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';
import { ELEMENT_LABELS } from '../../../core/constants/taxonomy.constants';
import { BuildingUpgradeCard } from '../../../ui/widgets/BuildingUpgradeCard';
import { findAvailableLegacyScroll } from '../../../modules/sect/BuildingService';

const DRAG_MIME = 'application/x-wxmj-disciple';

/** 藏经阁大屏（对齐静心观规范）：左栏减学习/减升级四级徽章轨，右栏单席蒲团拖入后学习或升级技能 */
export function LibraryPanel(): JSX.Element {
  const save = useGameStore((state) => state.save);
  const learnSkill = useGameStore((state) => state.learnSkill);
  const claimLegacyScroll = useGameStore((state) => state.claimLegacyScroll);
  const upgradeSkill = useGameStore((state) => state.upgradeSkill);
  const upgradeLibraryTrack = useGameStore((state) => state.upgradeLibraryTrack);
  const pushToast = useGameStore((state) => state.pushToast);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!save) return <div className="ink-muted">无存档</div>;

  const stones = save.spiritStones;
  const interiorSrc = resolveAsset('scene.sect_library_interior').src;
  const candidate = selectedId ? save.disciples[selectedId] : undefined;
  const disciple = candidate && candidate.status === 'idle' ? candidate : undefined;
  const discipleStats = disciple ? computeDiscipleStats(disciple) : undefined;
  const casterCtx = discipleStats ? { atk: discipleStats.atk, skillMultiplier: discipleStats.skillMultiplier } : undefined;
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

  const learnLevel = save.libraryUpgrades?.learnDiscount ?? 0;
  const upgradeLevel = save.libraryUpgrades?.upgradeDiscount ?? 0;
  const learnCost = getLibraryLearnCost(learnLevel);

  const trackSummary = (track: LibraryUpgradeTrackId, level: number): string => {
    if (track === 'learnDiscount') {
      return `学习 -${Math.round(getLibraryLearnDiscount(level) * 100)}% · ${getLibraryLearnCost(level)} 灵石`;
    }
    return `升级费用 -${Math.round(getLibraryUpgradeDiscount(level) * 100)}%`;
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

  const unlearnedSkills = disciple
    ? sortSkillIdsByApCost(
        SKILL_LIST
          .filter((skill) => skill.element === disciple.element && !disciple.learnedSkillIds.includes(skill.id))
          .map((skill) => skill.id),
        disciple.skillLevels,
      )
        .map((id) => SKILLS[id])
        .filter((skill) => Boolean(skill))
    : [];

  return (
    <div className="library-hall">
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
          {LIBRARY_UPGRADE_TRACK_ORDER.map((trackId) => {
            const def = LIBRARY_UPGRADE_TRACKS[trackId];
            const level = save.libraryUpgrades?.[trackId] ?? 0;
            return (
              <BuildingUpgradeCard
                key={trackId}
                dataUiId={`library.upgrade-${trackId}`}
                name={def.name}
                statText={trackSummary(trackId, level)}
                level={level}
                stepLabels={def.stepLabels}
                nextCost={getLibraryNextUpgradeCost(trackId, level)}
                spiritStones={stones}
                onUpgrade={() => upgradeLibraryTrack(trackId)}
              />
            );
          })}
        </div>
      </section>

      <section className="building-main-col">
        <div className="sect-single-cushion-section">
          <div
            className={`sect-single-cushion${disciple ? ' is-occupied' : ' is-empty'}${dragOver ? ' is-drag-over' : ''}`}
            data-ui-id="library.cushion-0"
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
              {disciple ? (
                <>
                  <div className="sect-single-cushion-name">
                    <span className="meditation-meta-title is-inline">{disciple.name}</span>
                    <span className="meditation-meta-pill is-active">已学 {disciple.learnedSkillIds.length}/6</span>
                    <span className="meditation-meta-pill">{spiritRootLabelOf(disciple)}</span>
                  </div>
                  <div className="sect-single-cushion-stats">
                    出战栏 {disciple.equippedSkillIds.length}/4 · 参悟新技 {learnCost} 灵石
                  </div>
                </>
              ) : (
                <>
                  <span className="meditation-meta-title is-muted is-inline">悟道蒲团 · 空席</span>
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

        <div className="library-skill-section" data-ui-id="library.skill-panel">
          {!disciple ? (
            <div className="building-empty-guide">
              点击蒲团或拖入弟子以参悟技能
            </div>
          ) : (
            <div className="library-skill-scroll">
              <div className="library-group-title">已学技能</div>
              <div className="library-learned-grid">
                {sortSkillIdsByApCost(disciple.learnedSkillIds, disciple.skillLevels).map((skillId) => {
                  const skill = SKILLS[skillId];
                  const currentLevel = disciple.skillLevels[skillId] ?? 1;
                  const nextLevel = Math.min(SKILL_MAX_LEVEL, currentLevel + 1);
                  const finalCost = getLibraryUpgradeCost(currentLevel, upgradeLevel);
                  const isMax = currentLevel >= SKILL_MAX_LEVEL;
                  const short = !isMax && stones < finalCost;
                  const curPres = describeSkillEffects(skill, currentLevel, casterCtx);
                  const nextPres = !isMax ? describeSkillEffects(skill, nextLevel, casterCtx) : null;
                  const iconKey = getSkillAssetKey(skillId);

                  const tooltipContent = (
                    <div className="ink-skill-tooltip-list">
                      <div>
                        {ELEMENT_LABELS[skill.element]}系 · 灵气 {curPres.ap} · {curPres.cdText}
                      </div>
                      <div className="ink-skill-tooltip-pos">
                        <SkillSlotDiagram skill={skill} showText />
                      </div>
                      <div>当前：{curPres.fullLines.join('；')}</div>
                      {!isMax && nextPres ? (
                        <div style={{ color: 'var(--state-danger)', fontWeight: 600 }}>
                          升至 Lv.{nextLevel}：灵气 {nextPres.ap} · {nextPres.cdCompact} · {nextPres.fullLines.join('；')}（{finalCost} 灵石）
                        </div>
                      ) : (
                        <div className="ink-muted">已达最高等级</div>
                      )}
                      {short && <div className="ink-skill-tooltip-warn">灵石不足（需 {finalCost}）</div>}
                    </div>
                  );

                  return (
                    <div
                      key={skillId}
                      className="library-skill-card"
                      data-ui-id={`library.skill-${skillId}`}
                    >
                      <div className="library-skill-head-row">
                        <Tooltip
                          placement="top"
                          title={`${skill.name} · Lv.${currentLevel}`}
                          content={tooltipContent}
                        >
                          <span className={`library-skill-thumb el-${skill.element}`}>
                            {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="skill-icon-img" />}
                          </span>
                        </Tooltip>
                        <div className="library-skill-meta">
                          <div className="library-skill-title-row">
                            <span>{skill.name}</span>
                            <span className="meditation-meta-pill is-cost">Lv.{currentLevel}/{SKILL_MAX_LEVEL}</span>
                          </div>
                          <div className="library-skill-sub">
                            {ELEMENT_LABELS[skill.element]}系 · 灵气 {curPres.ap} · {curPres.cdText}
                          </div>
                        </div>
                      </div>

                      <div className="forge-tier-pips">
                        {[1, 2, 3, 4, 5].map((idx) => (
                          <span
                            key={idx}
                            className={`forge-tier-pip${idx <= currentLevel ? ' is-filled' : ''}`}
                          />
                        ))}
                      </div>

                      <div className="library-skill-foot">
                        <span className={`forge-attr-note${short ? ' is-short' : ''}`}>
                          {isMax ? '已臻满级' : short ? `灵石不足（需 ${finalCost}）` : `升至 Lv.${nextLevel}`}
                        </span>
                        <VermilionSealButton
                          size="sm"
                          disabled={isMax || short}
                          onClick={() => upgradeSkill(disciple.id, skillId)}
                        >
                          {isMax ? '已满级' : `升级 · ${finalCost} 灵石`}
                        </VermilionSealButton>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="library-group-title" style={{ marginTop: 10 }}>
                未学技能 · {learnCost} 灵石（传功玉简五折）
              </div>
              {unlearnedSkills.length === 0 ? (
                <div className="ink-muted">本系技能已全部掌握</div>
              ) : (
                <div className="library-skill-icon-grid">
                  {unlearnedSkills.map((skill) => {
                    const full = disciple.learnedSkillIds.length >= 6;
                    const legacyOption = findAvailableLegacyScroll(save, disciple.id, skill.id);
                    const skillCost = legacyOption ? legacyOption.cost : learnCost;
                    const short = stones < skillCost;
                    const inheritLevel = legacyOption?.inheritedLevel ?? 1;
                    const pres = describeSkillEffects(skill, inheritLevel, casterCtx);
                    const iconKey = getSkillAssetKey(skill.id);

                    const tooltipContent = (
                      <div className="ink-skill-tooltip-list">
                        <div>
                          {ELEMENT_LABELS[skill.element]}系 · 灵气 {pres.ap} · {pres.cdText}
                        </div>
                        <div className="ink-skill-tooltip-pos">
                          <SkillSlotDiagram skill={skill} showText />
                        </div>
                        {legacyOption && (
                          <div style={{ color: 'var(--state-warn)', fontWeight: 600 }}>
                            传功玉简：五折 {legacyOption.cost} 灵石 · 直承 Lv.{legacyOption.inheritedLevel}
                          </div>
                        )}
                        {pres.fullLines.map((line) => (
                          <div key={line}>{line}</div>
                        ))}
                        {full ? (
                          <div className="ink-skill-tooltip-warn">已学技能栏已满（6/6）</div>
                        ) : short ? (
                          <div className="ink-skill-tooltip-warn">灵石不足（参悟需 {skillCost}）</div>
                        ) : (
                          <div style={{ color: 'var(--state-info)', fontWeight: 600 }}>
                            点击图标{legacyOption ? '承传功玉简' : '参悟'} · {skillCost} 灵石
                          </div>
                        )}
                      </div>
                    );

                    return (
                      <Tooltip
                        key={skill.id}
                        placement="top"
                        title={`${skill.name} · ${legacyOption ? '传功玉简' : '未习'}`}
                        content={tooltipContent}
                      >
                        <button
                          type="button"
                          className={`ink-skill-icon-btn library-skill-icon-btn standby el-${skill.element}`}
                          data-ui-id={`library.learn-${skill.id}`}
                          disabled={full || short}
                          aria-label={`${legacyOption ? '承传功玉简 ' : '参悟 '}${skill.name}`}
                          onClick={() => {
                            if (legacyOption) {
                              claimLegacyScroll(legacyOption.memorialId, disciple.id, skill.id);
                            } else {
                              learnSkill(disciple.id, skill.id);
                            }
                          }}
                        >
                          {iconKey && <InkAssetImage assetKey={iconKey} fit="cover" transparent hideLabel className="skill-icon-img" />}
                          <span className="skill-corner-badge is-unlearned">{legacyOption ? '玉简' : '未习'}</span>
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
